// audio.js — every sound is synthesized with WebAudio: no audio files,
// no network. Chop thuds, pickup blips, craft chords, wolf howls, thunder
// rumble, fire crackle and a wind pad that follows the storm.

export function createAudio() {
  return {
    ctx: null,
    master: null,
    muted: false,
    windSource: null,
    windGain: null,
    fireGain: null,
    ready: false,
  };
}

// initAudio must run from a user gesture (Enter/click); headless screenshot
// runs never call it, and every player guards on `ready`.
export function initAudio(audio) {
  if (audio.ready) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(audio.ctx.destination);
    audio.ready = true;
    startAmbience(audio);
  } catch {
    audio.ready = false;
  }
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
}

function now(audio) {
  return audio.ctx.currentTime;
}

function noiseBuffer(audio, seconds) {
  const len = Math.floor(audio.ctx.sampleRate * seconds);
  const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function playTone(audio, freq, dur, type, vol, slideTo) {
  if (!audio.ready || audio.muted) return;
  try {
    const t = now(audio);
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

function playNoise(audio, dur, vol, filterFreq, type = 'lowpass') {
  if (!audio.ready || audio.muted) return;
  try {
    const t = now(audio);
    const src = audio.ctx.createBufferSource();
    src.buffer = noiseBuffer(audio, dur + 0.1);
    const filter = audio.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

export function playChop(audio) {
  playNoise(audio, 0.12, 0.5, 900);
  playTone(audio, 120, 0.1, 'sine', 0.5, 55);
}

export function playPickup(audio) {
  playTone(audio, 660, 0.09, 'sine', 0.35);
  playTone(audio, 990, 0.12, 'sine', 0.3);
}

export function playCraft(audio) {
  playTone(audio, 392, 0.14, 'triangle', 0.35);
  setTimeout(() => playTone(audio, 523, 0.14, 'triangle', 0.35), 90);
  setTimeout(() => playTone(audio, 659, 0.2, 'triangle', 0.35), 180);
}

export function playDeny(audio) {
  playTone(audio, 180, 0.16, 'square', 0.18, 120);
}

export function playBite(audio) {
  playNoise(audio, 0.18, 0.55, 500);
  playTone(audio, 90, 0.2, 'sawtooth', 0.3, 45);
}

export function playTrap(audio) {
  playNoise(audio, 0.1, 0.6, 2400, 'highpass');
  playTone(audio, 220, 0.12, 'square', 0.3, 110);
}

export function playEat(audio) {
  playTone(audio, 520, 0.08, 'sine', 0.3);
  playTone(audio, 700, 0.1, 'sine', 0.3);
}

export function playHowl(audio) {
  if (!audio.ready || audio.muted) return;
  try {
    const t = now(audio);
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    const lfo = audio.ctx.createOscillator();
    const lfoGain = audio.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.linearRampToValueAtTime(640, t + 0.7);
    osc.frequency.linearRampToValueAtTime(380, t + 1.6);
    lfo.type = 'sine';
    lfo.frequency.value = 6;
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.7);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 1.8);
    lfo.stop(t + 1.8);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

export function playThunder(audio) {
  playNoise(audio, 2.2, 0.5, 140);
  setTimeout(() => playNoise(audio, 1.4, 0.25, 90), 250);
}

export function playFlare(audio) {
  playTone(audio, 523, 0.3, 'triangle', 0.4);
  setTimeout(() => playTone(audio, 659, 0.3, 'triangle', 0.4), 200);
  setTimeout(() => playTone(audio, 784, 0.6, 'triangle', 0.45), 400);
  playNoise(audio, 1.2, 0.3, 3000, 'highpass');
}

// startAmbience runs the wind pad and the fire crackle loop: filtered
// noise whose gain follows the weather, plus random crackle pops.
function startAmbience(audio) {
  try {
    const windSrc = audio.ctx.createBufferSource();
    windSrc.buffer = noiseBuffer(audio, 3);
    windSrc.loop = true;
    const windFilter = audio.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.6;
    const windGain = audio.ctx.createGain();
    windGain.gain.value = 0.05;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(audio.master);
    windSrc.start();
    audio.windSource = windSrc;
    audio.windGain = windGain;

    const fireSrc = audio.ctx.createBufferSource();
    fireSrc.buffer = noiseBuffer(audio, 2);
    fireSrc.loop = true;
    const fireFilter = audio.ctx.createBiquadFilter();
    fireFilter.type = 'lowpass';
    fireFilter.frequency.value = 900;
    const fireGain = audio.ctx.createGain();
    fireGain.gain.value = 0.0;
    fireSrc.connect(fireFilter);
    fireFilter.connect(fireGain);
    fireGain.connect(audio.master);
    fireSrc.start();
    audio.fireGain = fireGain;
  } catch {
    // Ambience is optional.
  }
}

// updateAmbience follows the storm: wind gain rises with rain and gusts,
// fire crackle rises near a lit campfire.
export function updateAmbience(audio, game) {
  if (!audio.ready) return;
  try {
    const w = game.weather;
    if (audio.windGain) {
      const target = 0.03 + w.rain * 0.09 + Math.abs(w.windGust) * 0.05;
      audio.windGain.gain.setTargetAtTime(audio.muted ? 0 : target, audio.ctx.currentTime, 0.4);
    }
    if (audio.fireGain) {
      const nearFire = game.structures.fires.length > 0;
      const target = nearFire ? 0.045 : 0.0;
      audio.fireGain.gain.setTargetAtTime(audio.muted ? 0 : target, audio.ctx.currentTime, 0.5);
    }
  } catch {
    // Ambience is optional.
  }
}
