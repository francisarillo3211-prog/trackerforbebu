"use client";

import React from "react";
import { BottomSheet } from "./BottomSheet";

interface ConfirmSheetProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
}

export function ConfirmSheet({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Delete",
  loading = false,
}: ConfirmSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <p className="text-sm text-[var(--fg-muted)] leading-relaxed mb-6">{description}</p>
      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-soft)] text-sm font-medium text-[var(--fg)] hover:opacity-90 transition"
        >
          Keep it
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className="flex-1 min-h-[44px] px-4 rounded-2xl bg-rose-500 text-white text-sm font-medium hover:bg-rose-600 disabled:opacity-50 transition"
        >
          {loading ? "Removing..." : confirmLabel}
        </button>
      </div>
    </BottomSheet>
  );
}
