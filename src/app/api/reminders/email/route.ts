import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/api-utils";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";
import { todayISO } from "@/lib/dates";

async function sendResendEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured in environment variables.");
  }
  const from = process.env.RESEND_FROM_EMAIL || "Bloom <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Email provider error: ${err}`);
  }
  return res.json();
}

function buildReminderHtml(params: {
  name: string;
  affirmation: string;
  habits: string[];
  tasks: string[];
  events: string[];
}) {
  const listHtml = (items: string[], empty: string) =>
    items.length
      ? `<ul style="margin:8px 0 0;padding-left:18px;color:#2D2426;">${items
          .map((i) => `<li style="margin:4px 0;">${i}</li>`)
          .join("")}</ul>`
      : `<p style="margin:6px 0 0;color:#7C6E71;font-size:13px;">${empty}</p>`;

  return `
    <div style="background:#FAF6F3;padding:28px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#2D2426;">
      <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #EDE2DC;border-radius:20px;padding:24px;">
        <p style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#D48C98;margin:0;">Bloom Daily Note</p>
        <h1 style="font-size:24px;margin:6px 0 12px;font-weight:600;">Good morning, ${params.name}</h1>
        <div style="background:#F8E8EB;border-radius:14px;padding:14px;margin-bottom:18px;">
          <p style="margin:0;font-size:14px;line-height:1.5;">&ldquo;${params.affirmation}&rdquo;</p>
        </div>
        <h3 style="font-size:14px;margin:14px 0 4px;">Today's Gentle Habits</h3>
        ${listHtml(params.habits, "No habits set yet.")}
        <h3 style="font-size:14px;margin:16px 0 4px;">Tasks Due Today</h3>
        ${listHtml(params.tasks, "No tasks due today.")}
        <h3 style="font-size:14px;margin:16px 0 4px;">Upcoming Reminders</h3>
        ${listHtml(params.events, "No upcoming events today.")}
        <p style="margin:22px 0 0;font-size:12px;color:#7C6E71;text-align:center;">
          Take today one gentle step at a time.
        </p>
      </div>
    </div>
  `;
}

async function gatherUserDigest(userId: string) {
  const today = todayISO();
  if (!isMongoConfigured()) {
    return { habits: [], tasks: [], events: [] };
  }
  await connectMongo();
  const [habits, tasks, events] = await Promise.all([
    MongoModels.habits.find({ userId, deletedAt: null }).lean(),
    MongoModels.tasks.find({ userId, deletedAt: null, completed: 0 }).lean(),
    MongoModels.calendar_events.find({ userId, deletedAt: null, date: { $gte: today } }).limit(4).lean(),
  ]);
  return {
    habits: habits.slice(0, 6).map((h) => String((h as Record<string, unknown>).title || "")),
    tasks: tasks.slice(0, 6).map((t) => String((t as Record<string, unknown>).title || "")),
    events: events.map((e) => {
      const ev = e as Record<string, unknown>;
      return `${ev.title} (${ev.date}${ev.time ? ` ${ev.time}` : ""})`;
    }),
  };
}

// Manual test email from Settings
export async function POST() {
  return withAuth(async (user) => {
    if (!process.env.RESEND_API_KEY) {
      return NextResponse.json(
        {
          error:
            "Email reminders require RESEND_API_KEY in Vercel Environment Variables.",
        },
        { status: 400 }
      );
    }

    const digest = await gatherUserDigest(user.id);
    const html = buildReminderHtml({
      name: user.name,
      affirmation: user.daily_affirmation,
      ...digest,
    });
    await sendResendEmail(user.email, `Bloom · Gentle reminder for ${user.name}`, html);
    return NextResponse.json({ ok: true });
  });
}

// Daily Vercel Cron trigger
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!process.env.RESEND_API_KEY || !isMongoConfigured()) {
    return NextResponse.json({ ok: false, skipped: "Missing RESEND_API_KEY or MONGODB_URI" });
  }

  await connectMongo();
  const users = (await MongoModels.users
    .find({ email_reminders_enabled: 1 })
    .lean()) as unknown as {
    id: string;
    email: string;
    name: string;
    daily_affirmation: string;
  }[];

  let sent = 0;
  for (const u of users) {
    try {
      const digest = await gatherUserDigest(u.id);
      const html = buildReminderHtml({
        name: u.name,
        affirmation:
          u.daily_affirmation ||
          "I am growing at my own gentle pace, and today is full of quiet possibilities.",
        ...digest,
      });
      await sendResendEmail(u.email, `Bloom · Your daily note, ${u.name}`, html);
      sent++;
    } catch (err) {
      console.error("Failed reminder email for", u.email, err);
    }
  }

  return NextResponse.json({ ok: true, sent });
}
