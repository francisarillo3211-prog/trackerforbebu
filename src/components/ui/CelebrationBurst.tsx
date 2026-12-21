"use client";

import React, { useEffect, useState } from "react";

interface Particle {
  id: number;
  txMid: string;
  tyMid: string;
  rotMid: string;
  tx: string;
  ty: string;
  rot: string;
  color: string;
  width: number;
  height: number;
  radius: string;
}

const COLORS = ["#D48C98", "#9B8EC4", "#7DA48E", "#E2957E", "#F0B6C2", "#B5D3C2", "#C7BBE8"];

function buildParticles(count: number, seed: number): Particle[] {
  const list: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = ((Math.PI * 2) / count) * i + ((seed * 17 + i * 31) % 10) * 0.05;
    const dist = 85 + ((seed * 19 + i * 37) % 105);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;

    // Arc upward first, then gently settle with gravity
    const txMid = `${Math.round(dx * 0.65)}px`;
    const tyMid = `${Math.round(dy * 0.65 - 48)}px`;
    const tx = `${Math.round(dx)}px`;
    const ty = `${Math.round(dy + 34)}px`;

    const dir = i % 2 === 0 ? 1 : -1;
    const rotMid = `${dir * (70 + ((i * 29) % 90))}deg`;
    const rot = `${dir * (180 + ((i * 53) % 180))}deg`;
    const isCircle = i % 3 === 0;
    const baseSize = 8 + (i % 5);

    list.push({
      id: seed * 100 + i,
      txMid,
      tyMid,
      rotMid,
      tx,
      ty,
      rot,
      color: COLORS[i % COLORS.length],
      width: baseSize,
      height: isCircle ? baseSize : Math.round(baseSize * 0.55),
      radius: isCircle ? "9999px" : "2.5px",
    });
  }
  return list;
}

/**
 * Crisp, tasteful pastel confetti burst with natural arc & gravity.
 * Trigger by incrementing `burstKey` on task/habit completion or 100% progress.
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
    const count = intensity === "full" ? 36 : 22;
    const startTimer = setTimeout(() => {
      setParticles(buildParticles(count, burstKey));
    }, 0);
    const clearTimer = setTimeout(() => {
      setParticles([]);
    }, 1150);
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
            className="animate-confetti absolute left-0 top-0 block shadow-sm"
            style={
              {
                width: `${p.width}px`,
                height: `${p.height}px`,
                borderRadius: p.radius,
                backgroundColor: p.color,
                "--tx-mid": p.txMid,
                "--ty-mid": p.tyMid,
                "--rot-mid": p.rotMid,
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
