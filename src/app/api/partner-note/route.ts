import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import * as webpush from "web-push";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { uid, withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

// Get current user's partner drop-in code status
export async function GET() {
  return withAuth(async (user) => {
    if (isMongoConfigured()) {
      await connectMongo();
      const doc = (await MongoModels.users.findOne({ id: user.id }).lean()) as
        | { partner_code?: string; partner_pin?: string }
        | null;
      return NextResponse.json({
        partnerCode: doc?.partner_code || "",
        hasPin: Boolean(doc?.partner_pin),
      });
    }
    return NextResponse.json({ partnerCode: "", hasPin: false });
  });
}

// Configure or regenerate partner drop-in code + PIN
export async function PUT(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const pin = String(body.pin || "").trim();
    const regenerate = Boolean(body.regenerate);

    if (!pin || pin.length < 4 || pin.length > 8) {
      return NextResponse.json(
        { error: "Partner PIN must be 4 to 8 characters." },
        { status: 400 }
      );
    }

    if (!isMongoConfigured()) {
      return NextResponse.json(
        { error: "Cloud sync (MongoDB) is required for Partner Drop-In." },
        { status: 400 }
      );
    }

    await connectMongo();
    const existing = (await MongoModels.users.findOne({ id: user.id }).lean()) as
      | { partner_code?: string }
      | null;

    const partnerCode =
      regenerate || !existing?.partner_code
        ? crypto.randomBytes(6).toString("hex")
        : existing.partner_code;

    await MongoModels.users.updateOne(
      { id: user.id },
      {
        $set: {
          partner_code: partnerCode,
          partner_pin: hashPassword(pin),
          updatedAt: new Date().toISOString(),
        },
      }
    );

    return NextResponse.json({ ok: true, partnerCode });
  });
}

// Public endpoint used by /partner?code=... to drop a surprise note
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const code = String(body.code || "").trim();
    const pin = String(body.pin || "").trim();
    const prompt = String(body.prompt || "").trim();
    const message = String(body.message || "").trim();
    const author = String(body.author || "Your favorite person").trim();

    if (!code || !pin) {
      return NextResponse.json({ error: "Partner code and PIN are required." }, { status: 400 });
    }
    if (!prompt || !message) {
      return NextResponse.json(
        { error: "Please choose a prompt and write a message." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const noteId = uid();

    if (isMongoConfigured()) {
      await connectMongo();
      const targetUser = (await MongoModels.users
        .findOne({ partner_code: code })
        .lean()) as { id: string; name: string; partner_pin?: string } | null;

      if (!targetUser || !targetUser.partner_pin || !verifyPassword(pin, targetUser.partner_pin)) {
        return NextResponse.json({ error: "Invalid Partner Code or PIN." }, { status: 401 });
      }

      await MongoModels.open_when_notes.create({
        id: noteId,
        userId: targetUser.id,
        createdAt: now,
        updatedAt: now,
        version: 1,
        deletedAt: null,
        syncStatus: "SYNCED",
        prompt,
        message,
        author,
        opened_at: null,
      });

      // Send real system push notification to her phone(s)
      const publicVapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      const privateVapid = process.env.VAPID_PRIVATE_KEY;
      const subject = process.env.VAPID_SUBJECT || "mailto:hello@bloomtracker.app";

      let pushedCount = 0;
      if (publicVapid && privateVapid) {
        webpush.setVapidDetails(subject, publicVapid, privateVapid);
        const subs = (await MongoModels.push_subscriptions
          .find({ userId: targetUser.id })
          .lean()) as unknown as { endpoint: string; keys: { p256dh: string; auth: string } }[];

        const payload = JSON.stringify({
          title: `New note from ${author}`,
          body: `"${prompt}" — Tap to open your Note Jar`,
          url: "/",
        });

        await Promise.all(
          subs.map(async (sub) => {
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: sub.keys },
                payload
              );
              pushedCount++;
            } catch (err: unknown) {
              const statusCode = (err as { statusCode?: number })?.statusCode;
              if (statusCode === 404 || statusCode === 410) {
                await MongoModels.push_subscriptions.deleteOne({
                  userId: targetUser.id,
                  endpoint: sub.endpoint,
                });
              }
            }
          })
        );
      }

      return NextResponse.json(
        { ok: true, recipientName: targetUser.name, pushedCount },
        { status: 201 }
      );
    }

    // Fallback when running locally without MongoDB
    const db = getDb();
    void db;
    return NextResponse.json(
      { error: "MongoDB Atlas is required for Partner Drop-In." },
      { status: 400 }
    );
  } catch (err) {
    console.error("Partner note error:", err);
    return NextResponse.json({ error: "Could not send note." }, { status: 500 });
  }
}
