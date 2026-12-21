import { generateId } from "./ids";
import {
  getTable,
  localDb,
  SyncCollection,
  SyncLogItem,
  SyncMeta,
  SyncQueueItem,
} from "./localDb";

export type CloudSyncState =
  | "SAVED_LOCALLY"
  | "WAITING_FOR_INTERNET"
  | "SYNCING_TO_CLOUD"
  | "SYNCED_WITH_MONGODB"
  | "SYNC_ERROR";

export interface SyncStatusSummary {
  state: CloudSyncState;
  pendingCount: number;
  errorCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

const LAST_SYNC_KEY_PREFIX = "bloom_last_sync_";
let syncInFlight = false;

export async function getSyncStatus(userId: string): Promise<SyncStatusSummary> {
  const queue = await localDb.sync_queue.where("userId").equals(userId).toArray();
  const pendingCount = queue.filter((q) => q.syncStatus === "PENDING_SYNC").length;
  const errorItems = queue.filter((q) => q.syncStatus === "SYNC_ERROR");
  const lastSyncedAt =
    typeof window !== "undefined" ? localStorage.getItem(`${LAST_SYNC_KEY_PREFIX}${userId}`) : null;

  let state: CloudSyncState = "SYNCED_WITH_MONGODB";
  if (syncInFlight) {
    state = "SYNCING_TO_CLOUD";
  } else if (errorItems.length > 0) {
    state = "SYNC_ERROR";
  } else if (typeof navigator !== "undefined" && !navigator.onLine) {
    state = pendingCount > 0 ? "WAITING_FOR_INTERNET" : "SAVED_LOCALLY";
  } else if (pendingCount > 0) {
    state = "SAVED_LOCALLY";
  }

  return {
    state,
    pendingCount,
    errorCount: errorItems.length,
    lastSyncedAt,
    lastError: errorItems[0]?.lastError || null,
  };
}

/**
 * Resolve conflicts safely between a remote cloud record and a local IndexedDB record.
 * Never silently overwrites unsynchronized local changes or newer journal entries.
 */
export async function resolveSyncConflicts(
  userId: string,
  collection: SyncCollection,
  remote: SyncMeta & Record<string, unknown>
): Promise<void> {
  const table = getTable(collection);
  const local = await table.get(remote.id);

  if (!local) {
    await table.put({ ...remote, userId, syncStatus: "SYNCED" });
    return;
  }

  // If local has unsynced edits, protect local data
  if (local.syncStatus === "PENDING_SYNC" || local.syncStatus === "SYNC_ERROR") {
    const localTime = new Date(local.updatedAt).getTime();
    const remoteTime = new Date(remote.updatedAt).getTime();

    if (
      collection === "journal_entries" &&
      remoteTime > localTime &&
      (remote.version || 1) > (local.version || 1)
    ) {
      // Only create a conflict copy when the cloud genuinely has a newer edit from another device
      const conflictId = `${remote.id}-conflict-${Date.now()}`;
      await table.put({
        ...remote,
        id: conflictId,
        userId,
        title: `[Conflict Copy] ${String(remote.title || "Untitled")}`,
        syncStatus: "PENDING_SYNC",
      });
      return;
    }

    if (remoteTime > localTime && (remote.version || 1) > (local.version || 1)) {
      await table.put({ ...remote, userId, syncStatus: "SYNCED" });
      await localDb.sync_queue.delete(`${collection}:${remote.id}`);
    }
    // Otherwise keep local pending change to upload next
    return;
  }

  // Both synced: apply remote if newer or higher version
  const localTime = new Date(local.updatedAt).getTime();
  const remoteTime = new Date(remote.updatedAt).getTime();
  if (remoteTime >= localTime || (remote.version || 1) >= (local.version || 1)) {
    await table.put({ ...remote, userId, syncStatus: "SYNCED" });
  }
}

/**
 * Process queued local modifications and push them to /api/sync.
 */
export async function processSyncQueue(userId: string): Promise<number> {
  const items = await localDb.sync_queue
    .where("userId")
    .equals(userId)
    .filter((q) => q.syncStatus === "PENDING_SYNC")
    .toArray();

  if (items.length === 0) return 0;

  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      operations: items.map((i) => ({
        id: i.id,
        collection: i.collection,
        recordId: i.recordId,
        operation: i.operation,
        payload: i.payload,
        updatedAt: i.updatedAt,
      })),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "Sync request failed");
    for (const item of items) {
      await localDb.sync_queue.update(item.id, {
        syncStatus: "SYNC_ERROR",
        retries: (item.retries || 0) + 1,
        lastError: errText.slice(0, 200),
      });
    }
    throw new Error(errText);
  }

  const data = await res.json();
  const ackedIds: string[] = data.ackedIds || items.map((i) => i.id);

  for (const item of items) {
    if (ackedIds.includes(item.id)) {
      await localDb.sync_queue.delete(item.id);
      const table = getTable(item.collection);
      const existing = await table.get(item.recordId);
      if (existing) {
        await table.update(item.recordId, { syncStatus: "SYNCED" });
      }
    }
  }

  // Apply any server-side conflict copies or canonical records returned
  if (Array.isArray(data.conflicts)) {
    for (const c of data.conflicts as { collection: SyncCollection; record: SyncMeta & Record<string, unknown> }[]) {
      await resolveSyncConflicts(userId, c.collection, c.record);
    }
  }

  return ackedIds.length;
}

