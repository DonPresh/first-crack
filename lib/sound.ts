/**
 * Every sound on the site is synthesised with the Web Audio API: no audio files.
 * Most effects are shaped white noise (a two-second buffer made once), plus a
 * few oscillators for thuds, chimes and the lo-fi music bed in the museum.
 *
 * Browsers only start audio after a user gesture, so call `unlockAudio()` from
 * a click or pointer handler before the first sound.
 */

const MASTER_VOLUME = 0.32;
const MUTE_KEY = "fc-muted";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;
/** 0..1, how full the mug is. The trickle loop rises in pitch as it fills. */
let trickleLevel = 0;

const loops = new Map<LoopName, { stop: () => void }>();
const muteListeners = new Set<(muted: boolean) => void>();

try {
  muted = localStorage.getItem(MUTE_KEY) === "1";
} catch {
  /* storage unavailable (private mode, SSR) */
}

function audio(): AudioContext | null {
  if (!ctx) {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;
    const tame = ctx.createBiquadFilter();
    tame.type = "lowpass";
    tame.frequency.value = 7000;
    master.connect(tame).connect(ctx.destination);

    const length = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Create (or resume) the audio context. Call from a user gesture. */
export const unlockAudio = () => void audio();

export const isMuted = () => muted;

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* ignore */
  }
  if (ctx && master) master.gain.setTargetAtTime(value ? 0 : MASTER_VOLUME, ctx.currentTime, 0.05);
  if (value) {
    stopLoops();
    // Silence the music but remember that it was wanted, so unmuting brings it back.
    const wanted = musicWanted;
    setMusic(false);
    musicWanted = wanted;
  } else if (musicWanted) {
    setMusic(true);
  }
  muteListeners.forEach((listener) => listener(value));
}

/** Subscribe to mute changes. Returns the unsubscribe function. */
export function onMuteChange(listener: (muted: boolean) => void) {
  muteListeners.add(listener);
  return () => void muteListeners.delete(listener);
}

/** Sounds should only play when there is a context and the visitor hasn't muted. */
const live = () => {
  const ac = audio();
  return ac && !muted ? ac : null;
};

// ---------------------------------------------------------------- building blocks

function noiseSource(ac: AudioContext, loop = false) {
  const src = ac.createBufferSource();
  src.buffer = noise;
  src.loop = loop;
  src.loopStart = Math.random();
  return src;
}

