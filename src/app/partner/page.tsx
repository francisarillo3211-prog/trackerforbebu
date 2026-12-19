"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Heart, Lock, Send, Sparkles } from "lucide-react";

const PRESET_PROMPTS = [
  "Open when stressed",
  "Open when tired",
  "Open when you need a smile",
  "Open when you feel overwhelmed",
  "Open when you miss me",
  "Open when you need encouragement",
];

function PartnerForm() {
  const params = useSearchParams();
  const [code, setCode] = useState(params.get("code") || "");
  const [pin, setPin] = useState("");
  const [prompt, setPrompt] = useState(PRESET_PROMPTS[0]);
  const [customPrompt, setCustomPrompt] = useState("");
  const [message, setMessage] = useState("");
  const [author, setAuthor] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const finalPrompt = customPrompt.trim() || prompt;
    if (!code.trim() || !pin.trim() || !finalPrompt || !message.trim()) {
      setStatus({ type: "err", text: "Please fill in the code, PIN, prompt, and message." });
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/partner-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim(),
          pin: pin.trim(),
          prompt: finalPrompt,
          message: message.trim(),
          author: author.trim() || "With love",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", text: data.error || "Could not send note." });
      } else {
        setStatus({
          type: "ok",
          text: `Surprise note dropped into ${data.recipientName || "her"}'s Note Jar!`,
        });
        setMessage("");
        setCustomPrompt("");
      }
    } catch {
      setStatus({ type: "err", text: "Network error. Please try again." });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-8 bg-[var(--bg)]">
      <div className="w-full max-w-md card-surface p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto">
            <Heart className="w-6 h-6" />
          </div>
          <h1 className="font-editorial text-2xl font-semibold">Partner Surprise Note</h1>
          <p className="text-xs text-[var(--fg-muted)]">
            Drop an &ldquo;Open When...&rdquo; envelope into her Bloom Note Jar
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                Partner Code
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="From Settings"
                className="w-full min-h-[44px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
                Partner PIN
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  className="w-full min-h-[44px] pl-8 pr-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
              Envelope Prompt
            </label>
            <select
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            >
              {PRESET_PROMPTS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Or write a custom prompt..."
              className="w-full min-h-[42px] px-3 mt-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
              Your Message
            </label>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write something warm and encouraging..."
              className="w-full p-3.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--fg-muted)] mb-1">
              Signed As
            </label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="e.g. Love, Francis"
              className="w-full min-h-[44px] px-3.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>

          {status && (
            <div
              className={`p-3 rounded-2xl text-xs flex items-center gap-2 ${
                status.type === "ok"
                  ? "bg-[var(--sage-soft)] text-[var(--fg)]"
                  : "bg-rose-500/10 text-rose-500"
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{status.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={sending}
            className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? "Sending..." : "Send Surprise Note"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function PartnerPage() {
  return (
    <Suspense fallback={null}>
      <PartnerForm />
    </Suspense>
  );
}
