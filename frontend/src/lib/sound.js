/*
  Small interface sounds, made with the Web Audio API (no sound files to download).
  Used only on buttons that switch something on or change the contest, never on plain navigation.

    sfx.play('start')     rising chime, for starting something
    sfx.play('on')        soft double pop, for turning something on / resume
    sfx.play('off')       soft falling pop, for pause / turn off
    sfx.play('tap')       short clean tick, for ordinary actions (+5 s, skip, move)
    sfx.play('success')   bright three-note arpeggio, for things that went through
    sfx.play('end')       low warm thud, for ending a contest

  Muted with sfx.setMuted(true); the choice is remembered in this browser.
*/
const KEY = 'bb_sound_muted';
let ctx = null;
let muted = false;
try {
  // The Sound switch in Settings (bb_settings) and the muted flag are the same choice.
  muted = localStorage.getItem(KEY) === '1' || JSON.parse(localStorage.getItem('bb_settings') || '{}').sound === false;
} catch {
  /* storage unavailable */
}

function context() {
  if (ctx) return ctx;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return null;
  ctx = new Audio();
  return ctx;
}

// One soft note: sine body plus a quiet octave for a "glassy" shine, with a quick attack and smooth decay.
function note(audio, { freq, at = 0, length = 0.16, volume = 0.18, glide = 0, shine = 0.35 }) {
  const t = audio.currentTime + at;
  const out = audio.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  out.gain.exponentialRampToValueAtTime(0.0001, t + length);
  out.connect(audio.destination);
  [[1, 1], [2, shine]].forEach(([mult, level]) => {
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * mult, t);
    if (glide) osc.frequency.exponentialRampToValueAtTime(freq * mult * glide, t + length);
    g.gain.value = level;
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + length + 0.05);
  });
}

const SOUNDS = {
  tap: (a) => note(a, { freq: 880, length: 0.09, volume: 0.12 }),
  on: (a) => { note(a, { freq: 587, length: 0.12 }); note(a, { freq: 880, at: 0.08, length: 0.2 }); },
  off: (a) => { note(a, { freq: 784, length: 0.12 }); note(a, { freq: 523, at: 0.08, length: 0.2 }); },
  start: (a) => { note(a, { freq: 523, length: 0.14 }); note(a, { freq: 659, at: 0.09, length: 0.14 }); note(a, { freq: 784, at: 0.18, length: 0.14 }); note(a, { freq: 1047, at: 0.27, length: 0.4, volume: 0.2 }); },
  success: (a) => { note(a, { freq: 659, length: 0.12 }); note(a, { freq: 831, at: 0.08, length: 0.12 }); note(a, { freq: 988, at: 0.16, length: 0.3 }); },
  ping: (a) => { note(a, { freq: 988, length: 0.18, volume: 0.16 }); note(a, { freq: 1319, at: 0.12, length: 0.45, volume: 0.16 }); },
  end: (a) => { note(a, { freq: 220, length: 0.45, volume: 0.28, glide: 0.6, shine: 0.1 }); },
};

export const sfx = {
  play(name = 'tap') {
    if (muted) return;
    try {
      const audio = context();
      if (!audio) return;
      if (audio.state === 'suspended') audio.resume();
      (SOUNDS[name] || SOUNDS.tap)(audio);
    } catch {
      /* a sound must never break a click */
    }
  },
  isMuted: () => muted,
  setMuted(value) {
    muted = Boolean(value);
    try {
      localStorage.setItem(KEY, muted ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  },
};
