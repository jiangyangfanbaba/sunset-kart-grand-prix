// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, countdown, play, paused and results.
//
// ?seed=N fixes the scenery and the item roulette. ?shot=start|play|item|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BOOST,
  EVENT_COUNTDOWN,
  EVENT_FINISH,
  EVENT_GO,
  EVENT_LAP,
  EVENT_PICKUP,
  EVENT_SPIN,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_COUNTDOWN,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_RESULTS,
  SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.state.track);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, seed);
  const sceneWorld = scene.world || world;
  let painted = 0;
  function paint() {
    renderer.draw(sceneWorld.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let screenBeforePause = SCREEN_PLAY;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.ensure();
    world.reset('countdown');
    accumulator = 0;
    screen = SCREEN_COUNTDOWN;
    announce('Sunset Kart Grand Prix. 3, 2, 1, go!');
  }

  function endGame() {
    screen = SCREEN_RESULTS;
    const player = world.state.karts[0];
    if (best === 0 || player.position < best) {
      best = player.position;
      saveBest(best);
    }
    announce(
      `Race over. You finished ${player.position} of ${world.state.karts.length}. Best finish ${best}.`,
    );
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) startGame();
    else if (actions & ACTION_PAUSE && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screenBeforePause = screen;
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = screenBeforePause;
      announce('Playing.');
    }
  }

  function handleEvents(events) {
    if (events & EVENT_COUNTDOWN) audio.beep(false);
    if (events & EVENT_GO) {
      audio.beep(true);
      screen = SCREEN_PLAY;
    }
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_BOOST) audio.boost();
    if (events & EVENT_SPIN) audio.thud();
    if (events & EVENT_LAP) {
      audio.beep(false);
      const player = world.state.karts[0];
      announce(`Lap ${Math.min(player.lap + 1, 3)} of 3. Position ${player.position}.`);
    }
    if (events & EVENT_FINISH) {
      audio.fanfare();
      endGame();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { throttle: 0, steer: 0, drift: false, useItem: false });
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      handleEvents(world.step(STEP, { throttle: 0, steer: 0, drift: false, useItem: false }));
      return;
    }
    if (screen === SCREEN_RESULTS) {
      world.step(STEP, { throttle: 0, steer: 0, drift: false, useItem: false });
      return;
    }
    handleEvents(world.step(STEP, input.drive()));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY || screen === SCREEN_RESULTS) {
      while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = world.state.karts[0];
    audio.update(Math.max(0, player.speed) / 340, player.drift, player.offTrack);
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the race run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screenBeforePause = screen;
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Kart Grand Prix. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
