// The game's rules and state, with no drawing and no browser in it: the track, six karts,
// physics, drifting and mini-turbos, item boxes and items, laps through ten gates, positions,
// the countdown and the finish. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react (sounds, screens) without the world knowing about them.

import { BOX_FRACTIONS, BOX_RESPAWN, FIELD, ITEMS, KART, LAPS, ROSTER, ROAD_HALF } from './config.js';
import { createTrack } from './track.js';
import { autopilot } from './ai.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;
export const EVENT_PICKUP = 4;
export const EVENT_SPIN = 8;
export const EVENT_BOOST = 16;
export const EVENT_GO = 32;
export const EVENT_COUNTDOWN = 64;
export const EVENT_POSITION = 128;

const COUNTDOWN_SECONDS = 2.1;
export const COUNTDOWN_STEP = 0.7;

/** Grid slots, front to back, left then right: the player starts last, in 6th. */
const GRID_ORDER = [1, 2, 3, 4, 5, 0];

function rollItem(random) {
  let r = random();
  let acc = 0;
  for (const key of ['berry', 'oil', 'rocket', 'shield']) {
    acc += ITEMS[key].weight;
    if (r < acc) return key;
  }
  return 'berry';
}

export function createWorld(random) {
  const track = createTrack();
  const L = track.totalLength;

  const karts = ROSTER.map((r) => ({
    name: r.name,
    color: r.color,
    helmet: r.helmet,
    number: r.number,
    skill: r.skill,
    isPlayer: !!r.player,
    x: 0,
    y: 0,
    heading: 0,
    speed: 0,
    lap: 0,
    dist: 0,
    mod: 0,
    prevMod: 0,
    prevS: 0,
    nextGate: 0,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    displayTime: 0,
    displayGap: 0,
    position: 6,
    spin: 0,
    boost: 0,
    turbo: 0,
    shield: 0,
    drift: false,
    driftTime: 0,
    offTrack: false,
    item: null,
    roulette: 0,
    progress: 0,
  }));
  const player = karts[0];

  const boxes = BOX_FRACTIONS.map((fraction, i) => ({
    dist: fraction * L,
    active: true,
    respawn: 0,
    phase: i * 1.7,
  }));

  // Seeded scenery, placed once: trees, bushes and flowers anywhere off the road, a pond and
  // a grandstand in the infield. The renderer draws it; the rules never touch it.
  const decor = { trees: [], bushes: [], flowers: [], patches: [] };
  function clearOfRoad(x, y, margin) {
    return Math.abs(track.nearestPoint(x, y).lateral) > ROAD_HALF + margin;
  }
  const pond = { x: 890, y: 235, rx: 95, ry: 46 };
  const grandstand = { x: 255, y: 195, w: 170, h: 80 };
  function inRect(x, y, r, pad) {
    return x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
  }
  function inPond(x, y, pad) {
    const dx = (x - pond.x) / (pond.rx + pad);
    const dy = (y - pond.y) / (pond.ry + pad);
    return dx * dx + dy * dy < 1;
  }
  function freeSpot(margin) {
    for (let tries = 0; tries < 40; tries += 1) {
      const x = 30 + random() * (FIELD.width - 60);
      const y = 30 + random() * (FIELD.height - 60);
      if (!clearOfRoad(x, y, margin)) continue;
      if (inPond(x, y, 20) || inRect(x, y, grandstand, 20)) continue;
      return { x, y };
    }
    return null;
  }
  for (let i = 0; i < 26; i += 1) {
    const spot = freeSpot(28);
    if (spot) decor.trees.push({ ...spot, size: 13 + random() * 9 });
  }
  for (let i = 0; i < 18; i += 1) {
    const spot = freeSpot(18);
    if (spot) decor.bushes.push({ ...spot, size: 7 + random() * 6 });
  }
  for (let i = 0; i < 34; i += 1) {
    const spot = freeSpot(12);
    if (spot) decor.flowers.push({ ...spot, color: ['#ff8fb3', '#ffd94d', '#ffffff', '#c99aff'][i % 4] });
  }
  for (let i = 0; i < 8; i += 1) {
    const spot = freeSpot(60);
    if (spot) decor.patches.push({ ...spot, rx: 60 + random() * 90, ry: 26 + random() * 34, light: random() < 0.5 });
  }
  decor.pond = pond;
  decor.grandstand = grandstand;

  /** The shot-mode player may run a little hotter (the finish scene); the live game is 1. */
  const state = {
    track,
    karts,
    boxes,
    rockets: [],
    slicks: [],
    decor,
    phase: 'title',
    countdown: COUNTDOWN_SECONDS,
    countdownShown: 3,
    raceTime: 0,
    time: 0,
    finalLapTimer: 0,
    posFlash: 0,
    playerPosition: 6,
    playerBestLap: null,
    results: null,
    playerSpeedMul: 1,
  };

  function gridSpot(slot) {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const dist = -45 - row * 50;
    const lateral = col === 0 ? -28 : 28;
    const p = track.pointAt(dist);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    return { x: p.x + nx * lateral, y: p.y + ny * lateral, heading: p.angle, dist };
  }

  function reset(phase) {
    for (let slot = 0; slot < 6; slot += 1) {
      const kart = karts[GRID_ORDER[slot]];
      const spot = gridSpot(slot);
      kart.x = spot.x;
      kart.y = spot.y;
      kart.heading = spot.heading;
      kart.speed = 0;
      kart.lap = 0;
      kart.dist = spot.dist;
      kart.mod = ((spot.dist % L) + L) % L;
      kart.prevMod = kart.mod;
      kart.prevS = kart.mod;
      kart.nextGate = 0;
      kart.lapStart = 0;
      kart.lapTimes = [];
      kart.finished = false;
      kart.finishTime = 0;
      kart.displayTime = 0;
      kart.displayGap = 0;
      kart.position = slot + 1;
      kart.spin = 0;
      kart.boost = 0;
      kart.turbo = 0;
      kart.shield = 0;
      kart.drift = false;
      kart.driftTime = 0;
      kart.offTrack = false;
      kart.item = null;
      kart.roulette = 0;
      kart.progress = kart.dist;
      // Each rival holds its own lane across the road, so the pack spreads out and the
      // player can find room to pass; the player runs the centreline.
      kart.laneOffset = [0, -26, 12, -12, 24, -4][karts.indexOf(kart)] || 0;
    }
    for (const box of boxes) {
      box.active = true;
      box.respawn = 0;
    }
    state.rockets.length = 0;
    state.slicks.length = 0;
    state.phase = phase;
    state.countdown = COUNTDOWN_SECONDS;
    state.countdownShown = 3;
    state.raceTime = 0;
    state.time = 0;
    state.finalLapTimer = 0;
    state.posFlash = 0;
    state.playerPosition = 6;
    state.playerBestLap = null;
    state.results = null;
  }

  function spawnSlick(x, y) {
    state.slicks.push({ x, y, life: 20 });
  }

  function useItem(kart) {
    const kind = kart.item;
    kart.item = null;
    if (kind === 'berry') {
      kart.boost = 1.6;
      return EVENT_BOOST;
    }
    if (kind === 'oil') {
      spawnSlick(kart.x - Math.cos(kart.heading) * 26, kart.y - Math.sin(kart.heading) * 26);
      return 0;
    }
    if (kind === 'rocket') {
      state.rockets.push({
        x: kart.x + Math.cos(kart.heading) * 26,
        y: kart.y + Math.sin(kart.heading) * 26,
        heading: kart.heading,
        owner: kart,
        life: 2.5,
      });
      return 0;
    }
    if (kind === 'shield') {
      kart.shield = 8;
      return 0;
    }
    return 0;
  }

  function spinKart(kart, seconds) {
    if (kart.shield > 0) {
      kart.shield = 0;
      return false;
    }
    kart.spin = seconds;
    kart.speed *= 0.4;
    kart.driftTime = 0;
    kart.drift = false;
    return true;
  }

  function coast(kart, dt) {
    kart.speed = kart.speed > 0 ? Math.max(0, kart.speed - 200 * dt) : Math.min(0, kart.speed + 200 * dt);
    kart.x += Math.cos(kart.heading) * kart.speed * dt;
    kart.y += Math.sin(kart.heading) * kart.speed * dt;
  }

  function applyInput(kart, input, dt) {
    let events = 0;
    if (kart.finished) {
      coast(kart, dt);
      return 0;
    }
    if (kart.spin > 0) {
      kart.spin -= dt;
      kart.speed = kart.speed > 0 ? Math.max(0, kart.speed - 320 * dt) : Math.min(0, kart.speed + 320 * dt);
      kart.heading += 5.2 * dt;
    } else {
      if (kart.boost > 0) kart.boost -= dt;
      if (kart.turbo > 0) kart.turbo -= dt;
      if (kart.shield > 0) kart.shield -= dt;
      let max = kart.isPlayer ? KART.maxSpeed * (state.playerSpeedMul || 1) : 300 * kart.skill;
      if (!kart.isPlayer) {
        const gap = player.progress - kart.progress;
        if (gap > 400) max *= 1.08;
        else if (gap < -400) max *= 0.94;
      }
      if (kart.boost > 0) max *= 1.5;
      if (kart.turbo > 0) max *= 1.35;
      const near = track.nearestPoint(kart.x, kart.y);
      kart._near = near;
      kart.offTrack = Math.abs(near.lateral) > ROAD_HALF;
      const cap = kart.offTrack ? Math.min(max, KART.offTrackMax) : max;
      if (input.throttle > 0) kart.speed += KART.accel * (kart.offTrack ? 0.5 : 1) * dt;
      else if (input.throttle < 0) {
        if (kart.speed > 10) kart.speed -= KART.brake * dt;
        else kart.speed = Math.max(-KART.reverseMax, kart.speed - 140 * dt);
      } else {
        const drag = 90 * dt;
        kart.speed = kart.speed > 0 ? Math.max(0, kart.speed - drag) : Math.min(0, kart.speed + drag);
      }
      if (kart.speed > cap) kart.speed = Math.max(cap, kart.speed - 500 * dt);
      if (kart.speed < -KART.reverseMax) kart.speed = -KART.reverseMax;
      const speedFactor = Math.min(1, Math.abs(kart.speed) / 140);
      const drifting = input.drift && Math.abs(input.steer) > 0.25 && kart.speed > 150;
      if (drifting) {
        kart.driftTime += dt;
      } else {
        if (kart.driftTime > 0.45) {
          kart.turbo = 0.7;
          events |= EVENT_BOOST;
        }
        kart.driftTime = 0;
      }
      kart.drift = drifting;
      const rate = KART.steer * (drifting ? 1.35 : 1) * speedFactor;
      kart.heading += input.steer * rate * dt * Math.sign(kart.speed || 1);
      if (input.useItem && kart.item && kart.roulette <= 0) events |= useItem(kart);
    }
    kart.x += Math.cos(kart.heading) * kart.speed * dt;
    kart.y += Math.sin(kart.heading) * kart.speed * dt;
    return events;
  }

  function completeLap(kart) {
    kart.lap += 1;
    const lapTime = state.raceTime - kart.lapStart;
    kart.lapTimes.push(lapTime);
    kart.lapStart = state.raceTime;
    kart.nextGate = 0;
    let events = 0;
    if (kart.isPlayer) {
      if (state.playerBestLap === null || lapTime < state.playerBestLap) state.playerBestLap = lapTime;
      if (kart.lap === LAPS - 1) state.finalLapTimer = 2.5;
      events |= EVENT_LAP;
    }
    if (kart.lap >= LAPS) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
    }
    return events;
  }

  function updateGates(kart) {
    if (kart.finished) return 0;
    const near = kart._near || track.nearestPoint(kart.x, kart.y);
    let d = near.distance;
    let delta = d - kart.prevS;
    if (delta < -L / 2) delta += L;
    else if (delta > L / 2) delta -= L;
    kart.dist += delta;
    kart.prevS = d;
    const prevMod = kart.mod;
    kart.mod = ((kart.dist % L) + L) % L;
    let events = 0;
    if (kart.mod < prevMod && delta > 0 && prevMod > L * 0.9 && kart.mod < L * 0.1) {
      // Crossed the finish line going forward.
      if (kart.nextGate >= track.gates.length) events |= completeLap(kart);
    } else if (kart.mod > prevMod) {
      // A gate counts only when the kart actually crosses it going forward.
      while (
        kart.nextGate < track.gates.length &&
        prevMod < track.gates[kart.nextGate] &&
        kart.mod >= track.gates[kart.nextGate]
      ) {
        kart.nextGate += 1;
      }
    }
    kart.progress = kart.lap * L + kart.mod;
    return events;
  }

  function computePositions() {
    const sorted = [...karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((kart, i) => {
      kart.position = i + 1;
    });
    if (player.position !== state.playerPosition) {
      state.playerPosition = player.position;
      state.posFlash = 0.9;
      return EVENT_POSITION;
    }
    return 0;
  }

  function finalizeResults() {
    const winnerTime = Math.min(...karts.map((k) => (k.finished ? k.finishTime : Infinity)));
    for (const kart of karts) {
      if (kart.finished) {
        kart.displayTime = kart.finishTime;
      } else {
        const remaining = LAPS * L - kart.progress;
        kart.displayTime = state.raceTime + remaining / Math.max(150, Math.abs(kart.speed) || 200);
      }
      kart.displayGap = kart.displayTime - winnerTime;
    }
    state.results = [...karts].sort((a, b) => a.displayTime - b.displayTime);
  }

  function updateBoxes(dt) {
    for (const box of boxes) {
      if (box.active) continue;
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
    }
  }

  function updateRockets(dt) {
    let events = 0;
    for (let i = state.rockets.length - 1; i >= 0; i -= 1) {
      const rocket = state.rockets[i];
      rocket.x += Math.cos(rocket.heading) * 520 * dt;
      rocket.y += Math.sin(rocket.heading) * 520 * dt;
      rocket.life -= dt;
      let dead = rocket.life <= 0 || rocket.x < -20 || rocket.x > FIELD.width + 20 || rocket.y < -20 || rocket.y > FIELD.height + 20;
      if (!dead) {
        for (const kart of karts) {
          if (kart === rocket.owner || kart.spin > 0) continue;
          const dx = kart.x - rocket.x;
          const dy = kart.y - rocket.y;
          if (dx * dx + dy * dy < 22 * 22) {
            if (spinKart(kart, 1.2) && kart.isPlayer) events |= EVENT_SPIN;
            dead = true;
            break;
          }
        }
      }
      if (dead) state.rockets.splice(i, 1);
    }
    return events;
  }

  function updateSlicks(dt) {
    let events = 0;
    for (let i = state.slicks.length - 1; i >= 0; i -= 1) {
      const slick = state.slicks[i];
      slick.life -= dt;
      let dead = slick.life <= 0;
      if (!dead) {
        for (const kart of karts) {
          if (kart.spin > 0 || Math.abs(kart.speed) < 60) continue;
          const dx = kart.x - slick.x;
          const dy = kart.y - slick.y;
          if (dx * dx + dy * dy < 18 * 18) {
            if (spinKart(kart, 0.9) && kart.isPlayer) events |= EVENT_SPIN;
            dead = true;
            break;
          }
        }
      }
      if (dead) state.slicks.splice(i, 1);
    }
    return events;
  }

  function collideKarts() {
    for (let i = 0; i < karts.length; i += 1) {
      for (let j = i + 1; j < karts.length; j += 1) {
        const a = karts[i];
        const b = karts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = KART.radius * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        a.speed *= 0.98;
        b.speed *= 0.98;
      }
    }
  }

  /**
   * One fixed step. `input` is the player's { throttle, steer, drift, useItem }; rivals drive
   * themselves. Returns EVENT_* flags for what happened this step.
   */
  function step(dt, input) {
    state.time += dt;
    if (state.phase === 'title') return 0;
    if (state.posFlash > 0) state.posFlash -= dt;
    if (state.finalLapTimer > 0) state.finalLapTimer -= dt;

    if (state.phase === 'countdown') {
      const before = Math.ceil(state.countdown / COUNTDOWN_STEP);
      state.countdown -= dt;
      const after = Math.ceil(state.countdown / COUNTDOWN_STEP);
      let events = 0;
      if (after < before && after >= 1) {
        state.countdownShown = after;
        events |= EVENT_COUNTDOWN;
      }
      if (state.countdown <= 0) {
        state.phase = 'race';
        state.raceTime = 0;
        events |= EVENT_GO;
      }
      return events;
    }

    if (state.phase === 'finished') {
      for (const kart of karts) coast(kart, dt);
      updateBoxes(dt);
      return 0;
    }

    // Race.
    state.raceTime += dt;
    let events = 0;
    for (const kart of karts) {
      const kartInput = kart.isPlayer ? input : autopilot(track, state, kart);
      events |= applyInput(kart, kartInput, dt);
    }
    collideKarts();

    // Item pickups and the roulette that follows.
    for (const box of boxes) {
      if (!box.active) continue;
      const p = track.pointAt(box.dist);
      for (const kart of karts) {
        if (kart.item !== null || kart.roulette > 0) continue;
        const dx = kart.x - p.x;
        const dy = kart.y - p.y;
        if (dx * dx + dy * dy < 30 * 30) {
          box.active = false;
          box.respawn = BOX_RESPAWN;
          kart.roulette = 0.5;
          if (kart.isPlayer) events |= EVENT_PICKUP;
          break;
        }
      }
    }
    for (const kart of karts) {
      if (kart.roulette > 0) {
        kart.roulette -= dt;
        if (kart.roulette <= 0) kart.item = rollItem(random);
      }
    }

    events |= updateRockets(dt);
    events |= updateSlicks(dt);
    updateBoxes(dt);

    for (const kart of karts) events |= updateGates(kart);
    events |= computePositions();

    if (player.finished) {
      state.phase = 'finished';
      finalizeResults();
      events |= EVENT_FINISH;
    }
    return events;
  }

  reset('title');
  return { state, reset, step, spawnSlick };
}
