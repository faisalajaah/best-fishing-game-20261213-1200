// Teluk Senja's rules and state, with no drawing and no browser in it: the day and
// its casts, the spots, the bobber and the line, the bite and the fight, the catch
// log, the coins and the shop. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about
// screens or sound.
import {
  ANGLER, BAITS, BAIT_ORDER, DAY_CASTS, FIELD, FIGHT, PIER, ROD_TIP, RODS,
  ROD_ORDER, SHADOW_COUNT, SPOTS, SPOT_ORDER, STEP, TIMES, WATER_Y,
} from './config.js';
import { createFish, STATE_FIGHTING, STATE_NIBBLING, STATE_SWIMMING } from './fish.js';
import { range, weighted } from './random.js';

export const PHASE_IDLE = 'idle';
export const PHASE_CASTING = 'casting';
export const PHASE_WAITING = 'waiting';
export const PHASE_NIBBLING = 'nibbling';
export const PHASE_FIGHT = 'fight';
export const PHASE_CAUGHT = 'caught';
export const PHASE_SUMMARY = 'summary';

export const EVENT_CAST = 1;
export const EVENT_SPLASH = 2;
export const EVENT_BITE = 4;
export const EVENT_CAUGHT = 8;
export const EVENT_ESCAPED = 16;
export const EVENT_SNAP = 32;
export const EVENT_DAY_END = 64;
export const EVENT_HOOK = 128;

const CAST_FLIGHT = 0.55; // seconds the bobber flies from rod tip to the water
const NIBBLE_WINDOW = 1.6; // seconds to strike after the bite
const CAUGHT_SHOW = 2.8; // seconds the caught fish is shown

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function timeIndex(castsUsed) {
  return castsUsed < 4 ? 0 : castsUsed < 7 ? 1 : 2;
}