/**
 * Download remote changes from MongoDB / cloud backend into IndexedDB.
 */
export async function downloadRemoteChanges(userId: string, since?: string): Promise<number> {
  const url = since ? `/api/sync?since=${encodeURIComponent(since)}` : "/api/sync";
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Failed to download remote changes");
  }

  const data = await res.json();
  const collections = (data.collections || {}) as Record<
    SyncCollection,
    (SyncMeta & Record<string, unknown>)[]
  >;

  let pulledCount = 0;
  for (const [col, records] of Object.entries(collections) as [
    SyncCollection,
    (SyncMeta & Record<string, unknown>)[],
  ][]) {
    if (!Array.isArray(records)) continue;
    for (const rec of records) {
      await resolveSyncConflicts(userId, col, rec);
      pulledCount++;
    }
  }

  return pulledCount;
}

/**
 * Retry any failed items in the sync queue.
 */
export async function retryFailedSync(userId: string): Promise<{ pushed: number; pulled: number }> {
  const failed = await localDb.sync_queue
    .where("userId")
    .equals(userId)
    .filter((q) => q.syncStatus === "SYNC_ERROR")
    .toArray();

  for (const f of failed) {
    await localDb.sync_queue.update(f.id, { syncStatus: "PENDING_SYNC", lastError: undefined });
  }

  return syncPendingChanges(userId);
}

/**
 * Full bidirectional sync: push local queue, then pull remote updates.
 */
export async function syncPendingChanges(
  userId: string
): Promise<{ pushed: number; pulled: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { pushed: 0, pulled: 0 };
  }
  if (syncInFlight) return { pushed: 0, pulled: 0 };

  syncInFlight = true;
  try {
    const pushed = await processSyncQueue(userId);
    const since =
      typeof window !== "undefined"
        ? localStorage.getItem(`${LAST_SYNC_KEY_PREFIX}${userId}`) || undefined
        : undefined;
    const pulled = await downloadRemoteChanges(userId, since);

    const now = new Date().toISOString();
    if (typeof window !== "undefined") {
      localStorage.setItem(`${LAST_SYNC_KEY_PREFIX}${userId}`, now);
    }

    await localDb.sync_logs.put({
      id: generateId(),
      userId,
      status: "SUCCESS",
      message: `Synchronized (${pushed} pushed, ${pulled} pulled)`,
      pushedCount: pushed,
      pulledCount: pulled,
      timestamp: now,
    });

    return { pushed, pulled };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Sync failed";
    await localDb.sync_logs.put({
      id: generateId(),
      userId,
      status: "ERROR",
      message: msg,
      pushedCount: 0,
      pulledCount: 0,
      timestamp: new Date().toISOString(),
    });
    throw err;
  } finally {
    syncInFlight = false;
  }
}

export async function getSyncHistory(userId: string): Promise<SyncLogItem[]> {
  return localDb.sync_logs
    .where("userId")
    .equals(userId)
    .reverse()
    .limit(25)
    .toArray();
}

export async function clearSyncHistory(userId: string): Promise<void> {
  await localDb.sync_logs.where("userId").equals(userId).delete();
}

export async function registerBackgroundSync(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    };
    if (reg.sync) {
      await reg.sync.register("bloom-cloud-sync");
    }
  } catch {
    // Background Sync not supported on this browser; foreground sync handles it
  }
}

// Re-export type for convenience
export type { SyncQueueItem };
