// Sound, synthesized with WebAudio only — no audio files, no network. The context
// is created lazily on the first user gesture (browsers block audio before that),
// and every sound is a short oscillator/noise envelope. Mute persists in
// localStorage and is toggled with M.

import { MUTE_KEY } from './config.js';

function readMuted() {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function createAudio() {
  let context = null;
  let master = null;
  let muted = readMuted();

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone({ freq, freqEnd, type = 'sine', duration, volume = 0.2, delay = 0 }) {
    if (muted || !ensure()) return;
    if (context.state === 'suspended') void context.resume();
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function noise({ duration, volume = 0.2, delay = 0, lowpass = 1200 }) {
    if (muted || !ensure()) return;
    if (context.state === 'suspended') void context.resume();
    const start = context.currentTime + delay;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  return {
    /** True when sound is off. */
    isMuted() {
      return muted;
    },
    /** Flip the mute; returns the new state. */
    toggleMute() {
      muted = !muted;
      try {
        window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // Storage can be off: the mute then lasts this visit only.
      }
      if (master !== null) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Call from a user gesture so the context is allowed to start. */
    unlock() {
      ensure();
    },
    cast() {
      noise({ duration: 0.25, volume: 0.12, lowpass: 2500 });
      tone({ freq: 500, freqEnd: 900, type: 'sine', duration: 0.18, volume: 0.08 });
    },
    splash() {
      noise({ duration: 0.35, volume: 0.25, lowpass: 900 });
    },
    bite() {
      tone({ freq: 880, freqEnd: 660, type: 'triangle', duration: 0.12, volume: 0.22 });
      tone({ freq: 880, freqEnd: 660, type: 'triangle', duration: 0.12, volume: 0.22, delay: 0.14 });
    },
    reelTick() {
      tone({ freq: 1400, type: 'square', duration: 0.03, volume: 0.05 });
    },
    strain() {
      tone({ freq: 220, freqEnd: 180, type: 'sawtooth', duration: 0.3, volume: 0.1 });
    },
    catchJingle() {
      tone({ freq: 523, type: 'triangle', duration: 0.12, volume: 0.2 });
      tone({ freq: 659, type: 'triangle', duration: 0.12, volume: 0.2, delay: 0.12 });
      tone({ freq: 784, type: 'triangle', duration: 0.22, volume: 0.22, delay: 0.24 });
    },
    coin() {
      tone({ freq: 1320, type: 'sine', duration: 0.08, volume: 0.16 });
      tone({ freq: 1760, type: 'sine', duration: 0.14, volume: 0.16, delay: 0.07 });
    },
    click() {
      tone({ freq: 700, type: 'square', duration: 0.04, volume: 0.08 });
    },
  };
}
