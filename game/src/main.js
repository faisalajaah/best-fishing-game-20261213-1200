// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between six screens: title, spot select, play, day
// summary, shop, and paused. This file is orchestration only; the drawing lives in
// render.js and the rules in world.js.
//
// ?seed=N fixes the fish and the waits. ?shot=start|cast|hooked|catch (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import {
  BEST_KEY, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SHOP, SCREEN_SPOT,
  SCREEN_SUMMARY, SCREEN_TITLE, STEP,
} from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BITE, EVENT_CAST, EVENT_CAUGHT, EVENT_DAY_END, EVENT_ESCAPED, EVENT_HOOK, EVENT_SNAP, EVENT_SPLASH, PHASE_SUMMARY } from './world.js';
import {
  ACTION_BAIT, ACTION_CAST, ACTION_CONFIRM, ACTION_MUTE, ACTION_NEXT,
  ACTION_PAUSE, ACTION_ROD, ACTION_SPOT_1, ACTION_SPOT_2, ACTION_SPOT_3,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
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
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Debug handle: window.__game.world.state, .dayTotal(), .screen(). */
window.__game = {
  world,
  state: world.state,
  version: 'teluk-senja-1',
  screen() {
    return currentScreen;
  },
  dayTotal() {
    return world.state.log.reduce((sum, entry) => sum + entry.value, 0);
  },
};

let currentScreen = SCREEN_TITLE;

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
    // Storage can be off (private windows): the best total then lasts this visit only.
  }
}

function runShot(name) {
  // stageShot returns { screen, best }; draw the staged screen, not the
  // browser's window.screen — passing bare `screen` here used to paint only
  // the bare scene + HUD, with no title, tension meter, hints, banner, or log.
  const staged = stageShot(name, world);
  currentScreen = staged.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, currentScreen, { best: readBest(), muted: audio.isMuted() });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let reelTickTimer = 0;
  let strainTimer = 0;
  // A cast press read by handleActions, spent by the next world step: takeActions()
  // is already consumed by then, so the press is stashed here instead.
  let castQueued = false;

  function setScreen(next) {
    screen = next;
    currentScreen = next;
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes and each catch.
  function announce(message) {
    status.textContent = message;
  }

  function cycleOwned(kind) {
    const owned = kind === 'rod' ? world.state.ownedRods : world.state.ownedBaits;
    const currentId = kind === 'rod' ? world.state.rodId : world.state.baitId;
    if (owned.length < 2) return;
    const next = owned[(owned.indexOf(currentId) + 1) % owned.length];
    if (next !== currentId) {
      if (kind === 'rod') world.selectRod(next);
      else world.selectBait(next);
      audio.click();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Suara mati.' : 'Suara hidup.');
      return;
    }
    if (screen === SCREEN_TITLE) {
      if (actions & (ACTION_CONFIRM | ACTION_CAST)) {
        audio.unlock();
        audio.click();
        setScreen(SCREEN_SPOT);
        announce('Pilih spot: 1 Dermaga, 2 Bakau, 3 Laut Dalam.');
      }
      return;
    }
    if (screen === SCREEN_SPOT) {
      if (actions & ACTION_SPOT_1 && world.selectSpot('dermaga')) startFishing();
      else if (actions & ACTION_SPOT_2 && world.selectSpot('bakau')) startFishing();
      else if (actions & ACTION_SPOT_3 && world.selectSpot('laut')) startFishing();
      else if (actions & (ACTION_CONFIRM | ACTION_CAST)) startFishing();
      return;
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        setScreen(SCREEN_PAUSED);
        announce('Jeda.');
      } else if (actions & ACTION_BAIT) {
        cycleOwned('bait');
      } else if (actions & ACTION_ROD) {
        cycleOwned('rod');
      }
      if (actions & ACTION_CAST) castQueued = true;
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM | ACTION_CAST)) {
        setScreen(SCREEN_PLAY);
        announce('Lanjut mancing.');
      }
      return;
    }
    if (screen === SCREEN_SUMMARY) {
      if (actions & (ACTION_CONFIRM | ACTION_NEXT | ACTION_CAST)) {
        audio.click();
        setScreen(SCREEN_SHOP);
        announce('Toko: 1 Joran Fiber, 2 Joran Karbon, 3 Udang, B Umpan Buatan. Enter: hari berikutnya.');
      }
      return;
    }
    if (screen === SCREEN_SHOP) {
      if (actions & ACTION_SPOT_1) buy('rod', 'fiber');
      else if (actions & ACTION_SPOT_2) buy('rod', 'karbon');
      else if (actions & ACTION_SPOT_3) buy('bait', 'udang');
      else if (actions & ACTION_BAIT) buy('bait', 'buatan');
      else if (actions & (ACTION_CONFIRM | ACTION_NEXT | ACTION_CAST)) {
        world.nextDay();
        audio.click();
        setScreen(SCREEN_SPOT);
        announce(`Hari ${world.state.day}. Pilih spot.`);
      }
    }
  }

  function buy(kind, id) {
    const ok = kind === 'rod' ? world.buyRod(id) : world.buyBait(id);
    if (ok) {
      audio.coin();
      announce('Terbeli.');
    } else {
      audio.click();
      announce('Koin tidak cukup atau sudah punya.');
    }
  }

  function startFishing() {
    audio.unlock();
    audio.click();
    setScreen(SCREEN_PLAY);
    announce(`Hari ${world.state.day}, ${world.spot().name}. Klik air untuk melempar.`);
  }

  function handleEvents(events) {
    if (events & EVENT_CAST) audio.cast();
    if (events & EVENT_SPLASH) audio.splash();
    if (events & EVENT_BITE) {
      audio.bite();
      announce('Ada yang gigit! Tekan Spasi!');
    }
    if (events & EVENT_HOOK) audio.splash();
    if (events & EVENT_CAUGHT) {
      audio.catchJingle();
      audio.coin();
      const entry = world.state.lastCatch;
      announce(`${entry.name} ${entry.kg} kg, +${entry.value} koin.`);
      if (world.state.coins > best) {
        best = world.state.coins;
        saveBest(best);
      }
    }
    if (events & EVENT_SNAP) {
      audio.strain();
      announce('Tali putus! Ikan kabur.');
    }
    if (events & EVENT_ESCAPED) announce('Ikan pergi... tunggu gigitan berikutnya.');
    if (events & EVENT_DAY_END) {
      const total = world.state.log
        .filter((entry) => entry.day === world.state.day)
        .reduce((sum, entry) => sum + entry.value, 0);
      setScreen(SCREEN_SUMMARY);
      announce(`Hari ${world.state.day} selesai. Hasil hari ini ${total} koin.`);
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const aim = input.aim();
    const events = world.step(STEP, {
      reelHeld: input.reeling(),
      reelPressed: input.reelPressed(),
      castPressed: castQueued,
      aimX: aim.x,
      aimY: aim.y,
    });
    castQueued = false;
    handleEvents(events);
    // Reel clicks while fighting, and a strain warning as tension climbs.
    if (world.state.phase === 'fight') {
      reelTickTimer -= STEP;
      if (input.reeling() && reelTickTimer <= 0) {
        audio.reelTick();
        reelTickTimer = 0.12;
      }
      strainTimer -= STEP;
      if (world.state.tension > 75 && strainTimer <= 0) {
        audio.strain();
        strainTimer = 0.5;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { best, muted: audio.isMuted() });
  }

  // Leaving the tab pauses a running game rather than letting a fish bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      setScreen(SCREEN_PAUSED);
      announce('Jeda.');
    }
  });

  announce('Teluk Senja. Tekan Spasi atau klik untuk mulai.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
