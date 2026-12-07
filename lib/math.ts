export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** Hermite ease of `v` between `edge0` and `edge1`, clamped to 0..1. */
export function smoothstep(v: number, edge0: number, edge1: number) {
  const t = clamp((v - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Mix two `#rrggbb` colours. */
export function mixHex(a: string, b: string, t: number) {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  return (
    "#" +
    [16, 8, 0]
      .map((shift) => Math.round(((x >> shift) & 255) * (1 - t) + ((y >> shift) & 255) * t))
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
  );
}

/** Perceived brightness of a `#rrggbb` colour, 0 to 1. */
export function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** `m:ss` */
export const formatClock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
