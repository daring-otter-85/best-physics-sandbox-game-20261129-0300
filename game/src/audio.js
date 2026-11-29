// Tumbleworks sound — every sound is synthesized with WebAudio, so the
// game ships no audio files. A thud's pitch follows the impact, a pop
// follows a spawn, and a little arpeggio celebrates a mission.

export function createAudio() {
  const audio = {
    context: null,
    enabled: true,
    lastThud: 0,
  };
  return audio;
}

function ensureContext(audio) {
  if (audio.context) return audio.context;
  try {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return null;
    audio.context = new Ctor();
  } catch {
    return null;
  }
  return audio.context;
}

function resume(audio) {
  const ctx = ensureContext(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** A short filtered-noise thud, pitched by the impact strength. */
export function playThud(audio, strength) {
  if (!audio.enabled) return;
  const now = performance.now();
  if (now - audio.lastThud < 45) return; // Too many thuds at once is mud.
  audio.lastThud = now;
  const ctx = resume(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  const duration = 0.09 + strength * 0.08;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320 + strength * 700;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12 + strength * 0.3, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  noise.connect(filter).connect(gain).connect(ctx.destination);
  noise.start(t);
  noise.stop(t + duration + 0.02);
  // A low sine underneath gives the hit its weight.
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150 - strength * 60, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + duration);
  const ogain = ctx.createGain();
  ogain.gain.setValueAtTime(0.0001, t);
  ogain.gain.exponentialRampToValueAtTime(0.1 + strength * 0.18, t + 0.01);
  ogain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(ogain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

/** A soft pop for spawning a part. */
export function playPop(audio) {
  if (!audio.enabled) return;
  const ctx = resume(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.exponentialRampToValueAtTime(880, t + 0.07);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.1);
}

/** A click for toolbar buttons. */
export function playClick(audio) {
  if (!audio.enabled) return;
  const ctx = resume(audio);
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = 1200;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.05, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.05);
}

/** A rising three-note chime for a finished mission. */
export function playFanfare(audio) {
  if (!audio.enabled) return;
  const ctx = resume(audio);
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.12;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.55);
  });
}
