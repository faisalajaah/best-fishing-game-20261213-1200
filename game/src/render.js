// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with a dark backdrop. Everything is canvas 2D — no images, no network — in a
// warm Senja sunset palette, with big numbers and strong contrast so the game
// stays readable in a small screenshot.
import {
  ANGLER, BAITS, BAIT_ORDER, DAY_CASTS, FIELD, FONT, PALETTE, PIER, ROD_TIP,
  RODS, ROD_ORDER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SHOP, SCREEN_SPOT,
  SCREEN_SUMMARY, SCREEN_TITLE, SPOTS, SPOT_ORDER, TIMES, WATER_Y,
} from './config.js';
import { PHASE_CAUGHT, PHASE_FIGHT, PHASE_NIBBLING, PHASE_WAITING } from './world.js';

const CLOUDS = [
  { x: 120, y: 70, w: 150, speed: 6 },
  { x: 620, y: 46, w: 200, speed: 4 },
  { x: 1020, y: 110, w: 130, speed: 8 },
];

function timeOfDay(state) {
  return TIMES[state.castsUsed < 4 ? 0 : state.castsUsed < 7 ? 1 : 2];
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function rr(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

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

  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function measure(value, size, weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    return context.measureText(value).width;
  }

  function wrapLines(value, maxWidth, size, weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line === '' ? word : `${line} ${word}`;
      if (context.measureText(next).width > maxWidth && line !== '') {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  // ---- scenery ----

  function drawSky(state) {
    const time = timeOfDay(state);
    const sky = context.createLinearGradient(0, 0, 0, WATER_Y + 40);
    sky.addColorStop(0, time.sky[0]);
    sky.addColorStop(0.55, time.sky[1]);
    sky.addColorStop(1, time.sky[2]);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, WATER_Y + 40);

    // Sun with a warm glow.
    const sun = time.sun;
    const glow = context.createRadialGradient(sun.x, sun.y, sun.r * 0.2, sun.x, sun.y, sun.r * 3.2);
    glow.addColorStop(0, 'rgba(255, 236, 180, 0.85)');
    glow.addColorStop(1, 'rgba(255, 236, 180, 0)');
    context.fillStyle = glow;
    context.fillRect(sun.x - sun.r * 3.2, sun.y - sun.r * 3.2, sun.r * 6.4, sun.r * 6.4);
    context.fillStyle = '#ffedb0';
    context.beginPath();
    context.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2);
    context.fill();

    // Slow clouds.
    context.fillStyle = 'rgba(255, 250, 240, 0.55)';
    for (const cloud of CLOUDS) {
      const cx = ((cloud.x + state.elapsed * cloud.speed) % (FIELD.width + 320)) - 160;
      context.beginPath();
      context.ellipse(cx, cloud.y, cloud.w / 2, 20, 0, 0, Math.PI * 2);
      context.ellipse(cx + cloud.w * 0.22, cloud.y + 8, cloud.w / 3, 15, 0, 0, Math.PI * 2);
      context.fill();
    }

    // Distant hills and the far shore, dark against the sunset.
    context.fillStyle = 'rgba(94, 58, 94, 0.55)';
    context.beginPath();
    context.moveTo(0, WATER_Y);
    context.quadraticCurveTo(320, WATER_Y - 62, 640, WATER_Y - 18);
    context.quadraticCurveTo(980, WATER_Y - 52, FIELD.width, WATER_Y - 8);
    context.lineTo(FIELD.width, WATER_Y);
    context.closePath();
    context.fill();
  }

  function drawWater(state) {
    const spot = SPOTS[state.spotId];
    const water = context.createLinearGradient(0, WATER_Y, 0, FIELD.height);
    water.addColorStop(0, spot.water[0]);
    water.addColorStop(1, spot.water[1]);
    context.fillStyle = water;
    context.fillRect(0, WATER_Y, FIELD.width, FIELD.height - WATER_Y);

    // Sun glitter on the surface.
    const time = timeOfDay(state);
    context.fillStyle = 'rgba(255, 220, 150, 0.28)';
    for (let index = 0; index < 26; index += 1) {
      const gx = time.sun.x + Math.sin(index * 2.7 + state.elapsed * 0.7) * (40 + index * 7);
      const gy = WATER_Y + 8 + index * 3.4;
      context.fillRect(gx, gy, 26 - index * 0.6, 2.5);
    }

    // Animated wave lines, brighter near the surface.
    for (let row = 0; row < 9; row += 1) {
      const y = WATER_Y + 18 + row * 52;
      context.strokeStyle = `rgba(255, 255, 255, ${0.22 - row * 0.018})`;
      context.lineWidth = 2;
      context.beginPath();
      for (let x = 0; x <= FIELD.width; x += 16) {
        const yy = y + Math.sin(x * 0.02 + state.elapsed * 1.6 + row * 1.3) * 4;
        if (x === 0) context.moveTo(x, yy);
        else context.lineTo(x, yy);
      }
      context.stroke();
    }

    // Spot scenery, drawn in the water before the pier covers the foreground.
    if (state.spotId === 'dermaga') {
      // Old mooring posts and a buoy.
      context.fillStyle = '#5d4128';
      for (const px of [520, 640, 880]) {
        context.fillRect(px, WATER_Y - 26, 14, 90);
        context.fillRect(px - 4, WATER_Y - 34, 22, 12);
      }
      const bx = 1000 + Math.sin(state.elapsed * 1.1) * 6;
      context.fillStyle = '#e8543a';
      context.beginPath();
      context.arc(bx, WATER_Y + 26 + Math.sin(state.elapsed * 2) * 3, 13, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f4efe4';
      context.fillRect(bx - 13, WATER_Y + 22, 26, 5);
    } else if (state.spotId === 'bakau') {
      // Mangrove trees on the right bank, roots reaching into the water.
      for (const tree of [{ x: 1120, h: 150 }, { x: 1210, h: 120 }]) {
        context.strokeStyle = '#4a3524';
        context.lineWidth = 7;
        for (let root = -2; root <= 2; root += 1) {
          context.beginPath();
          context.moveTo(tree.x + root * 14, WATER_Y + 130);
          context.quadraticCurveTo(tree.x + root * 22, WATER_Y + 40, tree.x + root * 8, WATER_Y - tree.h + 60);
          context.stroke();
        }
        context.fillStyle = '#2f6b3a';
        context.beginPath();
        context.arc(tree.x, WATER_Y - tree.h, 62, 0, Math.PI * 2);
        context.arc(tree.x - 44, WATER_Y - tree.h + 26, 40, 0, Math.PI * 2);
        context.arc(tree.x + 44, WATER_Y - tree.h + 26, 40, 0, Math.PI * 2);
        context.fill();
      }
    } else {
      // Laut Dalam: a rocky outcrop and a distant fishing boat.
      context.fillStyle = '#3a3f4a';
      context.beginPath();
      context.moveTo(1150, WATER_Y + 150);
      context.lineTo(1190, WATER_Y + 30);
      context.lineTo(1240, WATER_Y + 90);
      context.lineTo(1280, WATER_Y + 60);
      context.lineTo(1280, WATER_Y + 150);
      context.closePath();
      context.fill();
      const boatX = 820 + Math.sin(state.elapsed * 0.4) * 10;
      context.fillStyle = '#22303c';
      context.beginPath();
      context.moveTo(boatX, WATER_Y + 34);
      context.lineTo(boatX + 90, WATER_Y + 34);
      context.lineTo(boatX + 76, WATER_Y + 52);
      context.lineTo(boatX + 14, WATER_Y + 52);
      context.closePath();
      context.fill();
      context.fillRect(boatX + 42, WATER_Y + 6, 5, 28);
    }
  }

  function drawPier() {
    // Deck planks, front face, and posts going down into the water.
    context.fillStyle = PALETTE.pierDark;
    context.fillRect(PIER.x - 8, PIER.y, PIER.width + 16, 18);
    context.fillStyle = PALETTE.pier;
    context.fillRect(PIER.x, PIER.y, PIER.width, 16);
    context.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    context.lineWidth = 2;
    for (let x = PIER.x + 36; x < PIER.x + PIER.width; x += 36) {
      context.beginPath();
      context.moveTo(x, PIER.y);
      context.lineTo(x, PIER.y + 16);
      context.stroke();
    }
    context.fillStyle = PALETTE.pierDark;
    context.fillRect(PIER.x + 4, PIER.y + 16, PIER.width - 8, FIELD.height - PIER.y - 16);
    context.fillStyle = '#5d4128';
    for (const px of [PIER.x + 22, PIER.x + PIER.width - 34]) {
      context.fillRect(px, PIER.y + 10, 14, FIELD.height - PIER.y - 10);
    }
  }

  function drawAngler(state) {
    const hand = { x: ANGLER.x + 34, y: ANGLER.y - 66 };
    // Legs, torso, head with a straw hat, arms reaching to the rod.
    context.strokeStyle = '#33414f';
    context.lineWidth = 9;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(ANGLER.x - 6, ANGLER.y - 44);
    context.lineTo(ANGLER.x - 12, ANGLER.y);
    context.moveTo(ANGLER.x + 8, ANGLER.y - 44);
    context.lineTo(ANGLER.x + 14, ANGLER.y);
    context.stroke();
    context.strokeStyle = PALETTE.anglerShirt;
    context.lineWidth = 15;
    context.beginPath();
    context.moveTo(ANGLER.x, ANGLER.y - 44);
    context.lineTo(ANGLER.x + 2, ANGLER.y - 78);
    context.stroke();
    context.strokeStyle = PALETTE.anglerSkin;
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(ANGLER.x + 2, ANGLER.y - 72);
    context.lineTo(hand.x, hand.y);
    context.moveTo(ANGLER.x + 2, ANGLER.y - 66);
    context.lineTo(hand.x - 6, hand.y + 8);
    context.stroke();
    context.fillStyle = PALETTE.anglerSkin;
    context.beginPath();
    context.arc(ANGLER.x + 2, ANGLER.y - 88, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#d8b45a';
    context.beginPath();
    context.ellipse(ANGLER.x + 2, ANGLER.y - 96, 20, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(ANGLER.x - 7, ANGLER.y - 106, 18, 10);
    // The rod, from the hand out over the water.
    context.strokeStyle = '#7a5a38';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(hand.x, hand.y);
    context.lineTo(ROD_TIP.x, ROD_TIP.y);
    context.stroke();
    context.strokeStyle = '#a8873a';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(ROD_TIP.x - 14, ROD_TIP.y + 8);
    context.lineTo(ROD_TIP.x, ROD_TIP.y);
    context.stroke();
  }

  // ---- fish ----

  function drawFishShape(species, x, y, length, dir, alpha, thrash) {
    const height = length / species.body;
    context.save();
    context.translate(x, y);
    context.rotate((thrash ? Math.sin(thrash) * 0.25 : 0) * dir);
    context.scale(dir, 1);
    context.globalAlpha = alpha;
    // Tail, by shape.
    context.fillStyle = species.fin;
    context.beginPath();
    if (species.tail === 'fork') {
      context.moveTo(-length / 2, 0);
      context.lineTo(-length / 2 - length * 0.22, -height * 0.55);
      context.lineTo(-length / 2 - length * 0.1, 0);
      context.lineTo(-length / 2 - length * 0.22, height * 0.55);
    } else if (species.tail === 'crescent') {
      context.moveTo(-length / 2, 0);
      context.quadraticCurveTo(-length / 2 - length * 0.3, -height * 0.8, -length / 2 - length * 0.18, -height * 0.2);
      context.quadraticCurveTo(-length / 2 - length * 0.3, height * 0.8, -length / 2 - length * 0.18, height * 0.2);
      context.lineTo(-length / 2, 0);
    } else if (species.tail === 'whip') {
      context.moveTo(-length / 2, 0);
      context.lineTo(-length / 2 - length * 0.55, -height * 0.12);
      context.lineTo(-length / 2 - length * 0.5, height * 0.12);
    } else {
      context.moveTo(-length / 2, 0);
      context.quadraticCurveTo(-length / 2 - length * 0.22, -height * 0.6, -length / 2 - length * 0.2, 0);
      context.quadraticCurveTo(-length / 2 - length * 0.22, height * 0.6, -length / 2 - length * 0.2, 0);
    }
    context.closePath();
    context.fill();
    // Body: dark back on top, pale belly below.
    context.fillStyle = species.back;
    context.beginPath();
    context.ellipse(0, -height * 0.12, length / 2, height * 0.42, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = species.belly;
    context.beginPath();
    context.ellipse(0, height * 0.18, length / 2, height * 0.34, 0, 0, Math.PI * 2);
    context.fill();
    // Dorsal fin and eye.
    context.fillStyle = species.fin;
    context.beginPath();
    context.moveTo(-length * 0.1, -height * 0.4);
    context.lineTo(length * 0.12, -height * 0.4);
    context.lineTo(0, -height * 0.85);
    context.closePath();
    context.fill();
    context.fillStyle = '#1c2733';
    context.beginPath();
    context.arc(length * 0.32, -height * 0.08, Math.max(2, height * 0.09), 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawShadows(state) {
    for (const fish of state.shadows) {
      const scale = 0.8 + fish.depth * 0.7;
      const length = fish.cm * 1.15 * scale;
      context.save();
      context.globalAlpha = 0.3 + fish.depth * 0.35;
      context.fillStyle = '#0c2233';
      context.beginPath();
      context.ellipse(fish.x, fish.y, length / 2, (length / fish.species.body) / 2, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(fish.x - (length / 2) * fish.dir, fish.y);
      context.lineTo(fish.x - (length / 2 + length * 0.2) * fish.dir, fish.y - length * 0.14);
      context.lineTo(fish.x - (length / 2 + length * 0.2) * fish.dir, fish.y + length * 0.14);
      context.closePath();
      context.fill();
      context.restore();
    }
  }

  function drawBobberAndLine(state) {
    const bobber = state.bobber;
    if (bobber.state === 'rod') return;
    // The line, sagging a little between rod tip and bobber.
    const midX = (ROD_TIP.x + bobber.x) / 2;
    const midY = Math.min(ROD_TIP.y, bobber.y) - 18 + Math.abs(bobber.x - ROD_TIP.x) * 0.06;
    context.strokeStyle = 'rgba(244, 239, 228, 0.9)';
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(ROD_TIP.x, ROD_TIP.y);
    context.quadraticCurveTo(midX, midY, bobber.x, bobber.y);
    context.stroke();
    // The hooked fish rides the line just under the bobber, thrashing.
    if (state.current && state.phase === PHASE_FIGHT) {
      const fish = state.current;
      const fx = bobber.x - 10;
      const fy = bobber.y + 34 + Math.sin(state.elapsed * 9) * 5;
      if (fish.jumped) {
        drawFishShape(fish.species, fx, bobber.y - 26, Math.min(150, fish.cm * 2.4), 1, 1, state.elapsed * 14);
        drawSplashRing(bobber.x, bobber.y, 26);
      } else {
        drawFishShape(fish.species, fx, fy, Math.min(150, fish.cm * 2.4), 1, 0.95, state.elapsed * 14);
      }
    }
    // The bobber: red top, white bottom, dipping when something nibbles.
    const by = bobber.y + (bobber.dip || 0);
    context.fillStyle = '#e8543a';
    context.beginPath();
    context.arc(bobber.x, by - 3, 8, Math.PI, 0);
    context.fill();
    context.fillStyle = '#f4efe4';
    context.beginPath();
    context.arc(bobber.x, by + 3, 8, 0, Math.PI);
    context.fill();
    context.fillStyle = '#1c2733';
    context.fillRect(bobber.x - 1, by - 16, 2, 8);
    drawSplashRing(bobber.x, bobber.y, 16 + Math.sin(state.elapsed * 3) * 3);
  }

  function drawSplashRing(x, y, radius) {
    context.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(x, y, radius, radius * 0.32, 0, 0, Math.PI * 2);
    context.stroke();
  }

  function drawParticles(state) {
    context.fillStyle = 'rgba(220, 240, 255, 0.85)';
    for (const p of state.particles) {
      context.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawScene(state) {
    drawSky(state);
    drawWater(state);
    drawShadows(state);
    drawBobberAndLine(state);
    drawParticles(state);
    drawPier();
    drawAngler(state);
  }

  // ---- HUD and panels ----

  function drawHud(state, options) {
    const time = timeOfDay(state);
    const spot = SPOTS[state.spotId];
    const catches = state.log.length;
    context.fillStyle = 'rgba(16, 24, 33, 0.82)';
    context.fillRect(0, 0, FIELD.width, 64);
    // Coins, left: icon + number + unit, measured so the block's end is known.
    context.fillStyle = PALETTE.coin;
    context.beginPath();
    context.arc(34, 32, 14, 0, Math.PI * 2);
    context.fill();
    text('Rp', 34, 38, 15, '#8a6a1a', 'center', '700 ');
    const coinsStr = `${state.coins}`;
    text(coinsStr, 56, 42, 34, PALETTE.coin, 'left', '700 ');
    const koinX = 56 + measure(coinsStr, 34, '700 ') + 8;
    text('koin', koinX, 38, 18, PALETTE.muted, 'left');
    const leftEnd = koinX + measure('koin', 18);
    // Right cluster, laid out right-to-left from the edge with measured widths
    // and a fixed 24 px gap: the items can never touch, whatever the numbers are.
    // Order, left to right: Hari, Lempar, tangkapan.
    const rightItems = [
      { label: `${catches} tangkapan`, color: PALETTE.ok, weight: '700 ' },
      { label: `Lempar ${DAY_CASTS - state.castsUsed}/${DAY_CASTS}`, color: state.castsUsed >= DAY_CASTS ? PALETTE.danger : PALETTE.text, weight: '' },
      { label: `Hari ${state.day}`, color: PALETTE.text, weight: '700 ' },
    ];
    let cursor = FIELD.width - 24;
    for (const item of rightItems) {
      text(item.label, cursor, 40, 24, item.color, 'right', item.weight);
      cursor -= measure(item.label, 24, item.weight) + 24;
    }
    const rightStart = cursor + 24;
    // Centre: spot + time, centred in the free gap between the side blocks and
    // shrunk only if they would crowd it (never below 18 px).
    const centre = `${spot.name} · ${time.label} ${time.clock}`;
    let centreSize = 26;
    while (centreSize > 18 && measure(centre, centreSize, '700 ') > rightStart - leftEnd - 48) {
      centreSize -= 2;
    }
    text(centre, (leftEnd + rightStart) / 2, 40, centreSize, PALETTE.text, 'center', '700 ');
    // Rod and bait, bottom-left, small so they never fight the water.
    text(`${RODS[state.rodId].name} · ${BAITS[state.baitId].name}`, 16, FIELD.height - 16, 18, 'rgba(244, 239, 228, 0.85)', 'left');
    text(options.muted ? 'M: suara mati' : 'M: suara hidup', FIELD.width - 16, FIELD.height - 16, 16, 'rgba(244, 239, 228, 0.7)', 'right');
  }

  function drawTension(state) {
    if (state.phase !== PHASE_FIGHT || !state.current) return;
    const fish = state.current;
    const x = FIELD.width - 64;
    // The whole gauge lives inside one panel that sits fully below the 64 px
    // HUD (24 px margin) and ends well above the canvas bottom: nothing is
    // drawn above the panel top or below the panel bottom.
    const panelY = 88;
    const barY = panelY + 84; // after TENAGA label, stamina bar, TALI label
    const barH = 220;
    const panelH = 84 + barH + 78; // bar + % line + distance line + bottom pad
    // Panel is 100 px wide so the 13 px "TENAGA IKAN" label (~85 px) fits
    // inside it; its right edge stays at x + 42, 22 px inside the canvas.
    const cx = x - 8; // panel centre
    context.fillStyle = 'rgba(16, 24, 33, 0.8)';
    rr(context, x - 58, panelY, 100, panelH, 10);
    context.fill();
    // The fish's stamina, draining as it tires — inside the panel, above the bar.
    // Label baseline 28 px below the panel top so the cap tops clear the
    // panel's top edge by ~16 px; the bar sits below the label, not on it.
    const stamina = fish.maxStamina > 0 ? fish.stamina / fish.maxStamina : 0;
    text('TENAGA IKAN', cx, panelY + 28, 13, PALETTE.muted, 'center');
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    context.fillRect(cx - 22, panelY + 36, 44, 8);
    context.fillStyle = stamina > 0.4 ? '#7ddc8a' : '#f2c94c';
    context.fillRect(cx - 22, panelY + 36, 44 * stamina, 8);
    text('TALI', cx, barY - 10, 18, PALETTE.text, 'center', '700 ');
    const grad = context.createLinearGradient(0, barY + barH, 0, barY);
    grad.addColorStop(0, '#7ddc8a');
    grad.addColorStop(0.6, '#f2c94c');
    grad.addColorStop(1, '#ff6b5e');
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    rr(context, cx - 14, barY, 28, barH, 6);
    context.fill();
    const fillH = (state.tension / 100) * barH;
    context.fillStyle = grad;
    rr(context, cx - 14, barY + barH - fillH, 28, fillH, 6);
    context.fill();
    text(`${Math.round(state.tension)}%`, cx, barY + barH + 26, 18, state.tension > 75 ? PALETTE.danger : PALETTE.text, 'center', '700 ');
    text(`${state.distance.toFixed(1)} m`, cx, barY + barH + 52, 22, PALETTE.text, 'center', '700 ');
  }

  // Prominent horizontal tension meter for the fight: a TENSION label, a 0–100
  // bar with a red danger zone past 75, and the live value — readable in a
  // still frame, unlike the slim vertical gauge at the edge.
  function drawTensionBar(state) {
    if (state.phase !== PHASE_FIGHT || !state.current) return;
    const barW = 560;
    const barH = 26;
    const x = (FIELD.width - barW) / 2;
    const y = 84;
    context.fillStyle = 'rgba(16, 24, 33, 0.82)';
    rr(context, x - 130, y - 8, barW + 218, barH + 16, 10);
    context.fill();
    text('TENSION', x - 12, y + 21, 20, PALETTE.text, 'right', '800 ');
    // Track with the danger zone (75–100) shaded red under the fill.
    rr(context, x, y, barW, barH, 6);
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    context.fill();
    context.save();
    rr(context, x, y, barW, barH, 6);
    context.clip();
    context.fillStyle = 'rgba(255, 107, 94, 0.4)';
    context.fillRect(x + barW * 0.75, y, barW * 0.25, barH);
    const grad = context.createLinearGradient(x, 0, x + barW, 0);
    grad.addColorStop(0, '#7ddc8a');
    grad.addColorStop(0.6, '#f2c94c');
    grad.addColorStop(1, '#ff6b5e');
    context.fillStyle = grad;
    context.fillRect(x, y, (barW * clamp(state.tension, 0, 100)) / 100, barH);
    context.restore();
    context.strokeStyle = 'rgba(244, 239, 228, 0.6)';
    context.lineWidth = 2;
    rr(context, x, y, barW, barH, 6);
    context.stroke();
    text(`${Math.round(state.tension)}%`, x + barW + 12, y + 21, 20, state.tension > 75 ? PALETTE.danger : PALETTE.text, 'left', '800 ');
  }

  // "STRIKE!" tag pinned above the hooked fish so the fight reads in a still.
  function drawStrikeLabel(state) {
    if (state.phase !== PHASE_FIGHT || !state.current) return;
    const label = 'STRIKE! IKAN TERKAIT!';
    const size = 22;
    const w = measure(label, size, '800 ') + 32;
    const x = clamp(state.bobber.x, w / 2 + 8, FIELD.width - w / 2 - 8);
    const y = Math.max(150, state.bobber.y - 84);
    context.fillStyle = 'rgba(232, 84, 58, 0.95)';
    rr(context, x - w / 2, y - 24, w, 34, 8);
    context.fill();
    text(label, x, y, size, '#ffffff', 'center', '800 ');
  }

  function drawFightHints(state) {
    if (state.phase === PHASE_NIBBLING) {
      const flash = Math.floor(state.elapsed * 6) % 2 === 0;
      context.fillStyle = flash ? 'rgba(255, 107, 94, 0.92)' : 'rgba(28, 39, 51, 0.92)';
      rr(context, FIELD.width / 2 - 260, 84, 520, 64, 12);
      context.fill();
      text('ADA YANG GIGIT! TEKAN SPASI!', FIELD.width / 2, 126, 30, '#ffffff', 'center', '800 ');
    } else if (state.phase === PHASE_WAITING) {
      text('Menunggu gigitan... (Spasi: tarik kembali)', FIELD.width / 2, 96, 20, 'rgba(244, 239, 228, 0.9)', 'center');
    } else if (state.phase === PHASE_FIGHT) {
      // Below the tension bar (y 76–118), so the hint never sits on it.
      text('Tahan Spasi untuk menggulung — lepas saat tali memerah!', FIELD.width / 2, 150, 20, 'rgba(244, 239, 228, 0.95)', 'center');
      if (state.current) {
        // Own line below the hint: the fish has no top-level `name` — the
        // species name lives on fish.species.name (fish.js).
        text(`${state.current.species.name} · ${state.current.kg} kg`, FIELD.width / 2, 186, 24, PALETTE.coin, 'center', '700 ');
      }
    }
    if (state.message && state.phase !== PHASE_CAUGHT) {
      text(state.message, FIELD.width / 2, 212, 22, PALETTE.text, 'center');
    }
  }

  function drawCatchLog(state) {
    if (state.log.length === 0 || state.phase === PHASE_FIGHT) return;
    const shown = state.log.slice(-5).reverse();
    const panelW = 340;
    const panelH = 44 + shown.length * 28;
    const x = FIELD.width - panelW - 16;
    const y = 84;
    context.fillStyle = 'rgba(16, 24, 33, 0.78)';
    rr(context, x, y, panelW, panelH, 10);
    context.fill();
    text('HASIL HARI INI', x + 16, y + 28, 17, PALETTE.muted, 'left', '700 ');
    shown.forEach((entry, index) => {
      const value = `+${entry.value}`;
      const withTime = `${entry.name} ${entry.kg} kg (${entry.time})`;
      // Long species names drop the time rather than colliding with the value.
      const line = measure(withTime, 18) > panelW - 32 - measure(value, 18, '700 ') - 12
        ? `${entry.name} ${entry.kg} kg`
        : withTime;
      text(line, x + 16, y + 56 + index * 28, 18, PALETTE.text, 'left');
      text(value, x + panelW - 16, y + 56 + index * 28, 18, PALETTE.coin, 'right', '700 ');
    });
  }

  function drawCatchBanner(state) {
    if (state.phase !== PHASE_CAUGHT || !state.lastCatch) return;
    const entry = state.lastCatch;
    const w = 560;
    const h = 220;
    const x = (FIELD.width - w) / 2;
    const y = 150;
    context.fillStyle = 'rgba(16, 24, 33, 0.92)';
    rr(context, x, y, w, h, 16);
    context.fill();
    context.strokeStyle = PALETTE.coin;
    context.lineWidth = 3;
    rr(context, x, y, w, h, 16);
    context.stroke();
    text('TANGKAPAN!', FIELD.width / 2, y + 52, 40, PALETTE.coin, 'center', '800 ');
    text(`${entry.name} · ${entry.kg} kg`, FIELD.width / 2, y + 96, 28, PALETTE.text, 'center', '700 ');
    text(`+${entry.value} koin`, FIELD.width / 2, y + 140, 30, PALETTE.coin, 'center', '700 ');
    text(`Total hari ini: ${state.log.filter((e) => e.day === state.day).reduce((s, e) => s + e.value, 0)} koin`, FIELD.width / 2, y + 180, 20, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt, promptColor = PALETTE.coin) {
    const width = 640;
    const height = 150 + lines.length * 32 + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(16, 24, 33, 0.94)';
    rr(context, x, y, width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    rr(context, x, y, width, height, 16);
    context.stroke();
    text(title, FIELD.width / 2, y + 66, 46, PALETTE.text, 'center', '800 ');
    lines.forEach((line, index) => {
      text(line.text, FIELD.width / 2, y + 116 + index * 32, line.size || 21, line.color || PALETTE.muted, 'center', line.weight || '');
    });
    text(prompt, FIELD.width / 2, y + height - 26, 23, promptColor, 'center', '700 ');
    return { x, y, width, height };
  }

  function drawTitle(state, options) {
    context.fillStyle = 'rgba(20, 16, 32, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('TELUK SENJA', FIELD.width / 2, 150, 96, '#ffedb0', 'center', '800 ');
    text('Game Memancing — Dermaga · Bakau · Laut Dalam', FIELD.width / 2, 196, 30, '#f4efe4', 'center');
    const width = 640;
    const height = 300;
    const x = (FIELD.width - width) / 2;
    const y = 240;
    context.fillStyle = 'rgba(16, 24, 33, 0.94)';
    rr(context, x, y, width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    rr(context, x, y, width, height, 16);
    context.stroke();
    const lines = [
      'Lempar dari dermaga, tunggu gigitan, gulung tanpa putus tali.',
      'Jual hasil tangkapan, beli joran dan umpan yang lebih baik.',
      `Rekor koin: ${options.best}`,
      'Klik air untuk melempar · Tahan Spasi / klik untuk menggulung',
      '1/2/3 pilih spot · R ganti joran · B ganti umpan · M suara · P jeda',
    ];
    lines.forEach((line, index) => {
      text(line, FIELD.width / 2, y + 46 + index * 32, index === 2 ? 22 : 20, index === 2 ? PALETTE.coin : PALETTE.muted, 'center', index === 2 ? '700 ' : '');
    });
    text('Klik / Spasi untuk mulai', FIELD.width / 2, y + height - 26, 23, PALETTE.coin, 'center', '700 ');
  }

  function drawSpotSelect(state) {
    context.fillStyle = 'rgba(20, 16, 32, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PILIH SPOT MANCING', FIELD.width / 2, 110, 44, '#ffedb0', 'center', '800 ');
    text(`Hari ${state.day} · ${state.coins} koin`, FIELD.width / 2, 146, 22, PALETTE.text, 'center');
    const cardW = 360;
    const gap = 28;
    const totalW = cardW * 3 + gap * 2;
    const startX = (FIELD.width - totalW) / 2;
    SPOT_ORDER.forEach((id, index) => {
      const spot = SPOTS[id];
      const x = startX + index * (cardW + gap);
      const y = 190;
      const h = 330;
      const selected = state.spotId === id;
      context.fillStyle = selected ? 'rgba(46, 80, 110, 0.96)' : 'rgba(16, 24, 33, 0.92)';
      rr(context, x, y, cardW, h, 14);
      context.fill();
      context.strokeStyle = selected ? PALETTE.coin : PALETTE.panelEdge;
      context.lineWidth = selected ? 3 : 2;
      rr(context, x, y, cardW, h, 14);
      context.stroke();
      text(`${index + 1}`, x + 24, y + 48, 26, PALETTE.coin, 'left', '800 ');
      text(spot.name, x + 58, y + 48, 30, PALETTE.text, 'left', '800 ');
      const descLines = wrapLines(spot.desc, cardW - 48, 19);
      descLines.forEach((line, li) => text(line, x + 24, y + 96 + li * 26, 19, PALETTE.muted, 'left'));
      text(`Kedalaman ${spot.depthM} m`, x + 24, y + 200, 20, PALETTE.text, 'left');
      text(`Arus ${spot.current < 0.3 ? 'tenang' : spot.current < 0.5 ? 'sedang' : 'kuat'}`, x + 24, y + 232, 20, PALETTE.text, 'left');
      const species = Object.keys(spot.mix).slice(0, 4).map((sid) => {
        const found = { kembung: 'Kembung', baronang: 'Baronang', lele: 'Lele', gurame: 'Gurame', bandeng: 'Bandeng', kakap: 'Kakap', tenggiri: 'Tenggiri', pari: 'Pari', tuna: 'Tuna', buntal: 'Buntal' }[sid];
        return found;
      }).join(', ');
      const fishLines = wrapLines(`Ikan: ${species}`, cardW - 48, 18);
      fishLines.forEach((line, li) => text(line, x + 24, y + 272 + li * 24, 18, PALETTE.muted, 'left'));
      if (selected) text('dipilih', x + cardW - 24, y + 48, 18, PALETTE.coin, 'right', '700 ');
    });
    text('Tekan 1 / 2 / 3 atau Enter untuk mulai', FIELD.width / 2, 570, 22, PALETTE.coin, 'center', '700 ');
  }

  function drawSummary(state) {
    const today = state.log.filter((entry) => entry.day === state.day);
    const total = today.reduce((sum, entry) => sum + entry.value, 0);
    const lines = [
      { text: `Hari ${state.day} selesai — ${today.length} ikan, ${total} koin`, size: 24, color: PALETTE.text, weight: '700 ' },
      { text: `Total koin: ${state.coins} · Rekor: ${Math.max(state.bestCoins, state.coins)}`, size: 21, color: PALETTE.coin },
      { text: '', size: 21 },
    ];
    const shown = today.slice(-5).reverse();
    if (shown.length === 0) {
      lines.push({ text: 'Belum ada tangkapan hari ini. Besok coba lagi!', size: 21 });
    } else {
      for (const entry of shown) {
        lines.push({ text: `${entry.name} ${entry.kg} kg — +${entry.value} koin (${entry.time})`, size: 20 });
      }
    }
    drawPanel(`HARI ${state.day} SELESAI`, lines, 'Enter: ke toko');
  }

  function drawShop(state) {
    context.fillStyle = 'rgba(20, 16, 32, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('TOKO PANCING', FIELD.width / 2, 96, 44, '#ffedb0', 'center', '800 ');
    text(`${state.coins} koin — beli joran dan umpan, lalu lanjut besok`, FIELD.width / 2, 130, 22, PALETTE.text, 'center');
    const colW = 560;
    const startX = (FIELD.width - colW * 2 - 40) / 2;
    // Rods, left column. Keys match main.js: 1 buys Fiber, 2 buys Karbon
    // (Bambu is owned from the start, so it has no buy key).
    drawShopColumn(startX, 170, 'JORAN', ROD_ORDER.map((id) => ({
      key: id === 'fiber' ? '1' : id === 'karbon' ? '2' : '–',
      name: RODS[id].name,
      desc: RODS[id].desc,
      price: RODS[id].price,
      owned: state.ownedRods.includes(id),
      active: state.rodId === id,
    })));
    // Baits, right column. Keys match main.js: 3 buys Udang, B buys Buatan
    // (Cacing is owned from the start, so it has no buy key).
    drawShopColumn(startX + colW + 40, 170, 'UMPAN', BAIT_ORDER.map((id) => ({
      key: id === 'udang' ? '3' : id === 'buatan' ? 'B' : '–',
      name: BAITS[id].name,
      desc: BAITS[id].desc,
      price: BAITS[id].price,
      owned: state.ownedBaits.includes(id),
      active: state.baitId === id,
    })));
    text('Enter: hari berikutnya', FIELD.width / 2, 660, 22, PALETTE.coin, 'center', '700 ');
  }

  function drawShopColumn(x, y, title, items) {
    text(title, x, y, 24, PALETTE.muted, 'left', '700 ');
    items.forEach((item, index) => {
      const iy = y + 24 + index * 132;
      context.fillStyle = item.active ? 'rgba(46, 80, 110, 0.96)' : 'rgba(16, 24, 33, 0.9)';
      rr(context, x, iy, 560, 116, 12);
      context.fill();
      context.strokeStyle = item.active ? PALETTE.coin : PALETTE.panelEdge;
      context.lineWidth = item.active ? 3 : 2;
      rr(context, x, iy, 560, 116, 12);
      context.stroke();
      text(`[${item.key}]`, x + 18, iy + 40, 22, PALETTE.coin, 'left', '800 ');
      text(item.name, x + 74, iy + 40, 26, PALETTE.text, 'left', '700 ');
      const price = item.owned ? (item.active ? 'DIPAKAI' : 'DIMILIKI') : `${item.price} koin`;
      text(price, x + 542, iy + 40, 22, item.owned ? PALETTE.ok : PALETTE.coin, 'right', '700 ');
      const descLines = wrapLines(item.desc, 500, 18);
      descLines.forEach((line, li) => text(line, x + 74, iy + 74 + li * 24, 18, PALETTE.muted, 'left'));
    });
  }

  function drawPaused() {
    context.fillStyle = 'rgba(20, 16, 32, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPanel('JEDA', [
      { text: 'Ikan-ikannya menunggu.', size: 21 },
    ], 'Tekan P / Spasi untuk lanjut');
  }

  /** Paint one frame: the scene, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, options = {}) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#141020';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawScene(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, options);
      return;
    }
    if (screen === SCREEN_SPOT) {
      drawSpotSelect(state);
      return;
    }
    drawHud(state, options);
    if (screen === SCREEN_PLAY) {
      drawCatchLog(state);
      drawTension(state);
      drawTensionBar(state);
      drawStrikeLabel(state);
      drawFightHints(state);
      drawCatchBanner(state);
    } else if (screen === SCREEN_SUMMARY) {
      drawSummary(state);
    } else if (screen === SCREEN_SHOP) {
      drawShop(state);
    } else if (screen === SCREEN_PAUSED) {
      drawPaused();
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
