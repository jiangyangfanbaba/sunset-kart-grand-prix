// The autopilot: steers toward a lookahead point on the centreline, holds a target speed,
// brakes for tight corners, rubber-bands gently against the player, and uses items when the
// moment is right. The same pilot drives the rivals and, with stronger settings, the player
// in the screenshot scenes. Pure logic, no drawing and no browser.

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Progress (lap * length + distance along) of every kart, for rubber-banding and item logic. */
function progressOf(kart, totalLength) {
  return kart.lap * totalLength + kart.mod;
}

/**
 * One step of driving for `kart`. Returns { throttle (-1..1), steer (-1..1), drift, useItem }.
 * `opts.lookahead` is how far ahead on the centreline to aim; `opts.speedMul` scales the
 * target speed (the shot-mode player runs hotter than a rival).
 */
export function autopilot(track, state, kart, opts = {}) {
  const lookahead = opts.lookahead ?? 90;
  const speedMul = opts.speedMul ?? 1;
  const totalLength = track.totalLength;
  const target = track.pointAt(kart.dist + lookahead);
  // Aim a little off the centreline: rivals hold their lane, and the player weaves gently,
  // so the pack spreads across the road instead of queuing nose to tail.
  const lateral = kart.isPlayer ? 20 * Math.sin(kart.dist * 0.0016) : kart.laneOffset || 0;
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const want = Math.atan2(target.y + ny * lateral - kart.y, target.x + nx * lateral - kart.x);
  const diff = normAngle(want - kart.heading);
  const steer = clamp(diff * 2.4, -1, 1);

  let maxSpeed = (kart.isPlayer ? 340 * (state.playerSpeedMul || 1) : 300 * kart.skill) * speedMul;
  if (!kart.isPlayer) {
    const player = state.karts[0];
    const gap = progressOf(player, totalLength) - progressOf(kart, totalLength);
    if (gap > 400) maxSpeed *= 1.08;
    else if (gap < -400) maxSpeed *= 0.94;
  }

  let throttle = 1;
  if (kart.speed > maxSpeed) throttle = 0;
  if (Math.abs(diff) > 0.8 && kart.speed > maxSpeed * 0.85) throttle = -0.5;

  let useItem = false;
  if (kart.item && kart.roulette <= 0) {
    const mine = progressOf(kart, totalLength);
    if (kart.item === 'rocket') {
      const ahead = state.karts.some(
        (k) => k !== kart && !k.finished && progressOf(k, totalLength) - mine > 0 && progressOf(k, totalLength) - mine < 220,
      );
      if (ahead) useItem = true;
    } else if (kart.item === 'oil') {
      const behind = state.karts.some(
        (k) => k !== kart && mine - progressOf(k, totalLength) > 0 && mine - progressOf(k, totalLength) < 130,
      );
      if (behind) useItem = true;
    } else if (kart.item === 'berry') {
      if (Math.abs(diff) < 0.25 && kart.speed > 180) useItem = true;
    } else if (kart.item === 'shield') {
      useItem = true;
    }
  }
  return { throttle, steer, drift: false, useItem };
}

/** The shot-mode player: a hotter pilot with a longer lookahead, so it can win the race. */
export function playerAutopilot(track, state, kart, opts = {}) {
  return autopilot(track, state, kart, { lookahead: 120, speedMul: opts.speedMul ?? 1.0 });
}
