'use strict';
/* Szigetépítők sound design – minden hang WebAudio-val generálva, külső fájl nélkül.
   Halk aláfestő zene (akkordpad + pengetős dallam) és eseményhangok.
   Az autoplay-szabály miatt az első kattintásra/koppintásra indul. */
(function () {
  const STORE_KEY = 'szigetepitok.sound';
  let settings = { muted: false, music: 0.5, sfx: 0.8 };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) settings = Object.assign(settings, JSON.parse(raw));
  } catch (e) { /* privát mód */ }

  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let musicTimer = null;
  let barIndex = 0;
  let nextBarAt = 0;
  let started = false;

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }
  function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    masterGain.gain.setTargetAtTime(settings.muted ? 0 : 1, t, 0.03);
    musicGain.gain.setTargetAtTime(0.16 * settings.music, t, 0.1);
    sfxGain.gain.setTargetAtTime(0.9 * settings.sfx, t, 0.03);
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.connect(ctx.destination);
    musicGain = ctx.createGain();
    const musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 2400;
    musicGain.connect(musicFilter);
    musicFilter.connect(masterGain);
    sfxGain = ctx.createGain();
    sfxGain.connect(masterGain);
    applyVolumes();
    return true;
  }

  /* ---------- alap építőelemek ---------- */
  function tone(opts) {
    if (!ctx || settings.muted) return;
    const o = opts || {};
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq || 440, t0);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slideTo), t0 + (o.dur || 0.2));
    const peak = o.gain != null ? o.gain : 0.15;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.008));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.2));
    osc.connect(gain);
    gain.connect(o.music ? musicGain : sfxGain);
    osc.start(t0);
    osc.stop(t0 + (o.dur || 0.2) + 0.05);
  }
  function noise(opts) {
    if (!ctx || settings.muted) return;
    const o = opts || {};
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.12;
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = o.filterType || 'bandpass';
    filter.frequency.value = o.freq || 1200;
    filter.Q.value = o.q || 0.9;
    const gain = ctx.createGain();
    const peak = o.gain != null ? o.gain : 0.12;
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    src.start(t0);
  }
  function notes(list, opts) {
    const o = opts || {};
    list.forEach((freq, i) => {
      tone({
        freq,
        delay: (o.delay || 0) + i * (o.step || 0.09),
        dur: o.dur || 0.28,
        type: o.type || 'triangle',
        gain: o.gain != null ? o.gain : 0.13,
      });
    });
  }

  /* ---------- eseményhangok ---------- */
  const SFX = {
    click() { tone({ freq: 620, dur: 0.05, type: 'triangle', gain: 0.045 }); },
    dice() {
      [0, 0.09, 0.19, 0.3].forEach((d, i) => {
        noise({ delay: d, dur: 0.05, freq: 1800 + i * 250, gain: 0.10 });
        tone({ delay: d, freq: 190 + i * 30, dur: 0.05, type: 'square', gain: 0.025 });
      });
    },
    production() { notes([659, 784, 988, 1319], { step: 0.07, dur: 0.32, gain: 0.09 }); },
    noProduction() { tone({ freq: 330, slideTo: 262, dur: 0.25, gain: 0.06 }); },
    road() {
      tone({ freq: 150, slideTo: 90, dur: 0.14, gain: 0.22 });
      noise({ dur: 0.08, freq: 700, gain: 0.10 });
      tone({ delay: 0.09, freq: 180, slideTo: 110, dur: 0.12, gain: 0.16 });
    },
    house() {
      tone({ freq: 170, slideTo: 100, dur: 0.16, gain: 0.22 });
      noise({ dur: 0.09, freq: 800, gain: 0.10 });
      notes([523, 659, 784], { delay: 0.1, step: 0.08, dur: 0.34, gain: 0.11 });
    },
    city() {
      tone({ freq: 140, slideTo: 80, dur: 0.2, gain: 0.24 });
      notes([523, 659, 784, 1047], { delay: 0.08, step: 0.1, dur: 0.5, gain: 0.13 });
      noise({ delay: 0.35, dur: 0.25, freq: 5200, filterType: 'highpass', gain: 0.035 });
    },
    turnMine() { notes([784, 988, 1319], { step: 0.1, dur: 0.42, gain: 0.13 }); },
    turnOther() { notes([523, 659], { step: 0.12, dur: 0.3, gain: 0.07 }); },
    offer() { notes([988, 1319], { step: 0.14, dur: 0.4, gain: 0.12 }); },
    accept() { notes([659, 784, 1047], { step: 0.08, dur: 0.4, gain: 0.12 }); },
    decline() { tone({ freq: 392, slideTo: 294, dur: 0.32, type: 'triangle', gain: 0.09 }); },
    bank() {
      tone({ freq: 1568, dur: 0.18, gain: 0.09 });
      tone({ delay: 0.07, freq: 2093, dur: 0.28, gain: 0.08 });
      noise({ dur: 0.06, freq: 4200, filterType: 'highpass', gain: 0.04 });
    },
    devBuy() {
      noise({ dur: 0.16, freq: 2400, gain: 0.07 });
      notes([880, 1175], { delay: 0.1, step: 0.09, dur: 0.34, gain: 0.09 });
    },
    devPlay() {
      noise({ dur: 0.28, freq: 900, q: 2.2, gain: 0.08 });
      notes([587, 880, 1175], { delay: 0.08, step: 0.08, dur: 0.38, gain: 0.10 });
    },
    robber() {
      tone({ freq: 196, dur: 0.5, type: 'sawtooth', gain: 0.055 });
      tone({ delay: 0.02, freq: 233, dur: 0.5, type: 'sawtooth', gain: 0.045 });
      noise({ dur: 0.3, freq: 350, filterType: 'lowpass', gain: 0.08 });
    },
    discard() {
      noise({ dur: 0.22, freq: 1600, gain: 0.07 });
      tone({ delay: 0.05, freq: 440, slideTo: 330, dur: 0.3, gain: 0.06 });
    },
    error() { tone({ freq: 185, dur: 0.22, type: 'square', gain: 0.05 }); },
    victory() {
      notes([523, 659, 784, 1047, 784, 1047, 1319], { step: 0.14, dur: 0.55, gain: 0.14 });
      [523, 659, 784].forEach((f) => tone({ delay: 1.0, freq: f, dur: 1.1, gain: 0.09 }));
      noise({ delay: 0.9, dur: 0.5, freq: 6000, filterType: 'highpass', gain: 0.03 });
    },
    award() { notes([784, 1047, 1319], { step: 0.1, dur: 0.45, gain: 0.11 }); },
  };

  /* ---------- aláfestő zene ---------- */
  // Nyugodt sziget-hangulat: D-dúr akkordmenet, pad + ritka pengetés.
  const CHORDS = [
    { root: 146.83, pad: [293.66, 369.99, 440.0], scale: [587.33, 659.25, 739.99, 880.0, 987.77] },   // D
    { root: 123.47, pad: [246.94, 293.66, 369.99], scale: [493.88, 587.33, 659.25, 739.99, 880.0] },   // Bm
    { root: 98.0, pad: [196.0, 246.94, 293.66], scale: [587.33, 659.25, 739.99, 987.77, 1174.66] },    // G
    { root: 110.0, pad: [220.0, 277.18, 329.63], scale: [554.37, 659.25, 739.99, 880.0, 1108.73] },    // A
  ];
  const BAR_SECONDS = 4.4;
  function scheduleBar(when) {
    const chord = CHORDS[barIndex % CHORDS.length];
    barIndex += 1;
    const delay = Math.max(0, when - ctx.currentTime);
    // pad
    chord.pad.forEach((freq) => {
      tone({ freq, delay, dur: BAR_SECONDS + 0.6, type: 'sine', gain: 0.055, attack: 0.9, music: true });
      tone({ freq: freq * 2, delay, dur: BAR_SECONDS + 0.4, type: 'sine', gain: 0.012, attack: 1.1, music: true });
    });
    // basszus
    tone({ freq: chord.root, delay, dur: BAR_SECONDS * 0.9, type: 'triangle', gain: 0.07, attack: 0.05, music: true });
    tone({ freq: chord.root * 1.5, delay: delay + BAR_SECONDS / 2, dur: BAR_SECONDS * 0.42, type: 'triangle', gain: 0.035, attack: 0.05, music: true });
    // pengetős dallam – ritkán, véletlen pentaton hangok
    const plucks = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < plucks; i += 1) {
      const at = delay + 0.4 + Math.random() * (BAR_SECONDS - 0.9);
      const freq = chord.scale[Math.floor(Math.random() * chord.scale.length)];
      tone({ freq, delay: at, dur: 0.9, type: 'triangle', gain: 0.05, attack: 0.005, music: true });
      tone({ freq: freq * 2, delay: at, dur: 0.35, type: 'sine', gain: 0.014, attack: 0.004, music: true });
    }
  }
  function musicLoop() {
    if (!ctx) return;
    while (nextBarAt < ctx.currentTime + 1.2) {
      scheduleBar(nextBarAt);
      nextBarAt += BAR_SECONDS;
    }
  }
  function startMusic() {
    if (!ctx || musicTimer) return;
    nextBarAt = ctx.currentTime + 0.15;
    musicLoop();
    musicTimer = setInterval(musicLoop, 700);
  }

  /* ---------- nyilvános API ---------- */
  function unlock() {
    if (!ensureContext()) return;
    if (!started) {
      started = true;
      startMusic();
    }
  }
  function play(name) {
    if (!started || settings.muted || !SFX[name]) return;
    try { SFX[name](); } catch (e) { /* hanghiba ne törje a játékot */ }
  }

  window.GameSound = {
    unlock,
    play,
    isMuted: () => settings.muted,
    settings: () => Object.assign({}, settings),
    setMuted(muted) {
      settings.muted = !!muted;
      save();
      if (!settings.muted) unlock();
      applyVolumes();
    },
    setMusicVolume(v) {
      settings.music = Math.min(1, Math.max(0, Number(v) || 0));
      save();
      applyVolumes();
    },
    setSfxVolume(v) {
      settings.sfx = Math.min(1, Math.max(0, Number(v) || 0));
      save();
      applyVolumes();
    },
  };

  // Első felhasználói gesztusra indul (autoplay-szabály).
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => {
    window.addEventListener(ev, unlock, { passive: true });
  });
  // Finom gombkattintás-hang.
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (btn && !btn.disabled && btn.id !== 'soundMuteBtn') play('click');
  }, { passive: true });
})();
