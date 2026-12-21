"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Heart, Mail, MailOpen, Plus, Sparkles, Trash2 } from "lucide-react";
import { useApp } from "./AppContext";
import { BottomSheet } from "./ui/BottomSheet";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import {
  deleteLocalOpenWhenNote,
  getLocalOpenWhenNotes,
  markOpenWhenOpened,
  saveLocalOpenWhenNote,
} from "@/lib/offlineStore";
import { LocalOpenWhenNote } from "@/lib/localDb";

const DEFAULT_PROMPTS = [
  "Open when stressed",
  "Open when tired",
  "Open when you need a smile",
  "Open when you feel overwhelmed",
];

export function OpenWhenJarCard() {
  const { user, dataRevision, requestSync, notify } = useApp();
  const [notes, setNotes] = useState<LocalOpenWhenNote[]>([]);
  const [jarOpen, setJarOpen] = useState(false);
  const [activeNote, setActiveNote] = useState<LocalOpenWhenNote | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LocalOpenWhenNote | null>(null);

  const [prompt, setPrompt] = useState(DEFAULT_PROMPTS[0]);
  const [message, setMessage] = useState("");
  const [author, setAuthor] = useState("");

  const load = useCallback(async () => {
    if (!user?.id) return;
    setNotes(await getLocalOpenWhenNotes(user.id));
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const openEnvelope = async (note: LocalOpenWhenNote) => {
    setActiveNote(note);
    if (user?.id && !note.opened_at) {
      await markOpenWhenOpened(user.id, note.id);
      requestSync();
      void load();
    }
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !prompt.trim() || !message.trim()) return;
    await saveLocalOpenWhenNote(user.id, {
      prompt: prompt.trim(),
      message: message.trim(),
      author: author.trim() || user.name,
    });
    notify("Note placed in the jar");
    setMessage("");
    setAddOpen(false);
    requestSync();
    void load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    await deleteLocalOpenWhenNote(user.id, deleteTarget.id);
    notify("Note removed");
    setDeleteTarget(null);
    if (activeNote?.id === deleteTarget.id) setActiveNote(null);
    requestSync();
    void load();
  };

  const unreadCount = notes.filter((n) => !n.opened_at).length;

  return (
    <>
      <button
        type="button"
        onClick={() => setJarOpen(true)}
        className="tap-scale w-full card-surface p-4 flex items-center justify-between gap-3 text-left bg-[var(--accent-soft)]/35 hover:bg-[var(--accent-soft)]/55 transition"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0 ${
              unreadCount > 0 ? "animate-soft-glow" : ""
            }`}
          >
            <Mail className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold flex items-center gap-1.5">
              <span>&ldquo;Open When...&rdquo; Note Jar</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold">
                  {unreadCount} new
                </span>
              )}
            </p>
            <p className="text-xs text-[var(--fg-muted)] truncate">
              {notes.length === 0
                ? "Encouraging envelopes for whenever you need them"
                : `${notes.length} envelope${notes.length === 1 ? "" : "s"} waiting for you`}
            </p>
          </div>
        </div>
        <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
      </button>

      {/* Jar List Sheet */}
      <BottomSheet
        open={jarOpen}
        onClose={() => setJarOpen(false)}
        title="Open When... Note Jar"
        subtitle="Tap an envelope whenever you need a comforting word"
      >
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="w-full min-h-[44px] rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add an Envelope</span>
          </button>

          {notes.length === 0 ? (
            <p className="text-xs text-[var(--fg-muted)] text-center py-6 leading-relaxed">
              Your Note Jar is empty. Add your own encouraging notes, or set up a Partner Surprise
              Link in Profile &amp; Settings!
            </p>
          ) : (
            <div className="space-y-2">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 transition ${
                    !n.opened_at
                      ? "bg-[var(--accent-soft)]/50 border-[var(--accent)]/40"
                      : "bg-[var(--bg)] border-[var(--border)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void openEnvelope(n)}
                    className="flex-1 flex items-center gap-3 text-left min-w-0"
                  >
                    {!n.opened_at ? (
                      <Mail className="w-5 h-5 text-[var(--accent)] shrink-0" />
                    ) : (
                      <MailOpen className="w-5 h-5 text-[var(--fg-muted)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{n.prompt}</p>
                      <p className="text-[11px] text-[var(--fg-muted)]">
                        {!n.opened_at ? "Sealed · Tap to open" : `From ${n.author}`}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(n)}
                    aria-label="Delete note"
                    className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Opened Note Reader */}
      <BottomSheet
        open={Boolean(activeNote)}
        onClose={() => setActiveNote(null)}
        title={activeNote?.prompt || "Note"}
      >
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-[var(--accent-soft)]/40 border border-[var(--border)]">
            <p className="text-sm text-[var(--fg)] leading-relaxed whitespace-pre-wrap">
              {activeNote?.message}
            </p>
            <p className="text-xs font-medium text-[var(--accent)] mt-4 flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5" />
              <span>{activeNote?.author}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveNote(null)}
            className="w-full min-h-[44px] rounded-2xl bg-[var(--bg-soft)] text-sm font-medium"
          >
            Keep Safe in Jar
          </button>
        </div>
      </BottomSheet>

      {/* Add Note Sheet */}
      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title="New Open When Envelope">
        <form onSubmit={addNote} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Prompt</label>
            <input
              type="text"
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Open when stressed"
              className="w-full min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Message</label>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write something comforting..."
              className="w-full p-3.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">From</label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Your name"
              className="w-full min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[46px] rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold"
          >
            Seal Envelope
          </button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Remove envelope?"
        description={`Delete "${deleteTarget?.prompt}" from your Note Jar?`}
      />
    </>
  );
}
