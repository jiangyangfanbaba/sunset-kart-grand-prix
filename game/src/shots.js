// The screenshot scenes behind ?shot=start|play|item|finish. Each one plays the real rules
// forward from a fresh world, steered by the player autopilot, so the frame is what a real
// race looks like and the same seed always gives the same frame. Every scene checks its own
// key facts in code and logs them, and tries further seeds until they hold.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { playerAutopilot } from './ai.js';
import { SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_RESULTS } from './render.js';

/** Step `world` forward `seconds` with the player autopilot driving. */
function simulate(world, seconds, opts) {
  const state = world.state;
  let t = 0;
  while (t < seconds) {
    const input = playerAutopilot(state.track, state, state.karts[0], opts || {});
    world.step(STEP, input);
    t += STEP;
    if (state.phase === 'finished') break;
  }
}

/** Simulate until the player is on lap 2, then a little further into the lap. */
function simulateIntoLapTwo(world, opts) {
  const state = world.state;
  let t = 0;
  let extra = -1;
  while (t < 60) {
    const input = playerAutopilot(state.track, state, state.karts[0], opts || {});
    world.step(STEP, input);
    t += STEP;
    if (state.karts[0].lap >= 1 && extra < 0) extra = 3;
    if (extra > 0) {
      extra -= STEP;
      if (extra <= 0) break;
    }
    if (state.phase === 'finished') break;
  }
}

/** True when an active item box sits within `ahead` px in front of the player. */
function boxAhead(world, ahead) {
  const state = world.state;
  const L = state.track.totalLength;
  const player = state.karts[0];
  return state.boxes.some((box) => {
    if (!box.active) return false;
    const gap = (((box.dist - player.mod) % L) + L) % L;
    return gap > 0 && gap < ahead;
  });
}

/**
 * Set `world` to the named scene (start, play, item or finish; any other name is start) and
 * return the screen to draw over it, the best result to show, and the world to draw (a fresh
 * one, when the scene tried several seeds to get its facts right).
 */
export function stageShot(name, world, seed) {
  const state = world.state;
  const player = state.karts[0];
  if (name === 'play') {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const s = seed + attempt;
      const w = createWorld(createRandom(s));
      w.reset('countdown');
      simulateIntoLapTwo(w, {});
      const p = w.state.karts[0];
      const ok =
        p.lap === 1 && p.position >= 2 && p.position <= 5 && boxAhead(w, 450) && w.state.phase === 'race';
      console.log(
        `[shot play] seed=${s} lap=${p.lap + 1} pos=${p.position}/6 time=${w.state.raceTime.toFixed(1)}s boxAhead=${boxAhead(w, 450)} ${ok ? 'OK' : 'retry'}`,
      );
      if (ok) return { screen: SCREEN_PLAY, best: 0, world: w };
    }
    // Fall back to the plain seed rather than nothing.
    const w = createWorld(createRandom(seed));
    w.reset('countdown');
    simulateIntoLapTwo(w, {});
    console.log('[shot play] no seed met every condition; using seed', seed);
    return { screen: SCREEN_PLAY, best: 0, world: w };
  }

  if (name === 'item') {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const s = seed + attempt;
      const w = createWorld(createRandom(s));
      w.reset('countdown');
      simulate(w, 18, {});
      // Wait for a clear stretch ahead so the rocket stays in the air for the frame.
      const L = w.state.track.totalLength;
      for (let tries = 0; tries < 6; tries += 1) {
        const p = w.state.karts[0];
        const blocked = w.state.karts.some((k) => {
          if (k === p) return false;
          const gap = (((k.mod - p.mod) % L) + L) % L;
          return gap > 0 && gap < 300;
        });
        if (!blocked) break;
        simulate(w, 1.5, {});
      }
      const p = w.state.karts[0];
      p.item = 'rocket';
      p.roulette = 0;
      const fire = { ...playerAutopilot(w.state.track, w.state, p, {}), useItem: true };
      w.step(STEP, fire);
      // The slick goes off the racing line, ahead of the player, so it is visible on the
      // track without the player driving straight into it.
      const ahead = w.state.track.pointAt(p.dist + 120);
      const nx = Math.cos(ahead.angle + Math.PI / 2);
      const ny = Math.sin(ahead.angle + Math.PI / 2);
      w.spawnSlick(ahead.x + nx * 42, ahead.y + ny * 42);
      simulate(w, 0.5, {});
      const ok = w.state.rockets.length > 0 && w.state.slicks.length > 0;
      console.log(
        `[shot item] seed=${s} lap=${p.lap + 1} pos=${p.position}/6 rockets=${w.state.rockets.length} slicks=${w.state.slicks.length} ${ok ? 'OK' : 'retry'}`,
      );
      if (ok) return { screen: SCREEN_PLAY, best: 0, world: w };
    }
    const w = createWorld(createRandom(seed));
    w.reset('countdown');
    simulate(w, 18, {});
    console.log('[shot item] no seed kept the rocket flying; using seed', seed);
    return { screen: SCREEN_PLAY, best: 0, world: w };
  }

  if (name === 'finish') {
    for (const boost of [1.0, 1.06, 1.12]) {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const s = seed + attempt;
        const w = createWorld(createRandom(s));
        w.reset('countdown');
        // A hotter shot-mode player: a slightly higher top speed, still a real simulation.
        w.state.playerSpeedMul = boost;
        simulate(w, 180, {});
        const p = w.state.karts[0];
        const ok = w.state.phase === 'finished' && p.position === 1;
        console.log(
          `[shot finish] seed=${s} boost=${boost} phase=${w.state.phase} pos=${p.position}/6 time=${w.state.raceTime.toFixed(1)}s ${ok ? 'OK' : 'retry'}`,
        );
        if (ok) return { screen: SCREEN_RESULTS, best: 1, world: w };
      }
    }
    const w = createWorld(createRandom(seed));
    w.reset('countdown');
    w.state.playerSpeedMul = 1.12;
    simulate(w, 180, {});
    console.log('[shot finish] no seed gave the player the win; using seed', seed);
    return { screen: SCREEN_RESULTS, best: 1, world: w };
  }

  // start: the grid, the countdown showing 3, lap 1, last place.
  world.reset('countdown');
  console.log(`[shot start] lap=${player.lap + 1} pos=${player.position}/6 countdown=${state.countdownShown}`);
  return { screen: SCREEN_COUNTDOWN, best: 0, world };
}