function filter(ac: AudioContext, type: BiquadFilterType, frequency: number, q = 1) {
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

/** A short band of noise: rustles, grinds, sprinkles. */
function noiseBurst(ac: AudioContext, at: number, frequency: number, duration: number, volume: number, q = 4) {
  const src = noiseSource(ac);
  const band = filter(ac, "bandpass", frequency, q);
  const env = ac.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(volume, at + 0.002);
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  src.connect(band).connect(env).connect(master!);
  src.start(at, Math.random() * 1.5, duration + 0.02);
}

/** A tiny hard click: one bean hitting something. */
function click(ac: AudioContext, at: number, volume: number, pitch = 1) {
  const src = noiseSource(ac);
  const high = filter(ac, "highpass", 900 * pitch, 0.7);
  const ring = filter(ac, "peaking", 2400 + Math.random() * 2600, 3);
  ring.gain.value = 9;
  const env = ac.createGain();
  const length = 0.004 + Math.random() * 0.01;
  env.gain.setValueAtTime(volume, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  src.connect(high).connect(ring).connect(env).connect(master!);
  src.start(at, Math.random() * 1.8, length + 0.01);
}

/** A low body knock under a click. */
function thud(ac: AudioContext, at: number, frequency: number, volume: number) {
  const osc = ac.createOscillator();
  osc.frequency.setValueAtTime(frequency, at);
  osc.frequency.exponentialRampToValueAtTime(frequency * 0.7, at + 0.05);
  const env = ac.createGain();
  env.gain.setValueAtTime(volume, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  osc.connect(env).connect(master!);
  osc.start(at);
  osc.stop(at + 0.08);
}

// ---------------------------------------------------------------- one-shots

/** Paper crinkle after the tear. */
function crinkle(spread = 0.35) {
  const ac = live();
  if (!ac) return;
  const now = ac.currentTime;
  for (let i = 0; i < 14; i++) {
    noiseBurst(ac, now + Math.random() * spread, 1500 + Math.random() * 3000, 0.02 + Math.random() * 0.03, 0.18, 3);
  }
}

/** The tear strip ripping off the bag. */
export function playBagTear() {
  const ac = live();
  if (!ac) return;
  const at = ac.currentTime + 0.02;
  // The zip: dozens of tiny fibre snaps across half a second…
  for (let i = 0; i < 46; i++) {
    noiseBurst(ac, at + (i / 46) * 0.55 + Math.random() * 0.012, 2200 + Math.random() * 3800, 0.012 + Math.random() * 0.02, 0.5 + Math.random() * 0.4, 6);
  }
  // …over a rising swoosh.
  const src = noiseSource(ac);
  const band = filter(ac, "bandpass", 1800, 0.8);
  band.frequency.setValueAtTime(1200, at);
  band.frequency.linearRampToValueAtTime(3200, at + 0.55);
  const env = ac.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(0.35, at + 0.06);
  env.gain.linearRampToValueAtTime(0.2, at + 0.45);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
  src.connect(band).connect(env).connect(master!);
  src.start(at, 0, 0.8);
  setTimeout(() => crinkle(0.4), 320);
}

/** Beans pouring out of the bag and piling on the floor. */
export function playBeanSpill(duration = 2.4) {
  const ac = live();
  if (!ac) return;
  const at = ac.currentTime + 0.03;

  // A bed of hiss with a fast flutter, like a stream of beans.
  const hiss = noiseSource(ac, true);
  const band = filter(ac, "bandpass", 3400, 0.6);
  const env = ac.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(0.09, at + 0.25);
  env.gain.setValueAtTime(0.09, at + duration * 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  const flutter = ac.createOscillator();
  flutter.type = "square";
  flutter.frequency.value = 23;
  const depth = ac.createGain();
  depth.gain.value = 0.03;
  flutter.connect(depth).connect(env.gain);
  hiss.connect(band).connect(env).connect(master!);
  hiss.start(at);
  hiss.stop(at + duration + 0.1);
  flutter.start(at);
  flutter.stop(at + duration + 0.1);

  // Hundreds of individual clicks, dense early, thinning out.
  for (let i = 0; i < 520; i++) {
    const t = Math.random() < 0.85 ? Math.pow(Math.random(), 0.9) * 0.7 : 0.7 + Math.random() * 0.3;
    const swell = Math.sin(Math.min(1, t / 0.7) * Math.PI * 0.5 + 0.2);
    click(ac, at + t * duration, (0.08 + Math.random() * 0.22) * swell * (t > 0.7 ? 0.8 : 1), 0.8 + Math.random() * 0.6);
  }
  // A few last beans bouncing to rest.
  for (let b = 0; b < 3; b++) {
    let t = at + duration * (0.75 + b * 0.08);
    let gap = 0.16;
    let volume = 0.3;
    for (let i = 0; i < 5; i++) {
      click(ac, t, volume, 1.1);
      t += gap;
      gap *= 0.62;
      volume *= 0.62;
    }
  }
}

/** A single bean landing. */
export function playBeanLand() {
  const ac = live();
  if (!ac) return;
  const now = ac.currentTime;
  click(ac, now, 0.45, 0.7);
  thud(ac, now, 520, 0.18);
  click(ac, now + 0.11, 0.18, 1);
  click(ac, now + 0.17, 0.08, 1.1);
}

/** A wet pop: blooming coffee, drips. */
export function playBubble(pitch = 1) {
  const ac = live();
  if (!ac) return;
  const at = ac.currentTime + Math.random() * 0.02;
  const base = (380 + Math.random() * 160) * pitch;
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(base, at);
  osc.frequency.exponentialRampToValueAtTime(base * (2.2 + Math.random() * 0.8), at + 0.045);
  const env = ac.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(0.11, at + 0.003);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
  osc.connect(env).connect(master!);
  osc.start(at);
  osc.stop(at + 0.09);

  const src = noiseSource(ac);
  const band = filter(ac, "bandpass", 2500, 1.2);
  const tick = ac.createGain();
  tick.gain.setValueAtTime(0.05, at);
  tick.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
  src.connect(band).connect(tick).connect(master!);
  src.start(at, Math.random(), 0.04);
}

/** One first-crack pop: a sharp snap with a few fragments. */
export function playCrack(strength = 1) {
  const ac = live();
  if (!ac) return;
  const at = ac.currentTime + 0.005;
  const src = noiseSource(ac);
  const high = filter(ac, "highpass", 1200, 0.7);
  const ring = filter(ac, "peaking", 3200, 2);
  ring.gain.value = 8;
  const env = ac.createGain();
  env.gain.setValueAtTime(0.9 * strength, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.018);
  src.connect(high).connect(ring).connect(env).connect(master!);
  src.start(at, Math.random(), 0.03);
  const fragments = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < fragments; i++) {
    click(ac, at + 0.006 + Math.random() * 0.035, (0.25 + Math.random() * 0.3) * strength, 1.2);
  }
  thud(ac, at, 700 + Math.random() * 300, 0.22 * strength);
}

/** First crack proper: a scatter of pops over a couple of seconds. */
export function playFirstCrack(count = 9, spread = 2.6) {
  if (!live()) return;
  for (let i = 0; i < count; i++) {
    setTimeout(() => playCrack(0.5 + Math.random() * 0.5), Math.pow(Math.random(), 0.8) * spread * 1000);
  }
}

/** The portafilter locking in. */
export function playTamp() {
  const ac = live();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  osc.frequency.setValueAtTime(140, now);
  osc.frequency.exponentialRampToValueAtTime(55, now + 0.15);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.5, now);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  osc.connect(env).connect(master!);
  osc.start(now);
  osc.stop(now + 0.25);
  noiseBurst(ac, now, 900, 0.05, 0.15, 2);
}

/** A soft two-note chime when a drink is ready. */
export function playDing() {
  const ac = live();
  if (!ac) return;
  const now = ac.currentTime;
  [1318, 1976].forEach((frequency, i) => {
    const at = now + i * 0.09;
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = frequency;
    const env = ac.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(0.09, at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 1.2);
    osc.connect(env).connect(master!);
    osc.start(at);
    osc.stop(now + 1.4);
  });
}

// ---------------------------------------------------------------- loops

export type LoopName = "grind" | "pour" | "rattle" | "steam" | "shot" | "trickle";

/** Start or stop a held sound. Safe to call every frame: it only acts on a change. */
export function setLoop(name: LoopName, on: boolean) {
  const ac = audio();
  const running = loops.get(name);
  if (!on || !ac || muted) {
    if (running) {
      running.stop();
      loops.delete(name);
    }
    return;
  }
  if (running) return;

  const now = ac.currentTime;
  const out = ac.createGain();
  out.gain.setValueAtTime(0, now);
  out.connect(master!);
  const sources: AudioScheduledSourceNode[] = [];
  let timer = 0;
  let volume = 0.3;

  if (name === "grind") {
    // Burr hum: banded noise pulsing at 38 Hz over a low sawtooth motor.
    const grit = noiseSource(ac, true);
    const band = filter(ac, "bandpass", 1500, 1.2);
    const level = ac.createGain();
    level.gain.value = 0.55;
    const pulse = ac.createOscillator();
    pulse.frequency.value = 38;
    const pulseDepth = ac.createGain();
    pulseDepth.gain.value = 0.4;
    pulse.connect(pulseDepth).connect(level.gain);
    grit.connect(band).connect(level).connect(out);
    const motor = ac.createOscillator();
    motor.type = "sawtooth";
    motor.frequency.value = 96;
    const motorLevel = ac.createGain();
    motorLevel.gain.value = 0.05;
    motor.connect(filter(ac, "lowpass", 400)).connect(motorLevel).connect(out);
    sources.push(grit, pulse, motor);
    volume = 0.38;
    timer = window.setInterval(() => noiseBurst(ac, ac.currentTime, 3000 + Math.random() * 2500, 0.015, 0.12, 8), 45);
  }

  if (name === "pour") {
    // Kettle stream: a wandering band of noise plus a low splash, with bubbles.
    const stream = noiseSource(ac, true);
    const band = filter(ac, "bandpass", 900, 2.2);
    stream.connect(band).connect(filter(ac, "lowpass", 2600)).connect(out);
    const splash = noiseSource(ac, true);
    const low = filter(ac, "bandpass", 380, 1.4);
    const splashLevel = ac.createGain();
    splashLevel.gain.value = 0.6;
    splash.connect(low).connect(splashLevel).connect(out);
    sources.push(stream, splash);
    volume = 0.42;
    timer = window.setInterval(() => {
      band.frequency.setTargetAtTime(650 + Math.random() * 700, ac.currentTime, 0.05);
      if (Math.random() < 0.35) playBubble(0.8 + Math.random() * 0.5);
    }, 90);
  }

  if (name === "rattle") {
    // Beans tumbling into the hopper.
    timer = window.setInterval(() => {
      const t = ac.currentTime;
      for (let i = 0; i < 5; i++) noiseBurst(ac, t + Math.random() * 0.06, 2400 + Math.random() * 3000, 0.02, 0.16, 9);
    }, 60);
    volume = 1;
  }

  if (name === "steam") {
    // Steam wand hiss with a slight 6 Hz flutter.
    const hiss = noiseSource(ac, true);
    const high = filter(ac, "highpass", 3200, 0.7);
    const flutter = ac.createOscillator();
    flutter.frequency.value = 6;
    const depth = ac.createGain();
    depth.gain.value = 0.08;
    const level = ac.createGain();
    level.gain.value = 0.25;
    flutter.connect(depth).connect(level.gain);
    hiss.connect(high).connect(level).connect(out);
    sources.push(hiss, flutter);
    volume = 0.35;
  }

  if (name === "shot") {
    // Pump drone and a thin pour, with the odd drip.
    const pump = ac.createOscillator();
    pump.type = "triangle";
    pump.frequency.value = 52;
    const pumpLevel = ac.createGain();
    pumpLevel.gain.value = 0.16;
    pump.connect(pumpLevel).connect(out);
    const pour = noiseSource(ac, true);
    const band = filter(ac, "bandpass", 600, 3);
    const pourLevel = ac.createGain();
    pourLevel.gain.value = 0.5;
    pour.connect(band).connect(pourLevel).connect(out);
    sources.push(pump, pour);
    volume = 0.4;
    timer = window.setInterval(() => Math.random() < 0.4 && playBubble(0.6 + Math.random() * 0.3), 140);
  }

  if (name === "trickle") {
    // Coffee dripping into the mug. Pitch climbs as the mug fills (see setTrickleLevel).
    const drip = noiseSource(ac, true);
    const band = filter(ac, "bandpass", 600 + trickleLevel * 900, 5);
    const level = ac.createGain();
    level.gain.value = 0.7;
    drip.connect(filter(ac, "highpass", 250)).connect(band).connect(level).connect(out);
    const air = noiseSource(ac, true);
    const airBand = filter(ac, "bandpass", 2600, 1);
    const airLevel = ac.createGain();
    airLevel.gain.value = 0.12;
    air.connect(airBand).connect(airLevel).connect(out);
    sources.push(drip, air);
    volume = 0.5;
    timer = window.setInterval(() => {
      const t = ac.currentTime;
      level.gain.setTargetAtTime(0.5 + Math.random() * 0.5, t, 0.03);
      band.frequency.setTargetAtTime((600 + trickleLevel * 900) * (0.92 + Math.random() * 0.16), t, 0.04);
      if (Math.random() < 0.5) playBubble(1 + trickleLevel * 0.8);
    }, 70);
  }

  sources.forEach((s) => s.start());
  out.gain.linearRampToValueAtTime(volume, now + 0.12);
  loops.set(name, {
    stop: () => {
      clearInterval(timer);
      const t = ac.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + 0.18);
      sources.forEach((s) => s.stop(t + 0.25));
    },
  });
}

export function setTrickleLevel(level: number) {
  trickleLevel = Math.max(0, Math.min(1, level));
}

export function stopLoops() {
  loops.forEach((_, name) => setLoop(name, false));
}

// ---------------------------------------------------------------- music bed

/** Four jazzy chords, MIDI notes, one per bar. */
const CHORDS = [
  [53, 57, 60, 64, 67],
  [52, 55, 59, 62],
  [50, 53, 57, 60, 64],
  [48, 52, 55, 59],
];
const BEAT = 60 / 72; // 72 bpm
const EIGHTH = BEAT / 2;
const SWING = BEAT * 0.16; // late off-beats
const midiToHz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

let musicPlaying = false;
let musicWanted = false;
let musicBus: GainNode | null = null;
let musicTimer = 0;
let vinyl: AudioBufferSourceNode | null = null;

/** A soft electric-piano chord: sine + quiet octave triangle per note. */
function chord(ac: AudioContext, at: number, notes: number[], length: number, volume: number) {
  notes.forEach((note, i) => {
    const hz = midiToHz(note);
    const start = at + i * 0.012; // a slight strum
    const env = ac.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(volume, start + 0.02);
    env.gain.exponentialRampToValueAtTime(volume * 0.35, start + 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, start + length);
    const body = ac.createOscillator();
    body.type = "sine";
    body.frequency.value = hz;
    body.detune.value = (Math.random() - 0.5) * 10;
    const shine = ac.createOscillator();
    shine.type = "triangle";
    shine.frequency.value = hz * 2;
    const shineLevel = ac.createGain();
    shineLevel.gain.value = 0.12;
    body.connect(env);
    shine.connect(shineLevel).connect(env);
    env.connect(musicBus!);
    body.start(start);
    shine.start(start);
    body.stop(start + length + 0.05);
    shine.stop(start + length + 0.05);
  });
}

function bass(ac: AudioContext, at: number, note: number, length: number) {
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.value = midiToHz(note);
  const env = ac.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(0.32, at + 0.03);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(env).connect(musicBus!);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

function kick(ac: AudioContext, at: number) {
  const osc = ac.createOscillator();
  osc.frequency.setValueAtTime(110, at);
  osc.frequency.exponentialRampToValueAtTime(42, at + 0.18);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.42, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  osc.connect(env).connect(musicBus!);
  osc.start(at);
  osc.stop(at + 0.32);
}

function snare(ac: AudioContext, at: number) {
  const src = noiseSource(ac);
  const band = filter(ac, "bandpass", 1700, 0.8);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.16, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
  src.connect(band).connect(env).connect(musicBus!);
  src.start(at, Math.random(), 0.2);
}

function hat(ac: AudioContext, at: number, volume: number) {
  const src = noiseSource(ac);
  const high = filter(ac, "highpass", 7000, 0.7);
  const env = ac.createGain();
  env.gain.setValueAtTime(volume, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
  src.connect(high).connect(env).connect(musicBus!);
  src.start(at, Math.random(), 0.06);
}

/** One speck of vinyl dust. */
function dust(ac: AudioContext, at: number) {
  const src = noiseSource(ac);
  const band = filter(ac, "bandpass", 2000 + Math.random() * 3000, 4);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.06, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.006);
  src.connect(band).connect(env).connect(musicBus!);
  src.start(at, Math.random(), 0.026);
}

/** A lo-fi loop for the museum: four chords, a lazy swung beat and vinyl crackle. */
export function setMusic(on: boolean) {
  musicWanted = on;
  const ac = audio();
  if (!ac) return;

  if (!on || muted) {
    if (!musicPlaying) return;
    musicPlaying = false;
    clearInterval(musicTimer);
    musicBus?.gain.setTargetAtTime(0, ac.currentTime, 0.4);
    const bus = musicBus;
    const hiss = vinyl;
    setTimeout(() => {
      bus?.disconnect();
      hiss?.stop();
    }, 2500);
    musicBus = null;
    vinyl = null;
    return;
  }
  if (musicPlaying) return;
  musicPlaying = true;

  const start = ac.currentTime;
  musicBus = ac.createGain();
  musicBus.gain.setValueAtTime(0, start);
  musicBus.gain.linearRampToValueAtTime(0.3, start + 4);

  // A slowly breathing low-pass keeps it warm and a little underwater.
  const warmth = filter(ac, "lowpass", 2200, 0.5);
  const breath = ac.createOscillator();
  breath.frequency.value = 0.15;
  const breathDepth = ac.createGain();
  breathDepth.gain.value = 300;
  breath.connect(breathDepth).connect(warmth.frequency);
  breath.start();
  musicBus.connect(warmth).connect(master!);

  vinyl = noiseSource(ac, true);
  const vinylLevel = ac.createGain();
  vinylLevel.gain.value = 0.012;
  vinyl.connect(filter(ac, "bandpass", 3000, 0.5)).connect(vinylLevel).connect(musicBus);
  vinyl.start();

  const crackle = setInterval(() => {
    if (!musicPlaying) return clearInterval(crackle);
    if (Math.random() < 0.5) dust(ac, ac.currentTime + Math.random() * 0.2);
  }, 220);

  // Look-ahead scheduler: every 120 ms, queue up the eighth notes due in the next 0.4 s.
  let next = start + 0.3;
  let step = 0;
  musicTimer = window.setInterval(() => {
    if (!musicBus) return;
    while (next < ac.currentTime + 0.4) {
      const notes = CHORDS[Math.floor(step / 8) % CHORDS.length];
      const eighth = step % 8;
      const at = next + (eighth % 2 === 1 ? SWING : 0);
      if (eighth === 0) {
        chord(ac, at, notes, BEAT * 3.2, 0.05);
        bass(ac, at, notes[0] - 12, BEAT * 1.6);
        kick(ac, at);
      }
      if (eighth === 3) chord(ac, at, notes.slice(1), BEAT * 1.6, 0.03);
      if (eighth === 4) bass(ac, at, notes[0] - 5, BEAT * 1.2);
      if (eighth === 5) kick(ac, at);
      if (eighth === 2 || eighth === 6) snare(ac, at);
      hat(ac, at, eighth % 2 ? 0.02 : 0.035);
      next += EIGHTH;
      step++;
    }
  }, 120);
}
