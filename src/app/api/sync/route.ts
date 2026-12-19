import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

const SYNC_COLLECTIONS = [
  "habits",
  "habit_completions",
  "routines",
  "routine_completions",
  "tasks",
  "mood_entries",
  "wellness_logs",
  "goals",
  "transactions",
  "savings_goals",
  "budgets",
  "journal_entries",
  "calendar_events",
  "letters",
  "reflections",
  "open_when_notes",
  "user_settings",
] as const;

type SyncCol = (typeof SYNC_COLLECTIONS)[number];

interface SyncOp {
  id: string;
  collection: SyncCol;
  recordId: string;
  operation: "upsert" | "delete";
  payload: Record<string, unknown>;
  updatedAt: string;
}

export async function GET(req: NextRequest) {
  return withAuth(async (user) => {
    const since = req.nextUrl.searchParams.get("since") || "";
    const collections: Record<string, unknown[]> = {};

    if (isMongoConfigured()) {
      await connectMongo();
      for (const col of SYNC_COLLECTIONS) {
        const Model = MongoModels[col];
        const query: Record<string, unknown> = { userId: user.id };
        if (since) query.updatedAt = { $gt: since };
        const docs = await Model.find(query).lean();
        collections[col] = docs.map((d) => {
          const { _id, __v, ...rest } = d as Record<string, unknown>;
          void _id;
          void __v;
          return rest;
        });
      }
      return NextResponse.json({
        backend: "mongodb",
        serverTime: new Date().toISOString(),
        collections,
      });
    }

    // Local SQLite fallback when MONGODB_URI is not set
    const db = getDb();
    for (const col of SYNC_COLLECTIONS) {
      const rows = since
        ? (db
            .prepare(
              "SELECT payload FROM sync_store WHERE user_id = ? AND collection = ? AND updated_at > ?"
            )
            .all(user.id, col, since) as { payload: string }[])
        : (db
            .prepare("SELECT payload FROM sync_store WHERE user_id = ? AND collection = ?")
            .all(user.id, col) as { payload: string }[]);

      collections[col] = rows.map((r) => JSON.parse(r.payload));
    }

    return NextResponse.json({
      backend: "sqlite-fallback",
      serverTime: new Date().toISOString(),
      collections,
    });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const operations = Array.isArray(body.operations) ? (body.operations as SyncOp[]) : [];
    const ackedIds: string[] = [];
    const conflicts: { collection: SyncCol; record: Record<string, unknown> }[] = [];

    if (isMongoConfigured()) {
      await connectMongo();

      for (const op of operations) {
        if (
          !op ||
          !SYNC_COLLECTIONS.includes(op.collection) ||
          typeof op.recordId !== "string" ||
          !op.recordId.trim() ||
          !op.payload ||
          typeof op.payload !== "object"
        ) {
          continue;
        }
        const Model = MongoModels[op.collection];
        const existing = (await Model.findOne({
          userId: user.id,
          id: op.recordId,
        }).lean()) as Record<string, unknown> | null;

        const incomingPayload: Record<string, unknown> = {
          ...op.payload,
          id: op.recordId,
          userId: user.id,
          syncStatus: "SYNCED",
        };

        if (op.operation === "delete" && !incomingPayload.deletedAt) {
          incomingPayload.deletedAt = new Date().toISOString();
        }

        if (existing) {
          const existingVer = Number(existing.version || 1);
          const incomingVer = Number(incomingPayload.version || 1);
          const existingTime = new Date(String(existing.updatedAt || 0)).getTime();
          const incomingTime = new Date(String(incomingPayload.updatedAt || 0)).getTime();

          if (existingVer > incomingVer && existingTime > incomingTime) {
            // Cloud has a newer version — return conflict for safe client resolution
            const { _id, __v, ...clean } = existing;
            void _id;
            void __v;
            conflicts.push({ collection: op.collection, record: clean });
            ackedIds.push(op.id);
            continue;
          }
        }

        await Model.findOneAndUpdate(
          { userId: user.id, id: op.recordId },
          { $set: incomingPayload },
          { upsert: true, new: true }
        );
        ackedIds.push(op.id);
      }

      await MongoModels.sync_logs.create({
        id: crypto.randomUUID(),
        userId: user.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: 1,
        deletedAt: null,
        syncStatus: "SYNCED",
        status: "SUCCESS",
        message: `Synced ${ackedIds.length} operations`,
        pushedCount: ackedIds.length,
        pulledCount: 0,
        timestamp: new Date().toISOString(),
      });

      return NextResponse.json({
        ok: true,
        backend: "mongodb",
        ackedIds,
        conflicts,
      });
    }

    // Local SQLite fallback when MONGODB_URI is not set
    const db = getDb();
    const upsertStmt = db.prepare(`
      INSERT INTO sync_store (collection, id, user_id, updated_at, version, deleted_at, payload)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(collection, id) DO UPDATE SET
        updated_at = excluded.updated_at,
        version = excluded.version,
        deleted_at = excluded.deleted_at,
        payload = excluded.payload
      WHERE sync_store.user_id = excluded.user_id
    `);

    for (const op of operations) {
      if (!SYNC_COLLECTIONS.includes(op.collection) || !op.recordId) continue;

      const existingRow = db
        .prepare("SELECT payload, version, updated_at FROM sync_store WHERE collection = ? AND id = ? AND user_id = ?")
        .get(op.collection, op.recordId, user.id) as
        | { payload: string; version: number; updated_at: string }
        | undefined;

      const incomingPayload: Record<string, unknown> = {
        ...op.payload,
        id: op.recordId,
        userId: user.id,
        syncStatus: "SYNCED",
      };

      if (op.operation === "delete" && !incomingPayload.deletedAt) {
        incomingPayload.deletedAt = new Date().toISOString();
      }

      if (existingRow) {
        const existingVer = Number(existingRow.version || 1);
        const incomingVer = Number(incomingPayload.version || 1);
        const existingTime = new Date(existingRow.updated_at || 0).getTime();
        const incomingTime = new Date(String(incomingPayload.updatedAt || 0)).getTime();

        if (existingVer > incomingVer && existingTime > incomingTime) {
          conflicts.push({
            collection: op.collection,
            record: JSON.parse(existingRow.payload),
          });
          ackedIds.push(op.id);
          continue;
        }
      }

      upsertStmt.run(
        op.collection,
        op.recordId,
        user.id,
        String(incomingPayload.updatedAt || new Date().toISOString()),
        Number(incomingPayload.version || 1),
        incomingPayload.deletedAt ? String(incomingPayload.deletedAt) : null,
        JSON.stringify(incomingPayload)
      );
      ackedIds.push(op.id);
    }

    db.prepare(
      `INSERT INTO sync_logs (id, user_id, status, message, pushed_count, pulled_count, timestamp)
       VALUES (?, ?, 'SUCCESS', ?, ?, 0, ?)`
    ).run(
      crypto.randomUUID(),
      user.id,
      `Synced ${ackedIds.length} operations`,
      ackedIds.length,
      new Date().toISOString()
    );

    return NextResponse.json({
      ok: true,
      backend: "sqlite-fallback",
      ackedIds,
      conflicts,
    });
  });
}
