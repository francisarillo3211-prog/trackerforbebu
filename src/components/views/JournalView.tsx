"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { BookHeart, Calendar, Camera, ChevronLeft, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { useApp } from "../AppContext";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { EmptyState } from "../ui/EmptyState";
import { todayISO } from "@/lib/dates";
import { generateId } from "@/lib/ids";
import { deleteLocalJournal, getLocalJournal, saveLocalJournal } from "@/lib/offlineStore";

interface JournalEntry {
  id: string;
  date: string;
  title: string;
  content: string;
  gratitude: string;
  proud_of: string;
  highlights: string;
  to_improve: string;
  little_things: string;
  photos: string[];
  updated_at: string;
}

async function compressImage(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 900;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function JournalView() {
  const { user, requestSync, dataRevision, notify } = useApp();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editingEntryRef = useRef<JournalEntry | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const list = await getLocalJournal(user.id, query, filterDate);
      setEntries(list as unknown as JournalEntry[]);
    } finally {
      setLoading(false);
    }
  }, [user, query, filterDate]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const startNew = () => {
    const fresh: JournalEntry = {
      id: generateId(),
      date: todayISO(),
      title: "",
      content: "",
      gratitude: "",
      proud_of: "",
      highlights: "",
      to_improve: "",
      little_things: "",
      photos: [],
      updated_at: new Date().toISOString(),
    };
    editingEntryRef.current = fresh;
    setEditingEntry(fresh);
    setSaveState("idle");
    setIsWriting(true);
  };

  const openEntry = (entry: JournalEntry) => {
    const copy = { ...entry };
    editingEntryRef.current = copy;
    setEditingEntry(copy);
    setSaveState("idle");
    setIsWriting(true);
  };

  const persistEntry = useCallback(
    async (draft: JournalEntry) => {
      if (!user?.id) return;
      if (
        !draft.title &&
        !draft.content &&
        !draft.gratitude &&
        !draft.proud_of &&
        !draft.highlights &&
        !draft.to_improve &&
        !draft.little_things &&
        draft.photos.length === 0
      ) {
        return;
      }
      setSaveState("saving");
      const saved = await saveLocalJournal(user.id, draft);
      if (saved.id && !draft.id) {
        setEditingEntry((prev) => (prev ? { ...prev, id: saved.id } : prev));
      }
      setSaveState("saved");
      requestSync();
      void load();
    },
    [user, requestSync, load]
  );

  const updateDraft = (patch: Partial<JournalEntry>) => {
    setEditingEntry((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      editingEntryRef.current = next;
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = setTimeout(() => {
        void persistEntry(next);
      }, 800);
      return next;
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !editingEntry) return;
    const compressed = await Promise.all(files.slice(0, 3).map(compressImage));
    const nextPhotos = [...editingEntry.photos, ...compressed].slice(0, 6);
    updateDraft({ photos: nextPhotos });
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    await deleteLocalJournal(user.id, deleteTarget.id);
    notify("Entry deleted");
    setDeleteTarget(null);
    if (isWriting) setIsWriting(false);
    requestSync();
    void load();
  };

  // Full-screen distraction-free writing mode
  if (isWriting && editingEntry) {
    return (
      <div className="fixed inset-0 z-50 bg-[var(--bg)] flex flex-col overflow-hidden">
        <div className="px-4 py-3 pt-safe border-b border-[var(--border)] flex items-center justify-between gap-2 bg-[var(--bg-elevated)]">
          <button
            type="button"
            onClick={async () => {
              if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
              const latest = editingEntryRef.current || editingEntry;
              if (latest) await persistEntry(latest);
              setIsWriting(false);
            }}
            className="min-h-[44px] px-2 flex items-center gap-1 text-sm font-medium text-[var(--fg)]"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Done</span>
          </button>
          <span className="text-xs text-[var(--fg-muted)]">
            {saveState === "saving" ? "Saving..." : saveState === "saved" ? "Auto-saved ✓" : "Memory Space"}
          </span>
          <input
            type="date"
            value={editingEntry.date}
            onChange={(e) => updateDraft({ date: e.target.value })}
            className="min-h-[38px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
          />
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 max-w-2xl w-full mx-auto space-y-5 pb-20">
          <input
            type="text"
            value={editingEntry.title}
            onChange={(e) => updateDraft({ title: e.target.value })}
            placeholder="Title of today's page..."
            className="w-full font-editorial text-2xl sm:text-3xl font-semibold bg-transparent focus:outline-none placeholder:text-[var(--fg-muted)]/50"
          />

          <textarea
            rows={7}
            value={editingEntry.content}
            onChange={(e) => updateDraft({ content: e.target.value })}
            placeholder="Pour your thoughts out freely here..."
            className="w-full p-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />

          {/* Little Things About My Day */}
          <div className="card-surface p-4 space-y-2 bg-[var(--accent-soft)]/40">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Little Things About My Day
            </label>
            <textarea
              rows={2}
              value={editingEntry.little_things}
              onChange={(e) => updateDraft({ little_things: e.target.value })}
              placeholder="A warm drink, a song you loved, a kind smile..."
              className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="card-surface p-3.5 space-y-1.5">
              <label className="text-xs font-semibold text-[var(--fg-muted)]">Grateful For</label>
              <textarea
                rows={2}
                value={editingEntry.gratitude}
                onChange={(e) => updateDraft({ gratitude: e.target.value })}
                placeholder="Three small blessings..."
                className="w-full p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div className="card-surface p-3.5 space-y-1.5">
              <label className="text-xs font-semibold text-[var(--fg-muted)]">Things I&apos;m Proud Of</label>
              <textarea
                rows={2}
                value={editingEntry.proud_of}
                onChange={(e) => updateDraft({ proud_of: e.target.value })}
                placeholder="Even the tiniest win counts..."
                className="w-full p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div className="card-surface p-3.5 space-y-1.5">
              <label className="text-xs font-semibold text-[var(--fg-muted)]">Today&apos;s Highlights</label>
              <textarea
                rows={2}
                value={editingEntry.highlights}
                onChange={(e) => updateDraft({ highlights: e.target.value })}
                placeholder="Favorite moment..."
                className="w-full p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div className="card-surface p-3.5 space-y-1.5">
              <label className="text-xs font-semibold text-[var(--fg-muted)]">Gently Improve</label>
              <textarea
                rows={2}
                value={editingEntry.to_improve}
                onChange={(e) => updateDraft({ to_improve: e.target.value })}
                placeholder="Tomorrow I'd love to..."
                className="w-full p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
          </div>

          {/* Photo Attachments */}
          <div className="card-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--fg-muted)]">Memory Photos</span>
              <label className="min-h-[40px] px-3.5 rounded-xl bg-[var(--bg-soft)] text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-4 h-4 text-[var(--accent)]" />
                <span>Add Photo</span>
                <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
            {editingEntry.photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {editingEntry.photos.map((src, idx) => (
                  <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-[var(--border)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="Memory" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft({ photos: editingEntry.photos.filter((_, i) => i !== idx) })
                      }
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">Journal &amp; Memories</h1>
          <p className="text-xs text-[var(--fg-muted)]">Your private digital sanctuary</p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Write</span>
        </button>
      </div>

      {/* Search & Calendar filter */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search memories, gratitude, highlights..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <Calendar className="w-4 h-4 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full min-h-[44px] pl-9 pr-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] text-xs"
            />
          </div>
          {filterDate && (
            <button
              type="button"
              onClick={() => setFilterDate("")}
              className="min-h-[44px] px-3 rounded-2xl bg-[var(--bg-soft)] text-xs"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-44 rounded-3xl bg-[var(--bg-soft)] animate-pulse" />
      ) : !entries.length ? (
        <EmptyState
          icon={BookHeart}
          title="Your pages await"
          description="Capture your thoughts, gratitude, proud moments, and the little things about your day."
          actionLabel="Write First Page"
          onAction={startNew}
        />
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <div key={entry.id} className="card-surface p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEntry(entry)}
                  className="flex-1 text-left min-w-0"
                >
                  <p className="text-[11px] font-medium text-[var(--accent)]">{entry.date}</p>
                  <h3 className="font-editorial text-xl font-semibold truncate">
                    {entry.title || "Untitled Reflection"}
                  </h3>
                  <p className="text-xs text-[var(--fg-muted)] line-clamp-2 mt-1">
                    {entry.content || entry.little_things || entry.gratitude}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(entry)}
                  aria-label="Delete entry"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {entry.little_things && (
                <div className="p-2.5 rounded-xl bg-[var(--accent-soft)]/50 text-xs text-[var(--fg)]">
                  <span className="font-semibold">Little things:</span> {entry.little_things}
                </div>
              )}
              {entry.photos.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pt-1">
                  {entry.photos.map((p, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={p}
                      alt="Memory thumbnail"
                      className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[var(--border)]"
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete journal entry?"
        description="This memory page will be permanently removed."
      />
    </div>
  );
}
