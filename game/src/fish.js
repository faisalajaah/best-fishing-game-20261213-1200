// The fish of Teluk Senja: the species table and the Fish state machine. A fish is
// either a shadow swimming under the water, a nibbler at the bobber, or a hooked
// fighter with a tension model: reel too hard while it runs and the line snaps;
// let it tire itself out and it comes in.
//
// Fight patterns:
//   steady — pulls evenly, honest fight.  bursts — short hard runs, then rests.
//   zigzag — darts side to side, tension spikes.  deep — dives and holds, slow to tire.
import { FIGHT } from './config.js';
import { int, range } from './random.js';

export const STATE_SWIMMING = 'swimming';
export const STATE_NIBBLING = 'nibbling';
export const STATE_FIGHTING = 'fighting';
export const STATE_CAUGHT = 'caught';
export const STATE_ESCAPED = 'escaped';

/**
 * Species table. valuePerKg is coins per kilogram landed; pull is 0..1 (how hard it
 * fights); stamina is seconds of hard fighting before it tires. Colour and body
 * numbers are what the renderer draws: body is length/height, back/belly/fin are
 * the colours, tail is the tail-fin shape.
 */
export const SPECIES = [
  { id: 'kembung', name: 'Kembung', minCm: 15, maxCm: 30, minKg: 0.1, maxKg: 0.4, valuePerKg: 20, pull: 0.25, stamina: 4, pattern: 'steady', body: 2.6, back: '#4f8fa8', belly: '#cfe8ef', fin: '#2f6b84', tail: 'fork' },
  { id: 'baronang', name: 'Baronang', minCm: 15, maxCm: 35, minKg: 0.1, maxKg: 0.8, valuePerKg: 25, pull: 0.35, stamina: 6, pattern: 'zigzag', body: 1.9, back: '#8a8f4d', belly: '#e8e4b0', fin: '#5c6136', tail: 'fork' },
  { id: 'bandeng', name: 'Bandeng', minCm: 30, maxCm: 60, minKg: 0.5, maxKg: 2.5, valuePerKg: 12, pull: 0.4, stamina: 7, pattern: 'steady', body: 3.1, back: '#7d97a8', belly: '#eef3f5', fin: '#5a7488', tail: 'fork' },
  { id: 'lele', name: 'Lele', minCm: 25, maxCm: 60, minKg: 0.3, maxKg: 3, valuePerKg: 10, pull: 0.45, stamina: 8, pattern: 'deep', body: 3.4, back: '#4a4a52', belly: '#c9c9cf', fin: '#33333a', tail: 'round' },
  { id: 'gurame', name: 'Gurame', minCm: 20, maxCm: 45, minKg: 0.3, maxKg: 2, valuePerKg: 15, pull: 0.4, stamina: 7, pattern: 'zigzag', body: 1.7, back: '#b08d4f', belly: '#f0d9a0', fin: '#8a6a35', tail: 'round' },
  { id: 'kakap', name: 'Kakap Merah', minCm: 30, maxCm: 70, minKg: 0.5, maxKg: 4, valuePerKg: 22, pull: 0.6, stamina: 12, pattern: 'bursts', body: 2.2, back: '#c94f43', belly: '#f5d3c8', fin: '#8f2f28', tail: 'fork' },
  { id: 'tenggiri', name: 'Tenggiri', minCm: 40, maxCm: 90, minKg: 1, maxKg: 6, valuePerKg: 18, pull: 0.7, stamina: 14, pattern: 'bursts', body: 3.6, back: '#5f7d95', belly: '#dfe9ef', fin: '#3d5a70', tail: 'fork' },
  { id: 'pari', name: 'Pari', minCm: 50, maxCm: 120, minKg: 2, maxKg: 15, valuePerKg: 14, pull: 0.85, stamina: 22, pattern: 'deep', body: 1.4, back: '#6b5a7a', belly: '#d8cfdf', fin: '#4a3d58', tail: 'whip' },
  { id: 'buntal', name: 'Ikan Buntal', minCm: 10, maxCm: 25, minKg: 0.1, maxKg: 0.5, valuePerKg: 8, pull: 0.3, stamina: 5, pattern: 'steady', body: 1.2, back: '#d8b45a', belly: '#f5e9c0', fin: '#a8873a', tail: 'round' },
  { id: 'tuna', name: 'Tuna Sirip Kuning', minCm: 60, maxCm: 150, minKg: 5, maxKg: 30, valuePerKg: 16, pull: 0.95, stamina: 30, pattern: 'bursts', body: 3.0, back: '#2f4d6b', belly: '#e8eef2', fin: '#e8c832', tail: 'crescent' },
];

