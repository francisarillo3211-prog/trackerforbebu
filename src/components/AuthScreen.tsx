"use client";

import React, { useState } from "react";
import { ArrowLeft, Flower2, KeyRound, Lock, Mail, Sparkles, User } from "lucide-react";
import { useApp } from "./AppContext";

export function AuthScreen() {
  const { refreshUser } = useApp();
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [includeStarter, setIncludeStarter] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      if (mode === "forgot") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not send reset code.");
        } else {
          setInfo(data.message || "Check your email for the 6-digit reset code.");
          setMode("reset");
        }
        return;
      }

      if (mode === "reset") {
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, code: resetCode, newPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not reset password.");
        } else {
          await refreshUser();
        }
        return;
      }

      const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, includeStarter }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
      } else {
        await refreshUser();
      }
    } catch {
      setError("Unable to connect. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }

  const isRecovery = mode === "forgot" || mode === "reset";

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-8 bg-[var(--bg)]">
      <div className="w-full max-w-md card-surface p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-3">
            <Flower2 className="w-7 h-7" />
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[var(--fg)]">
            {isRecovery ? "Reset Password" : "Welcome to Bloom"}
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            {isRecovery
              ? "We'll send a 6-digit code to your email so you can set a new password."
              : "Your private space for gentle habits, routines, mood, and daily reflections."}
          </p>
        </div>

        {!isRecovery ? (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-soft)] mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
                setInfo("");
              }}
              className={`min-h-[44px] rounded-xl text-sm font-medium transition ${
                mode === "register"
                  ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-sm"
                  : "text-[var(--fg-muted)]"
              }`}
            >
              Create Space
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
                setInfo("");
              }}
              className={`min-h-[44px] rounded-xl text-sm font-medium transition ${
                mode === "login"
                  ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-sm"
                  : "text-[var(--fg-muted)]"
              }`}
            >
              Sign In
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setInfo("");
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] mb-4"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Sign In
          </button>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                Your Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sophia"
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
          </div>

          {(mode === "login" || mode === "register") && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-[var(--fg-muted)]">
                  Password
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setError("");
                      setInfo("");
                    }}
                    className="text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
              {mode === "register" && password.length > 0 && (
                <p
                  className={`text-[11px] mt-1 ${
                    password.length >= 10
                      ? "text-[var(--sage)]"
                      : password.length >= 6
                      ? "text-[var(--fg-muted)]"
                      : "text-rose-500"
                  }`}
                >
                  {password.length < 6
                    ? `${6 - password.length} more character(s) needed`
                    : password.length >= 10
                    ? "Strong password ✓"
                    : "Good password ✓"}
                </p>
              )}
            </div>
          )}

          {mode === "reset" && (
            <>
              <div>
                <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                  6-Digit Reset Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="123456"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm tracking-widest text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--fg-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>
              </div>
            </>
          )}

          {mode === "register" && (
            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[var(--bg-soft)] cursor-pointer">
              <input
                type="checkbox"
                checked={includeStarter}
                onChange={(e) => setIncludeStarter(e.target.checked)}
                className="mt-0.5 accent-[var(--accent)] w-4 h-4"
              />
              <span className="text-xs text-[var(--fg-muted)] leading-relaxed">
                Include gentle starter habits &amp; daily routine templates (you can edit or remove them anytime)
              </span>
            </label>
          )}

          {info && (
            <div className="p-3 rounded-2xl bg-[var(--sage-soft)] border border-[var(--border)] text-xs text-[var(--fg)]">
              {info}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition"
          >
            <Sparkles className="w-4 h-4" />
            {loading
              ? "Please wait..."
              : mode === "forgot"
              ? "Send Reset Code"
              : mode === "reset"
              ? "Update Password & Sign In"
              : mode === "register"
              ? "Start My Space"
              : "Enter My Space"}
          </button>
        </form>
      </div>
    </div>
  );
}
