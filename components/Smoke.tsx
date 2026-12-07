"use client";

import { useEffect, useRef } from "react";
import { journey, ROAST_STOP, STOPS } from "@/lib/journey";

/**
 * A light smoke haze around the roast stop, drawn on a half-resolution 2D
 * canvas: soft blurred puffs that rise, drift, grow and fade.
 */

type Puff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Growth per second. */
  gr: number;
  life: number;
  max: number;
  rot: number;
  vr: number;
  /** Which sprite. */
  s: number;
};

/** A 256px cloud: blurred radial blobs with a few holes punched out so puffs aren't perfect discs. */
function makeSprite(holes: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.filter = "blur(14px)";
  for (let i = 0; i < 26; i++) {
    const x = 128 + (Math.random() - 0.5) * 120;
    const y = 128 + (Math.random() - 0.5) * 120;
    const r = 20 + Math.random() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.12 + Math.random() * 0.12})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < holes; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 26, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fill();
  }
  return c;
}

export default function Smoke() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const resize = () => {
      canvas.width = innerWidth * 0.5;
      canvas.height = innerHeight * 0.5;
    };
    resize();
    addEventListener("resize", resize);

    const sprites = Array.from({ length: 4 }, (_, i) => makeSprite(6 + i));
    const puffs: Puff[] = [];
    let last = performance.now();
    let frame = 0;
    let level = 0;

    const spawn = (w: number, h: number) => {
      const wide = innerWidth >= 900 && innerWidth / innerHeight >= 1.05;
      // Most puffs rise off the bean; the rest roll along the floor.
      const fromBean = Math.random() < 0.8;
      const x = fromBean ? w * (wide ? 0.765 : 0.5) : Math.random() * w;
      const y = fromBean ? h * (wide ? 0.3 : 0.16) : h * (0.85 + Math.random() * 0.25);
      puffs.push({
        x: x + (Math.random() - 0.5) * w * (fromBean ? 0.08 : 0.2),
        y,
        vx: (Math.random() - 0.5) * 14,
        vy: -(18 + Math.random() * 30),
        r: (fromBean ? 40 : 70) + Math.random() * 50,
        gr: 18 + Math.random() * 22,
        life: 0,
        max: 5 + Math.random() * 4,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.4,
        s: Math.floor(Math.random() * sprites.length),
      });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      // Strongest at the roast stop, rising with its heat.
      const pos = journey.progress * (STOPS.length - 1);
      const near = journey.active ? Math.max(0, 1 - Math.abs(pos - ROAST_STOP) / 0.75) : 0;
      const target = near * Math.min(0.4, 0.08 + (journey.local[ROAST_STOP] ?? 0) * 0.35);
      level += (target - level) * Math.min(1, dt * 3);
      canvas.style.opacity = String(Math.min(1, level * 2));

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      if (level > 0.01 && puffs.length < Math.floor(level * 60) && Math.random() < 0.9) spawn(w, h);

      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.life += dt;
        if (p.life > p.max) {
          puffs.splice(i, 1);
          continue;
        }
        p.vx += Math.sin(now / 1400 + p.rot) * 3 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += p.gr * dt;
        p.rot += p.vr * dt;
        ctx.save();
        ctx.globalAlpha = Math.sin(Math.PI * (p.life / p.max)) * 0.3;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const size = p.r * 2;
        ctx.drawImage(sprites[p.s], -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={ref} className="smoke" aria-hidden />;
}
