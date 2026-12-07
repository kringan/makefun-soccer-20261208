// Small vector and geometry helpers plus the seeded RNG that keeps staged shots repeatable.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function vec(x, y) {
  return { x, y };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v, s) {
  return { x: v.x * s, y: v.y * s };
}

export function len(v) {
  return Math.hypot(v.x, v.y);
}

export function lenSq(v) {
  return v.x * v.x + v.y * v.y;
}

export function norm(v) {
  const l = len(v);
  return l > 1e-6 ? { x: v.x / l, y: v.y / l } : { x: 0, y: 0 };
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clampToRect(p, rect, margin = 0) {
  return {
    x: clamp(p.x, rect.left + margin, rect.right - margin),
    y: clamp(p.y, rect.top + margin, rect.bottom - margin),
  };
}

// True when the straight line a->b passes within `r` of point p (for pass-lane checks).
export function segmentNearPoint(a, b, p, r) {
  const ab = sub(b, a);
  const lSq = lenSq(ab);
  if (lSq < 1e-6) return dist(a, p) <= r;
  let t = ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / lSq;
  t = clamp(t, 0, 1);
  const closest = add(a, scale(ab, t));
  return dist(closest, p) <= r;
}