export function createWorld(random) {
  const shadows = [];
  const particles = [];
  const state = {
    day: 1,
    castsUsed: 0,
    coins: 0,
    bestCoins: 0,
    rodId: 'bambu',
    baitId: 'cacing',
    spotId: 'dermaga',
    ownedRods: ['bambu'],
    ownedBaits: ['cacing'],
    phase: PHASE_IDLE,
    shadows,
    particles,
    bobber: { x: ROD_TIP.x, y: ROD_TIP.y, state: 'rod', dip: 0 },
    current: null,
    tension: 0,
    distance: 0,
    log: [],
    lastCatch: null,
    message: '',
    elapsed: 0,
    castT: 0,
    castFrom: { x: ROD_TIP.x, y: ROD_TIP.y },
    castTo: { x: 0, y: 0 },
    waitTimer: 0,
    nibbleTimer: 0,
    caughtTimer: 0,
  };

  function timeOfDay() {
    return TIMES[timeIndex(state.castsUsed)];
  }

  function spot() {
    return SPOTS[state.spotId];
  }

  function rod() {
    return RODS[state.rodId];
  }

  function bait() {
    return BAITS[state.baitId];
  }

  function spawnShadows() {
    shadows.length = 0;
    const mix = spot().mix;
    for (let index = 0; index < SHADOW_COUNT; index += 1) {
      const speciesId = weighted(random, mix);
      const y = range(random, WATER_Y + 50, FIELD.height - 30);
      shadows.push(createFish(random, speciesId, {
        kind: 'shadow',
        x: range(random, 60, FIELD.width - 60),
        y,
        depth: (y - WATER_Y) / (FIELD.height - WATER_Y),
      }));
    }
  }

  function splash(x, y, count) {
    for (let index = 0; index < count; index += 1) {
      particles.push({
        x, y,
        vx: range(random, -70, 70),
        vy: range(random, -160, -40),
        life: range(random, 0.3, 0.7),
        maxLife: 0.7,
        size: range(random, 2, 5),
      });
    }
  }

  function reset() {
    state.day = 1;
    state.castsUsed = 0;
    state.coins = 0;
    state.rodId = 'bambu';
    state.baitId = 'cacing';
    state.spotId = 'dermaga';
    state.ownedRods = ['bambu'];
    state.ownedBaits = ['cacing'];
    state.phase = PHASE_IDLE;
    state.current = null;
    state.tension = 0;
    state.distance = 0;
    state.log = [];
    state.lastCatch = null;
    state.message = '';
    state.elapsed = 0;
    state.bobber = { x: ROD_TIP.x, y: ROD_TIP.y, state: 'rod', dip: 0 };
    particles.length = 0;
    spawnShadows();
  }

  function selectSpot(id) {
    if (!SPOTS[id] || state.phase !== PHASE_IDLE) return false;
    state.spotId = id;
    spawnShadows();
    return true;
  }

  function selectRod(id) {
    if (!RODS[id] || !state.ownedRods.includes(id)) return false;
    state.rodId = id;
    return true;
  }

  function selectBait(id) {
    if (!BAITS[id] || !state.ownedBaits.includes(id)) return false;
    state.baitId = id;
    return true;
  }

  function buyRod(id) {
    const item = RODS[id];
    if (!item || state.ownedRods.includes(id) || state.coins < item.price) return false;
    state.coins -= item.price;
    state.ownedRods.push(id);
    state.rodId = id;
    return true;
  }

  function buyBait(id) {
    const item = BAITS[id];
    if (!item || state.ownedBaits.includes(id) || state.coins < item.price) return false;
    state.coins -= item.price;
    state.ownedBaits.push(id);
    state.baitId = id;
    return true;
  }

  function nextDay() {
    state.day += 1;
    state.castsUsed = 0;
    state.phase = PHASE_IDLE;
    state.message = '';
    state.lastCatch = null;
    spawnShadows();
  }

  /** Clamp an aim point to water the current rod can reach from this spot. */
  function clampCastTarget(x, y) {
    const maxReach = Math.min(spot().castMax, rod().cast);
    const dx = x - ROD_TIP.x;
    const dy = Math.max(0, y - ROD_TIP.y);
    const dist = Math.hypot(dx, dy) || 1;
    const clamped = clamp(dist, spot().castMin, maxReach);
    return {
      x: ROD_TIP.x + (dx / dist) * clamped,
      y: Math.max(WATER_Y + 24, ROD_TIP.y + (dy / dist) * clamped),
    };
  }

  function startCast(x, y) {
    if (state.phase !== PHASE_IDLE || state.castsUsed >= DAY_CASTS) return false;
    const target = clampCastTarget(x, y);
    state.castFrom = { x: ROD_TIP.x, y: ROD_TIP.y };
    state.castTo = target;
    state.castT = 0;
    state.phase = PHASE_CASTING;
    state.castsUsed += 1;
    state.bobber.state = 'flying';
    state.message = '';
    return true;
  }

  function rollWait() {
    // Base wait 2.5–6 s, shortened by the time of day's bite rate.
    return range(random, 2.5, 6) / timeOfDay().bite;
  }

  function pickBitingSpecies() {
    // The bait's favourites bite three times as often; the rest still can.
    const mix = { ...spot().mix };
    for (const id of bait().attract) if (mix[id] !== undefined) mix[id] *= 3;
    return weighted(random, mix);
  }

  function forceBite() {
    const speciesId = pickBitingSpecies();
    const fish = createFish(random, speciesId, { kind: 'hooked', x: state.bobber.x, y: state.bobber.y });
    fish.state = STATE_NIBBLING;
    state.current = fish;
    state.phase = PHASE_NIBBLING;
    state.nibbleTimer = NIBBLE_WINDOW;
    state.bobber.state = 'nibbling';
    return fish;
  }

  function forceHook() {
    const fish = state.current;
    if (!fish || state.phase !== PHASE_NIBBLING) return false;
    fish.state = STATE_FIGHTING;
    fish.distance = Math.hypot(state.bobber.x - ROD_TIP.x, state.bobber.y - ROD_TIP.y) / FIGHT.pxPerMetre;
    fish.tension = 0;
    state.distance = fish.distance;
    state.phase = PHASE_FIGHT;
    state.bobber.state = 'hooked';
    return true;
  }

  function landCatch() {
    const fish = state.current;
    fish.state = 'caught';
    const entry = fish.toLog(state.day, timeOfDay().label);
    state.log.push(entry);
    state.coins += fish.value;
    if (state.coins > state.bestCoins) state.bestCoins = state.coins;
    state.lastCatch = entry;
    state.current = null;
    state.tension = 0;
    state.distance = 0;
    state.phase = PHASE_CAUGHT;
    state.caughtTimer = CAUGHT_SHOW;
    state.bobber.state = 'rod';
    state.bobber.x = ROD_TIP.x;
    state.bobber.y = ROD_TIP.y;
    splash(ANGLER.x + 60, WATER_Y + 120, 14);
    state.message = `${entry.name} ${entry.kg} kg — +${entry.value} koin!`;
  }

  /**
   * One fixed step. `input` is { reelHeld, reelPressed, castPressed, aimX, aimY }.
   * reelPressed is a rising edge (strike the bite, reel the line in); reelHeld is
   * the held state (reel during the fight).
   */
  function step(dt, input) {
    let events = 0;
    state.elapsed += dt;

    for (const shadow of shadows) {
      shadow.swim(dt, { minX: PIER.x + PIER.width + 20, maxX: FIELD.width - 20 });
    }
    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const p = particles[index];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      if (p.life <= 0) particles.splice(index, 1);
    }

    if (state.phase === PHASE_IDLE) {
      if (input.castPressed) {
        if (startCast(input.aimX, input.aimY)) events |= EVENT_CAST;
      }
      return events;
    }

    if (state.phase === PHASE_CASTING) {
      state.castT += dt / CAST_FLIGHT;
      const t = Math.min(1, state.castT);
      state.bobber.x = state.castFrom.x + (state.castTo.x - state.castFrom.x) * t;
      state.bobber.y = state.castFrom.y + (state.castTo.y - state.castFrom.y) * t
        - Math.sin(t * Math.PI) * 90;
      if (t >= 1) {
        state.bobber.y = state.castTo.y;
        state.bobber.state = 'waiting';
        state.phase = PHASE_WAITING;
        state.waitTimer = rollWait();
        splash(state.bobber.x, state.bobber.y, 10);
        events |= EVENT_SPLASH;
      }
      return events;
    }

    if (state.phase === PHASE_WAITING) {
      state.bobber.dip = Math.sin(state.elapsed * 2.2) * 1.5;
      state.waitTimer -= dt;
      if (input.reelPressed) {
        // Reel the line back in: the cast is spent.
        state.phase = PHASE_IDLE;
        state.bobber.state = 'rod';
        state.bobber.x = ROD_TIP.x;
        state.bobber.y = ROD_TIP.y;
        return events;
      }
      if (state.waitTimer <= 0) {
        forceBite();
        splash(state.bobber.x, state.bobber.y, 6);
        events |= EVENT_BITE;
      }
      return events;
    }

    if (state.phase === PHASE_NIBBLING) {
      state.nibbleTimer -= dt;
      state.bobber.dip = -4 + Math.sin(state.elapsed * 18) * 2;
      if (input.reelPressed) {
        forceHook();
        events |= EVENT_HOOK;
        return events;
      }
      if (state.nibbleTimer <= 0) {
        state.current.state = 'escaped';
        state.current = null;
        state.phase = PHASE_WAITING;
        state.waitTimer = rollWait();
        state.bobber.state = 'waiting';
        state.bobber.dip = 0;
        events |= EVENT_ESCAPED;
      }
      return events;
    }

    if (state.phase === PHASE_FIGHT) {
      const fish = state.current;
      const result = fish.fight(dt, input.reelHeld, rod().strength);
      state.tension = fish.tension;
      state.distance = fish.distance;
      if (fish.jumped) splash(state.bobber.x, state.bobber.y, 8);
      if (result === 'snap') {
        state.current = null;
        state.tension = 0;
        state.distance = 0;
        state.phase = PHASE_IDLE;
        state.bobber.state = 'rod';
        state.bobber.x = ROD_TIP.x;
        state.bobber.y = ROD_TIP.y;
        state.message = 'Tali putus! Ikan kabur...';
        events |= EVENT_SNAP;
      } else if (result === 'caught') {
        landCatch();
        events |= EVENT_CAUGHT;
      }
      return events;
    }

    if (state.phase === PHASE_CAUGHT) {
      state.caughtTimer -= dt;
      if (state.caughtTimer <= 0) {
        if (state.castsUsed >= DAY_CASTS) {
          state.phase = PHASE_SUMMARY;
          events |= EVENT_DAY_END;
        } else {
          state.phase = PHASE_IDLE;
          state.message = '';
        }
      }
      return events;
    }

    return events;
  }

  /**
   * Stage a deterministic scene for ?shot=... : start (title backdrop), cast (the
   * bobber waiting), hooked (mid-fight), catch (a fish just landed). Plays the real
   * rules forward from a fresh world, so the frame is what a short game looks like.
   */
  function stageShot(name) {
    reset();
    if (name === 'start') {
      for (let index = 0; index < 5 / STEP; index += 1) {
        step(STEP, { reelHeld: false, reelPressed: false, castPressed: false, aimX: 700, aimY: 430 });
      }
      return 'title';
    }
    // Every other scene starts with a real cast at the pier spot.
    startCast(700, 430);
    for (let index = 0; index < 2 / STEP; index += 1) {
      step(STEP, { reelHeld: false, reelPressed: false, castPressed: false, aimX: 700, aimY: 430 });
    }
    if (name === 'cast') return 'play';
    forceBite();
    forceHook();
    if (name === 'hooked') {
      // A strong, far fish so the frame stays mid-fight: reel in bursts for 1.5 s.
      state.current.distance = 14;
      state.current.stamina = state.current.maxStamina;
      for (let index = 0; index < 1.5 / STEP; index += 1) {
        const reeling = Math.floor(index / 20) % 2 === 0;
        step(STEP, { reelHeld: reeling, reelPressed: false, castPressed: false, aimX: 700, aimY: 430 });
        if (state.phase !== PHASE_FIGHT) break;
      }
      if (state.phase !== PHASE_FIGHT) {
        // The burst reeling ended the fight (snapped or landed): re-hook a fresh
        // fish out in the water so the still frame is a fight, not an empty line.
        state.bobber.x = 700;
        state.bobber.y = 430;
        forceBite();
        forceHook();
        state.current.distance = 14;
        state.current.stamina = state.current.maxStamina;
        state.bobber.state = 'hooked';
      }
      // Pin a readable mid-fight tension so the meter shows ~65% in the still.
      state.current.tension = 65;
      state.tension = 65;
      return 'play';
    }
    // catch: tire the fish out, reel it in for real, then hold the caught frame.
    state.current.stamina = 1;
    state.current.distance = 6;
    for (let index = 0; index < 10 / STEP; index += 1) {
      step(STEP, { reelHeld: true, reelPressed: false, castPressed: false, aimX: 700, aimY: 430 });
      if (state.phase === PHASE_CAUGHT) break;
    }
    for (let index = 0; index < 1 / STEP; index += 1) {
      step(STEP, { reelHeld: false, reelPressed: false, castPressed: false, aimX: 700, aimY: 430 });
    }
    // Freeze the banner: the caught frame must not time out in shot mode.
    state.caughtTimer = 9999;
    return 'play';
  }

  reset();
  return {
    state, reset, step, selectSpot, selectRod, selectBait, buyRod, buyBait,
    nextDay, startCast, timeOfDay, spot, rod, bait, stageShot,
    rodList: ROD_ORDER, baitList: BAIT_ORDER, spotList: SPOT_ORDER,
  };
}
