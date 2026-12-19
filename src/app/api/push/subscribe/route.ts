import { NextRequest, NextResponse } from "next/server";
import { uid, withAuth } from "@/lib/api-utils";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const endpoint = String(body.endpoint || "");
    const keys = body.keys;
    if (!endpoint || !keys || !keys.p256dh || !keys.auth) {
      return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });
    }

    if (!isMongoConfigured()) {
      return NextResponse.json({ ok: true, skipped: "MongoDB not configured" });
    }

    await connectMongo();
    const now = new Date().toISOString();
    await MongoModels.push_subscriptions.findOneAndUpdate(
      { userId: user.id, endpoint },
      {
        $set: {
          id: uid(),
          userId: user.id,
          endpoint,
          keys,
          updatedAt: now,
          createdAt: now,
          version: 1,
          deletedAt: null,
          syncStatus: "SYNCED",
        },
      },
      { upsert: true }
    );

    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json().catch(() => ({}));
    const endpoint = String(body.endpoint || "");
    if (isMongoConfigured() && endpoint) {
      await connectMongo();
      await MongoModels.push_subscriptions.deleteOne({ userId: user.id, endpoint });
    }
    return NextResponse.json({ ok: true });
  });
}
