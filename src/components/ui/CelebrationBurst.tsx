"use client";

import React, { useEffect, useState } from "react";

interface Particle {
  id: number;
  tx: string;
  ty: string;
  rot: string;
  color: string;
  size: number;
  isCircle: boolean;
}

const COLORS = ["#D48C98", "#9B8EC4", "#7DA48E", "#E2957E", "#F2C6CE", "#C9DFD2"];

function buildParticles(count: number, seed: number): Particle[] {
  const list: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = ((Math.PI * 2) / count) * i + ((seed * 17 + i * 31) % 10) * 0.04;
    const dist = 48 + ((seed * 13 + i * 29) % 72);
    const tx = `${Math.round(Math.cos(angle) * dist)}px`;
    const ty = `${Math.round(Math.sin(angle) * dist - 22)}px`;
    const rot = `${((i % 2 === 0 ? 1 : -1) * (90 + ((i * 47) % 160)))}deg`;
    list.push({
      id: seed * 100 + i,
      tx,
      ty,
      rot,
      color: COLORS[i % COLORS.length],
      size: 6 + (i % 4),
      isCircle: i % 3 === 0,
    });
  }
  return list;
}

/**
 * Subtle, GPU-accelerated pastel confetti burst.
 * Trigger by incrementing `burstKey` (e.g., on task/habit completion or 100% progress).
 */
export function CelebrationBurst({
  burstKey,
  intensity = "small",
}: {
  burstKey: number;
  intensity?: "small" | "full";
}) {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    if (burstKey <= 0) return;
    const count = intensity === "full" ? 26 : 14;
    const startTimer = setTimeout(() => {
      setParticles(buildParticles(count, burstKey));
    }, 0);
    const clearTimer = setTimeout(() => {
      setParticles([]);
    }, 950);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(clearTimer);
    };
  }, [burstKey, intensity]);

  if (particles.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center overflow-hidden"
    >
      <div className="relative">
        {particles.map((p) => (
          <span
            key={p.id}
            className="animate-confetti absolute left-0 top-0 block"
            style={
              {
                width: `${p.size}px`,
                height: p.isCircle ? `${p.size}px` : `${Math.round(p.size * 0.55)}px`,
                borderRadius: p.isCircle ? "9999px" : "2px",
                backgroundColor: p.color,
                "--tx": p.tx,
                "--ty": p.ty,
                "--rot": p.rot,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
