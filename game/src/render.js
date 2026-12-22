// Drawing only: the world's state and the current screen in, pixels out. The 1280x480
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Canvas shapes and text throughout: the track, the scenery, the karts, the items,
// the effects, the HUD and the panels.

import { FIELD, FONT, ITEMS, ITEM_ORDER, KART, LAPS, PALETTE } from './config.js';
import { COUNTDOWN_STEP } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const CONFETTI_COUNT = 120;

function hash(n) {
  let x = (n * 2654435761) | 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0x5bd1e995);
  x ^= x >>> 15;
  return ((x >>> 0) / 4294967296);
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

export function createRenderer(canvas, track) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let frame = 0;

  // Tyre-mark spots: short dark arcs along both wheel lines wherever the track bends.
  const tyreMarks = [];
  for (let i = 0; i < track.samples.length; i += 1) {
    const s = track.samples[i];
    if (s.curve < 0.015 || i % 2 !== 0) continue;
    tyreMarks.push({ x: s.x, y: s.y, angle: s.angle });
  }
  const confettiRandom = createRandom(7);
  const confetti = [];
  const confettiColours = ['#ff5d8f', '#ffd94d', '#4fc3f7', '#37b24d', '#9b59d0', '#ff7a1a'];
  for (let i = 0; i < CONFETTI_COUNT; i += 1) {
    confetti.push({
      x: confettiRandom() * FIELD.width,
      y: confettiRandom() * FIELD.height,
      speed: 40 + confettiRandom() * 70,
      sway: 20 + confettiRandom() * 40,
      phase: confettiRandom() * Math.PI * 2,
      colour: confettiColours[i % confettiColours.length],
      size: 4 + confettiRandom() * 5,
    });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight, stroke) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    if (stroke) {
      context.lineWidth = Math.max(3, size / 8);
      context.strokeStyle = 'rgba(20, 12, 24, 0.6)';
      context.strokeText(value, x, y);
    }
    context.fillStyle = color;
    context.fillText(value, x, y);
  }

  function tracePath() {
    context.beginPath();
    context.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.samples.length; i += 1) context.lineTo(track.samples[i].x, track.samples[i].y);
    context.closePath();
  }

  function drawScenery(state) {
    const decor = state.decor;
    // Grass patches for a lived-in lawn.
    for (const patch of decor.patches) {
      context.fillStyle = patch.light ? 'rgba(143, 184, 90, 0.5)' : 'rgba(109, 156, 66, 0.5)';
      context.beginPath();
      context.ellipse(patch.x, patch.y, patch.rx, patch.ry, 0, 0, Math.PI * 2);
      context.fill();
    }
    // The pond in the infield.
    context.fillStyle = PALETTE.pondDeep;
    context.beginPath();
    context.ellipse(decor.pond.x, decor.pond.y, decor.pond.rx + 4, decor.pond.ry + 4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.pond;
    context.beginPath();
    context.ellipse(decor.pond.x, decor.pond.y, decor.pond.rx, decor.pond.ry, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.55)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(decor.pond.x - 18, decor.pond.y - 8, 34, 12, -0.2, Math.PI * 1.05, Math.PI * 1.6);
    context.stroke();
    // The grandstand: a block with rows of tiny spectators.
    const g = decor.grandstand;
    context.fillStyle = '#8a3b2a';
    roundRectPath(context, g.x - 6, g.y - 14, g.w + 12, 20, 6);
    context.fill();
    context.fillStyle = '#c65f3d';
    roundRectPath(context, g.x, g.y, g.w, g.h, 6);
    context.fill();
    const crowd = ['#ffd94d', '#4fc3f7', '#ff5d8f', '#ffffff', '#37b24d', '#ff7a1a'];
    for (let row = 0; row < 4; row += 1) {
      for (let i = 0; i < 12; i += 1) {
        context.fillStyle = crowd[(row * 12 + i) % crowd.length];
        context.beginPath();
        context.arc(g.x + 12 + i * 13, g.y + 14 + row * 16, 4, 0, Math.PI * 2);
        context.fill();
      }
    }
    text('SUNSET STAND', g.x + g.w / 2, g.y + g.h - 6, 11, '#ffe9c9', 'center', 'bold');
    // Bushes, flowers, then trees (trunk + canopy).
    for (const bush of decor.bushes) {
      context.fillStyle = '#4e8a3a';
      context.beginPath();
      context.arc(bush.x, bush.y, bush.size, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#63a84b';
      context.beginPath();
      context.arc(bush.x - bush.size * 0.3, bush.y - bush.size * 0.3, bush.size * 0.6, 0, Math.PI * 2);
      context.fill();
    }
    for (const flower of decor.flowers) {
      context.fillStyle = flower.color;
      context.beginPath();
      context.arc(flower.x, flower.y, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    for (const tree of decor.trees) {
      context.fillStyle = '#6b4a2f';
      context.fillRect(tree.x - 2, tree.y, 4, tree.size * 0.8);
      context.fillStyle = '#3f7d33';
      context.beginPath();
      context.arc(tree.x, tree.y - tree.size * 0.4, tree.size, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#57a047';
      context.beginPath();
      context.arc(tree.x - tree.size * 0.35, tree.y - tree.size * 0.7, tree.size * 0.65, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#6db85a';
      context.beginPath();
      context.arc(tree.x + tree.size * 0.3, tree.y - tree.size * 0.75, tree.size * 0.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTrack(state) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawScenery(state);
    // Road: pale edge, asphalt, then the centre dashes.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.roadEdge;
    context.lineWidth = 118;
    tracePath();
    context.stroke();
    context.strokeStyle = PALETTE.road;
    context.lineWidth = 110;
    tracePath();
    context.stroke();
    // Red/white curbs on the corners.
    for (const curb of track.curbs) {
      context.save();
      context.translate(curb.x, curb.y);
      context.rotate(curb.angle);
      context.fillStyle = curb.colour === 'red' ? PALETTE.curbRed : PALETTE.curbWhite;
      context.fillRect(-6, -4, 12, 8);
      context.restore();
    }
    // Tyre marks through the corners.
    context.strokeStyle = 'rgba(20, 20, 26, 0.28)';
    context.lineWidth = 5;
    for (const mark of tyreMarks) {
      const nx = Math.cos(mark.angle + Math.PI / 2);
      const ny = Math.sin(mark.angle + Math.PI / 2);
      context.beginPath();
      context.moveTo(mark.x + nx * 20 - Math.cos(mark.angle) * 7, mark.y + ny * 20 - Math.sin(mark.angle) * 7);
      context.lineTo(mark.x + nx * 20 + Math.cos(mark.angle) * 7, mark.y + ny * 20 + Math.sin(mark.angle) * 7);
      context.stroke();
      context.beginPath();
      context.moveTo(mark.x - nx * 20 - Math.cos(mark.angle) * 7, mark.y - ny * 20 - Math.sin(mark.angle) * 7);
      context.lineTo(mark.x - nx * 20 + Math.cos(mark.angle) * 7, mark.y - ny * 20 + Math.sin(mark.angle) * 7);
      context.stroke();
    }
    // Centre dashes.
    context.strokeStyle = PALETTE.roadDash;
    context.globalAlpha = 0.75;
    context.lineWidth = 4;
    context.setLineDash([18, 22]);
    tracePath();
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
    // Chequered start/finish line across the road at distance zero.
    const start = track.pointAt(0);
    context.save();
    context.translate(start.x, start.y);
    context.rotate(start.angle);
    const square = 11;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 10; col += 1) {
        context.fillStyle = (row + col) % 2 === 0 ? '#14141a' : '#f8f8f8';
        context.fillRect(-55 + col * square, -11 + row * square, square, square);
      }
    }
    context.restore();
  }

  function drawItemIcon(kind, x, y, size) {
    const colour = ITEMS[kind].color;
    if (kind === 'berry') {
      context.fillStyle = colour;
      context.beginPath();
      context.arc(x, y + size * 0.08, size * 0.42, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#37b24d';
      context.beginPath();
      context.ellipse(x + size * 0.16, y - size * 0.34, size * 0.2, size * 0.1, -0.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(x - size * 0.14, y - size * 0.06, size * 0.09, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'oil') {
      context.fillStyle = '#241f2e';
      context.beginPath();
      context.moveTo(x, y - size * 0.42);
      context.quadraticCurveTo(x + size * 0.4, y + size * 0.1, x, y + size * 0.4);
      context.quadraticCurveTo(x - size * 0.4, y + size * 0.1, x, y - size * 0.42);
      context.fill();
      context.fillStyle = '#7a5fd0';
      context.beginPath();
      context.arc(x - size * 0.12, y + size * 0.08, size * 0.08, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'rocket') {
      context.save();
      context.translate(x, y);
      context.rotate(-Math.PI / 4);
      context.fillStyle = '#f8f8f8';
      roundRectPath(context, -size * 0.16, -size * 0.42, size * 0.32, size * 0.7, size * 0.14);
      context.fill();
      context.fillStyle = '#e23b3b';
      context.beginPath();
      context.moveTo(-size * 0.16, -size * 0.42);
      context.lineTo(0, -size * 0.62);
      context.lineTo(size * 0.16, -size * 0.42);
      context.closePath();
      context.fill();
      context.fillStyle = '#ff7a1a';
      context.beginPath();
      context.moveTo(0, size * 0.28);
      context.lineTo(-size * 0.14, size * 0.52);
      context.lineTo(size * 0.14, size * 0.52);
      context.closePath();
      context.fill();
      context.restore();
    } else if (kind === 'shield') {
      context.fillStyle = 'rgba(79, 195, 247, 0.55)';
      context.beginPath();
      context.arc(x, y, size * 0.42, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#bfe9ff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, size * 0.42, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(255,255,255,0.8)';
      context.beginPath();
      context.arc(x, y, size * 0.26, Math.PI * 1.1, Math.PI * 1.6);
      context.stroke();
    }
  }

  function drawBoxes(state) {
    for (const box of state.boxes) {
      if (!box.active) continue;
      const p = track.pointAt(box.dist);
      const bob = Math.sin(state.time * 3 + box.phase) * 3;
      const y = p.y + bob;
      context.save();
      context.shadowColor = 'rgba(255, 217, 77, 0.9)';
      context.shadowBlur = 14;
      context.fillStyle = '#fff3b0';
      roundRectPath(context, p.x - 14, y - 14, 28, 28, 6);
      context.fill();
      context.restore();
      context.strokeStyle = '#b8860b';
      context.lineWidth = 2;
      roundRectPath(context, p.x - 14, y - 14, 28, 28, 6);
      context.stroke();
      text('?', p.x, y + 7, 20, '#8a5a00', 'center', 'bold');
    }
  }

  function drawSlicks(state) {
    for (const slick of state.slicks) {
      context.fillStyle = 'rgba(24, 18, 32, 0.85)';
      context.beginPath();
      context.ellipse(slick.x, slick.y, 20, 12, 0.4, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(122, 95, 208, 0.5)';
      context.beginPath();
      context.ellipse(slick.x - 5, slick.y - 3, 8, 4, 0.4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawRockets(state) {
    for (const rocket of state.rockets) {
      context.save();
      context.translate(rocket.x, rocket.y);
      context.rotate(rocket.heading);
      context.fillStyle = '#ff7a1a';
      context.beginPath();
      context.moveTo(-12, 0);
      context.lineTo(-20, -4);
      context.lineTo(-20, 4);
      context.closePath();
      context.fill();
      context.fillStyle = '#f8f8f8';
      roundRectPath(context, -12, -5, 20, 10, 4);
      context.fill();
      context.fillStyle = '#e23b3b';
      context.beginPath();
      context.moveTo(8, -5);
      context.lineTo(16, 0);
      context.lineTo(8, 5);
      context.closePath();
      context.fill();
      context.restore();
    }
  }

  function drawKart(kart, state) {
    const boosting = kart.boost > 0 || kart.turbo > 0;
    // Shadow.
    context.fillStyle = 'rgba(20, 12, 24, 0.3)';
    context.beginPath();
    context.ellipse(kart.x + 3, kart.y + 4, 20, 13, kart.heading, 0, Math.PI * 2);
    context.fill();
    // Boost flames behind the kart.
    if (boosting) {
      const flicker = 0.6 + hash(frame * 7 + kart.number) * 0.6;
      context.save();
      context.translate(kart.x, kart.y);
      context.rotate(kart.heading);
      context.fillStyle = `rgba(255, ${Math.floor(140 + 60 * flicker)}, 40, 0.9)`;
      context.beginPath();
      context.moveTo(-18, -6);
      context.lineTo(-18 - 16 * flicker, 0);
      context.lineTo(-18, 6);
      context.closePath();
      context.fill();
      context.restore();
    }
    // Drift sparks at the rear wheels.
    if (kart.drift) {
      for (let i = 0; i < 4; i += 1) {
        const r = hash(frame * 13 + kart.number * 31 + i * 7);
        const side = i % 2 === 0 ? 1 : -1;
        const bx = kart.x - Math.cos(kart.heading) * 14 - Math.cos(kart.heading + Math.PI / 2) * side * 11 + (r - 0.5) * 8;
        const by = kart.y - Math.sin(kart.heading) * 14 - Math.sin(kart.heading + Math.PI / 2) * side * 11 + (r - 0.5) * 8;
        context.fillStyle = r < 0.5 ? '#ffd94d' : '#ff7a1a';
        context.beginPath();
        context.arc(bx, by, 2 + r * 2, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.save();
    context.translate(kart.x, kart.y);
    context.rotate(kart.heading);
    // Wheels.
    context.fillStyle = '#1c1a20';
    context.fillRect(-14, -13, 10, 6);
    context.fillRect(4, -13, 10, 6);
    context.fillRect(-14, 7, 10, 6);
    context.fillRect(4, 7, 10, 6);
    // Body.
    const blink = kart.spin > 0 && Math.floor(state.time * 12) % 2 === 0;
    context.globalAlpha = blink ? 0.55 : 1;
    context.fillStyle = kart.color;
    roundRectPath(context, -18, -11, 36, 22, 6);
    context.fill();
    context.strokeStyle = 'rgba(20, 12, 24, 0.5)';
    context.lineWidth = 1.5;
    roundRectPath(context, -18, -11, 36, 22, 6);
    context.stroke();
    // Nose stripe.
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.beginPath();
    context.moveTo(18, -6);
    context.lineTo(10, 0);
    context.lineTo(18, 6);
    context.closePath();
    context.fill();
    // Racing number on the rear.
    text(String(kart.number), -11, 4, 10, '#ffffff', 'center', 'bold');
    // Driver helmet.
    context.fillStyle = kart.helmet;
    context.beginPath();
    context.arc(1, 0, 6.5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(20, 12, 24, 0.45)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(1, 0, 6.5, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#241a2e';
    context.beginPath();
    context.arc(3.5, 0, 3, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.restore();
    // Bubble shield.
    if (kart.shield > 0) {
      context.fillStyle = 'rgba(79, 195, 247, 0.28)';
      context.beginPath();
      context.arc(kart.x, kart.y, 26, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(191, 233, 255, 0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(kart.x, kart.y, 26, 0, Math.PI * 2);
      context.stroke();
    }
    // The player's marker: a white ring and a bobbing arrow above the kart.
    if (kart.isPlayer) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(kart.x, kart.y, 24, 0, Math.PI * 2);
      context.stroke();
      const bob = Math.sin(state.time * 4) * 2;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(kart.x, kart.y - 30 + bob);
      context.lineTo(kart.x - 7, kart.y - 40 + bob);
      context.lineTo(kart.x + 7, kart.y - 40 + bob);
      context.closePath();
      context.fill();
      context.strokeStyle = 'rgba(20, 12, 24, 0.5)';
      context.lineWidth = 1;
      context.stroke();
    }
  }

  function drawKarts(state) {
    const sorted = [...state.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) drawKart(kart, state);
  }

  function drawHud(state) {
    const player = state.karts[0];
    context.textBaseline = 'alphabetic';
    // Position, top-left.
    const posColour = state.posFlash > 0 ? PALETTE.gold : PALETTE.text;
    text(ordinal(player.position), 24, 52, 46, posColour, 'left', 'bold', true);
    text(`/ ${state.karts.length}`, 24 + context.measureText(ordinal(player.position)).width + 8, 52, 22, PALETTE.muted, 'left', 'bold', true);
    text(player.name, 24, 76, 15, PALETTE.muted, 'left', 'bold', true);
    // Lap and timer, top-centre.
    text(`LAP ${Math.min(player.lap + 1, LAPS)}/${LAPS}`, FIELD.width / 2, 44, 30, PALETTE.text, 'center', 'bold', true);
    text(formatTime(state.raceTime), FIELD.width / 2, 72, 20, PALETTE.muted, 'center', 'bold', true);
    // Item slot, top-right, with the speed bar under it.
    const slotX = FIELD.width - 84;
    const slotY = 14;
    context.fillStyle = 'rgba(20, 12, 24, 0.55)';
    roundRectPath(context, slotX, slotY, 64, 64, 10);
    context.fill();
    context.strokeStyle = player.item ? ITEMS[player.item].color : 'rgba(255, 246, 232, 0.5)';
    context.lineWidth = 2.5;
    roundRectPath(context, slotX, slotY, 64, 64, 10);
    context.stroke();
    if (player.roulette > 0) {
      const cycling = ITEM_ORDER[Math.floor(state.time * 14) % ITEM_ORDER.length];
      drawItemIcon(cycling, slotX + 32, slotY + 32, 44);
    } else if (player.item) {
      drawItemIcon(player.item, slotX + 32, slotY + 30, 44);
      text(ITEMS[player.item].name, slotX + 32, slotY + 88, 13, PALETTE.text, 'center', 'bold', true);
    } else {
      text('?', slotX + 32, slotY + 44, 30, 'rgba(255,246,232,0.45)', 'center', 'bold');
    }
    const barX = slotX - 6;
    const barW = 76;
    context.fillStyle = 'rgba(20, 12, 24, 0.55)';
    roundRectPath(context, barX, slotY + 96, barW, 10, 5);
    context.fill();
    const ratio = Math.max(0, Math.min(1, player.speed / KART.maxSpeed));
    context.fillStyle = ratio > 0.85 ? '#ff5d5d' : ratio > 0.5 ? PALETTE.gold : '#37b24d';
    if (ratio > 0.02) {
      roundRectPath(context, barX, slotY + 96, barW * ratio, 10, 5);
      context.fill();
    }
    // Final lap banner.
    if (state.finalLapTimer > 0) {
      const pulse = 1 + Math.sin(state.time * 8) * 0.06;
      context.save();
      context.translate(FIELD.width / 2, 128);
      context.scale(pulse, pulse);
      text('FINAL LAP!', 0, 0, 44, PALETTE.gold, 'center', 'bold', true);
      context.restore();
    }
    // Controls hint, bottom-left.
    context.fillStyle = 'rgba(20, 12, 24, 0.45)';
    roundRectPath(context, 14, FIELD.height - 32, 430, 22, 8);
    context.fill();
    text('Arrows / WASD drive · Shift drift · Space use item · P pause · M mute', 24, FIELD.height - 16, 13, PALETTE.muted, 'left');
  }

  function drawCountdown(state) {
    const shown = state.countdownShown;
    const pulse = 1 + (state.countdown % COUNTDOWN_STEP) * 0.12;
    context.save();
    context.translate(FIELD.width / 2, FIELD.height / 2 - 10);
    context.scale(pulse, pulse);
    text(String(shown), 0, 0, 120, PALETTE.gold, 'center', 'bold', true);
    context.restore();
  }

  function drawGo(state) {
    if (state.raceTime < 0.6 && state.phase === 'race') {
      text('GO!', FIELD.width / 2, FIELD.height / 2 - 10, 110, '#37b24d', 'center', 'bold', true);
    }
  }

  function drawPanel(x, y, w, h) {
    context.fillStyle = 'rgba(36, 26, 46, 0.92)';
    roundRectPath(context, x, y, w, h, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    roundRectPath(context, x, y, w, h, 14);
    context.stroke();
  }

  function drawTitle(state, best) {
    const w = 620;
    const h = 330;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2 - 8;
    drawPanel(x, y, w, h);
    const gradient = context.createLinearGradient(x, 0, x + w, 0);
    gradient.addColorStop(0, PALETTE.titleA);
    gradient.addColorStop(1, PALETTE.titleB);
    context.fillStyle = gradient;
    context.font = `bold 52px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillText('SUNSET KART', FIELD.width / 2, y + 72);
    context.fillText('GRAND PRIX', FIELD.width / 2, y + 126);
    text('Sunset Loop · 3 laps · 6 karts · First across the line wins', FIELD.width / 2, y + 160, 17, PALETTE.muted, 'center');
    text('Arrows / WASD — drive      Shift — drift for a mini-turbo', FIELD.width / 2, y + 196, 17, PALETTE.text, 'center');
    text('Space — use item      P — pause      M — mute', FIELD.width / 2, y + 222, 17, PALETTE.text, 'center');
    if (best > 0) text(`Best finish so far: ${ordinal(best)} place`, FIELD.width / 2, y + 252, 17, PALETTE.gold, 'center', 'bold');
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) text('Press Space or click to start', FIELD.width / 2, y + 292, 20, PALETTE.gold, 'center', 'bold');
  }

  function drawPaused() {
    context.fillStyle = 'rgba(20, 12, 24, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 420;
    const h = 170;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    drawPanel(x, y, w, h);
    text('Paused', FIELD.width / 2, y + 72, 44, PALETTE.text, 'center', 'bold');
    text('Press P or Space to keep racing', FIELD.width / 2, y + 122, 18, PALETTE.muted, 'center');
  }

  function drawResults(state) {
    const player = state.karts[0];
    const won = player.position === 1;
    if (won) {
      const t = state.time;
      for (const piece of confetti) {
        const fall = (piece.y + piece.speed * t) % (FIELD.height + 20);
        const sway = Math.sin(t * 2 + piece.phase) * piece.sway * 0.2;
        context.fillStyle = piece.colour;
        context.save();
        context.translate(piece.x + sway, fall - 10);
        context.rotate(t * 2 + piece.phase);
        context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
        context.restore();
      }
    }
    const w = 640;
    const h = 330;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    drawPanel(x, y, w, h);
    const title = won ? '1st PLACE! You win!' : `Race over — ${ordinal(player.position)} place`;
    text(title, FIELD.width / 2, y + 58, won ? 44 : 36, won ? PALETTE.gold : PALETTE.text, 'center', 'bold');
    text(`Best lap ${formatTime(state.playerBestLap)}`, FIELD.width / 2, y + 88, 16, PALETTE.muted, 'center');
    const rows = state.results || [...state.karts].sort((a, b) => a.position - b.position);
    const top = y + 116;
    rows.forEach((kart, i) => {
      const rowY = top + i * 30;
      if (kart.isPlayer) {
        context.fillStyle = 'rgba(255, 217, 77, 0.22)';
        roundRectPath(context, x + 24, rowY - 20, w - 48, 26, 6);
        context.fill();
      }
      text(`${i + 1}`, x + 52, rowY, 18, PALETTE.text, 'center', 'bold');
      context.fillStyle = kart.color;
      context.beginPath();
      context.arc(x + 84, rowY - 6, 8, 0, Math.PI * 2);
      context.fill();
      text(kart.name, x + 104, rowY, 18, kart.isPlayer ? PALETTE.gold : PALETTE.text, 'left', 'bold');
      const gap = i === 0 ? formatTime(kart.displayTime) : `+${kart.displayGap.toFixed(2)}s`;
      text(gap, x + w - 52, rowY, 18, PALETTE.muted, 'right');
    });
    text('Press Space or click to race again', FIELD.width / 2, y + h - 22, 18, PALETTE.gold, 'center', 'bold');
  }

  /** Paint one frame: the track and karts, then the HUD or a panel for the screen. */
  function draw(state, screen, best) {
    frame += 1;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawTrack(state);
    drawSlicks(state);
    drawBoxes(state);
    drawRockets(state);
    drawKarts(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_PLAY) drawGo(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_RESULTS) drawResults(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
