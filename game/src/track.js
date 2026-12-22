// The Sunset Loop: a closed Catmull-Rom spline through the control points in config, sampled
// densely so the game can ask for a point at any distance along it, find the nearest point to
// a kart, and test whether a kart is on the road. Pure maths, no drawing and no browser.

import { ROAD_HALF, TRACK_POINTS } from './config.js';

/** Samples per spline segment: 24 gives ~10 px between samples, fine for physics and drawing. */
const SEGMENT_SAMPLES = 24;
/** Gates: ten checkpoints, evenly spaced, that a kart must pass before a lap counts. */
const GATE_COUNT = 10;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createTrack() {
  const points = TRACK_POINTS;
  const count = points.length;
  const samples = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let j = 0; j < SEGMENT_SAMPLES; j += 1) {
      const t = j / SEGMENT_SAMPLES;
      samples.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        y: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
        angle: 0,
        curve: 0,
      });
    }
  }
  const n = samples.length;
  const cumulative = new Array(n + 1);
  cumulative[0] = 0;
  for (let i = 0; i < n; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    a.angle = Math.atan2(samples[(i + 1) % n].y - samples[(i - 1 + n) % n].y, samples[(i + 1) % n].x - samples[(i - 1 + n) % n].x);
    cumulative[i + 1] = cumulative[i] + Math.hypot(dx, dy);
  }
  const totalLength = cumulative[n];
  // Curvature per sample, from how fast the heading turns: the renderer uses it for curbs
  // and tyre marks on the corners.
  for (let i = 0; i < n; i += 1) {
    const prev = samples[(i - 1 + n) % n];
    const next = samples[(i + 1) % n];
    samples[i].curve = Math.abs(normAngle(next.angle - prev.angle));
  }
  // Curb blocks: short red/white dashes along both road edges wherever the track bends.
  const curbs = [];
  for (let i = 0; i < n; i += 1) {
    if (samples[i].curve < 0.02) continue;
    if (i % 3 !== 0) continue;
    const s = samples[i];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const edge = ROAD_HALF + 4;
    const colour = Math.floor(i / 3) % 2 === 0 ? 'red' : 'white';
    curbs.push({ x: s.x + nx * edge, y: s.y + ny * edge, angle: s.angle, colour });
    curbs.push({ x: s.x - nx * edge, y: s.y - ny * edge, angle: s.angle, colour });
  }

  /** The point `distance` px along the centreline (wraps), with its heading. */
  function pointAt(distance) {
    let d = distance % totalLength;
    if (d < 0) d += totalLength;
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, n - 1);
    const a = samples[i];
    const b = samples[(i + 1) % n];
    const seg = cumulative[i + 1] - cumulative[i] || 1;
    const t = Math.min(1, Math.max(0, (d - cumulative[i]) / seg));
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: a.angle + normAngle(b.angle - a.angle) * t,
    };
  }

  /** The centreline point nearest to (x, y): its distance along the track and signed lateral offset. */
  function nearestPoint(x, y) {
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i += 1) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const s = samples[best];
    // Lateral offset, signed: positive is to the left of the direction of travel.
    const lateral = (x - s.x) * Math.cos(s.angle + Math.PI / 2) + (y - s.y) * Math.sin(s.angle + Math.PI / 2);
    return { distance: cumulative[best], lateral, x: s.x, y: s.y, angle: s.angle, index: best };
  }

  /** True when (x, y) is on the asphalt. */
  function isOnTrack(x, y) {
    return Math.abs(nearestPoint(x, y).lateral) < ROAD_HALF;
  }

  const gates = [];
  for (let i = 1; i < GATE_COUNT; i += 1) gates.push((i / GATE_COUNT) * totalLength);

  return { samples, totalLength, pointAt, nearestPoint, isOnTrack, gates, curbs, roadHalf: ROAD_HALF };
}