export const SPECIES_BY_ID = {};
for (const species of SPECIES) SPECIES_BY_ID[species.id] = species;

/** Roll one fish of `speciesId`: size, weight and value, from the seeded random. */
export function rollFish(random, speciesId) {
  const species = SPECIES_BY_ID[speciesId];
  const cm = int(random, species.minCm, species.maxCm);
  const kg = Math.round(range(random, species.minKg, species.maxKg) * 10) / 10;
  const value = Math.max(1, Math.round(kg * species.valuePerKg));
  return { species, cm, kg, value };
}

/**
 * A fish. `kind` is 'shadow' (ambient, drawn under the water) or 'hooked' (the one
 * on the line). A hooked fish carries the fight: distance in metres from the
 * angler, tension 0..100, stamina that drains while it fights, and a run clock
 * that drives its pattern.
 */
export function createFish(random, speciesId, options = {}) {
  const rolled = rollFish(random, speciesId);
  const fish = {
    ...rolled,
    kind: options.kind ?? 'shadow',
    state: STATE_SWIMMING,
    x: options.x ?? 0,
    y: options.y ?? 0,
    depth: options.depth ?? 0.5,
    dir: random() < 0.5 ? -1 : 1,
    speed: range(random, 18, 46),
    wobble: random() * Math.PI * 2,
    stamina: rolled.species.stamina,
    maxStamina: rolled.species.stamina,
    tension: 0,
    distance: options.distance ?? 0,
    runTimer: 0,
    running: false,
    pullPhase: random() * Math.PI * 2,
    jumpTimer: range(random, 2, 6),
    jumped: false,
  };

  /** Ambient swimming: drift, wobble, wrap at the water's edges. */
  function swim(dt, bounds) {
    fish.x += fish.dir * fish.speed * dt;
    fish.wobble += dt * 2;
    fish.y += Math.sin(fish.wobble) * 6 * dt;
    if (fish.x < bounds.minX - 60) { fish.x = bounds.minX - 60; fish.dir = 1; }
    if (fish.x > bounds.maxX + 60) { fish.x = bounds.maxX + 60; fish.dir = -1; }
  }

  /**
   * One fight step. `reeling` is whether the player is holding the reel right now;
   * `lineStrength` is the rod's safe load in kg. Returns 'snap', 'caught', or null.
   * Tension climbs while reeling or while the fish runs, and eases when the line
   * goes slack; a fish heavier than the line strains it faster. Stamina drains
   * while the fish fights and, once spent, its pull collapses.
   */
  function fight(dt, reeling, lineStrength) {
    fish.pullPhase += dt * 3;
    fish.runTimer -= dt;
    if (fish.runTimer <= 0) {
      fish.running = !fish.running;
      fish.runTimer = fish.running
        ? (fish.species.pattern === 'bursts' ? range(random, 0.5, 1.1) : range(random, 0.8, 1.8))
        : (fish.species.pattern === 'bursts' ? range(random, 0.6, 1.4) : range(random, 0.4, 0.9));
    }
    const tired = fish.stamina <= 0 ? 0.15 : 1;
    const pull = fish.species.pull * tired * (fish.running ? 1.5 : 0.6);
    const overload = Math.max(1, fish.kg / lineStrength);
    if (reeling) fish.tension += FIGHT.tensionReel * overload * dt;
    if (fish.running) fish.tension += FIGHT.tensionRun * pull * overload * dt;
    if (!reeling && !fish.running) fish.tension -= FIGHT.tensionRelief * dt;
    fish.tension = Math.max(0, Math.min(FIGHT.snapAt, fish.tension));

    if (fish.tension >= FIGHT.snapAt) return 'snap';

    // Reeling closes the distance; a running fish holds or gains ground.
    const gain = FIGHT.reelSpeed * (1 - pull * 0.45) * dt;
    if (reeling) fish.distance = Math.max(0, fish.distance - gain);
    else if (fish.running) fish.distance += pull * 3.5 * dt;

    if (fish.stamina > 0) fish.stamina = Math.max(0, fish.stamina - dt * (fish.running ? 1 : 0.45));
    fish.jumpTimer -= dt;
    fish.jumped = false;
    if (fish.jumpTimer <= 0 && fish.running && fish.stamina > 0) {
      fish.jumped = true;
      fish.jumpTimer = range(random, 3, 7);
    }
    if (fish.distance <= FIGHT.catchDistance) return 'caught';
    return null;
  }

  /** The log line for a landed fish. */
  function toLog(day, timeLabel) {
    return { day, time: timeLabel, species: fish.species.id, name: fish.species.name, cm: fish.cm, kg: fish.kg, value: fish.value };
  }

  fish.swim = swim;
  fish.fight = fight;
  fish.toLog = toLog;
  return fish;
}
