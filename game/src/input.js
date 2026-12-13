// Keyboard and pointer input. Held states (reeling, aiming) are read every frame;
// one-shot presses (cast, strike, confirm, pause, mute, spot/rod/bait changes) are
// queued as bit flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. Pointer coordinates are converted to the
// game's fixed 1280x720 logical space.

import { FIELD } from './config.js';

export const ACTION_CAST = 1;
export const ACTION_CONFIRM = 2;
export const ACTION_PAUSE = 4;
export const ACTION_MUTE = 8;
export const ACTION_SPOT_1 = 16;
export const ACTION_SPOT_2 = 32;
export const ACTION_SPOT_3 = 64;
export const ACTION_BAIT = 128;
export const ACTION_ROD = 256;
export const ACTION_NEXT = 512;

const CAST_KEYS = new Set(['Space']);
const CONFIRM_KEYS = new Set(['Enter']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const MUTE_KEYS = new Set(['KeyM']);
const BAIT_KEYS = new Set(['KeyB']);
const ROD_KEYS = new Set(['KeyR']);
const NEXT_KEYS = new Set(['KeyN']);

export function createInput(canvas) {
  let actions = 0;
  let pointerHeld = false;
  let spaceHeld = false;
  let aimX = FIELD.width / 2;
  let aimY = FIELD.height / 2;
  // Rising edges: a press is only a strike/cast once, even while the key is held.
  let pointerEdge = false;
  let spaceEdge = false;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    aimX = ((event.clientX - rect.left) / rect.width) * FIELD.width;
    aimY = ((event.clientY - rect.top) / rect.height) * FIELD.height;
  }

  window.addEventListener('keydown', (event) => {
    if (CAST_KEYS.has(event.code)) {
      spaceHeld = true;
      if (!event.repeat) { actions |= ACTION_CAST; spaceEdge = true; }
    } else if (CONFIRM_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (BAIT_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BAIT;
    } else if (ROD_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_ROD;
    } else if (NEXT_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_NEXT;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_SPOT_1;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_SPOT_2;
    } else if (event.code === 'Digit3') {
      if (!event.repeat) actions |= ACTION_SPOT_3;
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (CAST_KEYS.has(event.code)) spaceHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    spaceHeld = false;
    pointerHeld = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    toLogical(event);
    pointerHeld = true;
    pointerEdge = true;
    actions |= ACTION_CAST;
  });
  canvas.addEventListener('pointermove', (event) => {
    toLogical(event);
  });
  window.addEventListener('pointerup', () => {
    pointerHeld = false;
  });

  return {
    /** Where the pointer is aiming, in logical coordinates. */
    aim() {
      return { x: aimX, y: aimY };
    },
    /** Whether the reel is held right now (mouse held or Space held). */
    reeling() {
      return pointerHeld || spaceHeld;
    },
    /** True once after a fresh press (mouse down or Space down), then consumed. */
    reelPressed() {
      const pressed = pointerEdge || spaceEdge;
      pointerEdge = false;
      spaceEdge = false;
      return pressed;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
