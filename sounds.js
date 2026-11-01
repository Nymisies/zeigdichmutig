// Kleine Klänge zu den Zuspruch-Effekten. Alles wird direkt im Browser erzeugt (Web Audio),
// es gibt keine Audiodateien und es werden keine Daten an Dritte übertragen.
//   herz  -> sanftes Glockenspiel mit Funkeln
//   funke -> Raketen pfeifen hoch, knallen und knistern (im Takt zum Feuerwerk in effects.js)
//   stern -> Harfen-Lauf nach oben, dann ein weicher Klang
// Töne starten nur nach einem Klick und sind abschaltbar; die Wahl merkt sich der Browser.

const KEY = 'zdm-sound-off';

let ctx = null;
let master = null;
let noiseBuffer = null;
let muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* ohne Speicher: Ton bleibt an */ }

export function isMuted() { return muted; }

export function setMuted(value) {
  muted = !!value;
  try {
    if (muted) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY);
  } catch { /* nicht schlimm */ }
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const limiter = ctx.createDynamicsCompressor(); // fängt Spitzen ab, falls viele Töne zusammenfallen
    master.connect(limiter);
    limiter.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// Browser erlauben Ton erst nach einer Bedienung: beim ersten Tippen/Klicken wird er freigeschaltet.
['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { if (!muted) audio(); }, { passive: true }));

function rand(min, max) { return min + Math.random() * (max - min); }

function panner(pan) {
  if (!pan || !ctx.createStereoPanner) return master;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(master);
  return p;
}

// Ein einzelner Ton: schneller Anschlag (attack), danach sanftes Ausklingen.
function tone({ freq, glideTo = null, start = 0, dur = 1, gain = 0.2, type = 'sine', attack = 0.005, pan = 0 }) {
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(panner(pan));
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// Rauschen (Knall, Knistern), gefiltert.
function noise({ start = 0, dur = 0.3, gain = 0.3, filter = 'lowpass', freq = 1000, pan = 0 }) {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + start;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(panner(pan));
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.05);
}

// Glockenton: Grundton plus zwei unharmonische Obertöne, wie bei einem Glockenspiel.
function bell(freq, start, gain, pan = 0) {
  tone({ freq, start, dur: 1.5, gain, pan });
  tone({ freq: freq * 2.76, start, dur: 0.5, gain: gain * 0.3, pan });
  tone({ freq: freq * 5.4, start, dur: 0.18, gain: gain * 0.12, pan });
}

// Harfenton: Grundton plus Oktave, etwas weicher Anschlag.
function pluck(freq, start, gain) {
  tone({ freq, start, dur: 1.6, gain, attack: 0.008 });
  tone({ freq: freq * 2, start, dur: 0.7, gain: gain * 0.3, attack: 0.008 });
}

// Pentatonik (C-Dur) – klingt zusammen immer harmonisch, egal in welcher Reihenfolge.
const PENTA = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093, 2349, 2637, 3136];

function herz() {
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => bell(f, i * 0.12, 0.16));
  tone({ freq: 523.25, start: 0, dur: 2.2, gain: 0.06, attack: 0.08 }); // warmer Untergrund
  // Funkeln, passend zum Glitzerregen (4,2 s), nach hinten leiser
  for (let i = 0; i < 14; i++) {
    const t = 0.5 + i * 0.22 + rand(0, 0.12);
    bell(PENTA[Math.floor(Math.random() * PENTA.length)], t, 0.07 * (1 - i / 18), rand(-0.7, 0.7));
  }
}

function funke() {
  // Gleiche Takte wie fireworks() in effects.js: Start der Raketen und Aufstiegszeit (~0,95 s)
  const rockets = [[0, -0.5], [0.38, 0.5], [0.82, 0], [1.35, -0.3], [1.7, 0.3]];
  rockets.forEach(([delay, pan]) => {
    tone({ freq: 480, glideTo: 2100, start: delay, dur: 0.95, gain: 0.07, attack: 0.18, type: 'triangle', pan });
    const boom = delay + 0.95;
    noise({ start: boom, dur: 0.4, gain: 0.4, filter: 'lowpass', freq: 1100, pan });
    tone({ freq: 140, glideTo: 45, start: boom, dur: 0.3, gain: 0.32, pan });
    for (let i = 0; i < 7; i++) {
      noise({ start: boom + 0.1 + i * rand(0.08, 0.14), dur: 0.04, gain: 0.07, filter: 'highpass', freq: 3500, pan: pan + rand(-0.3, 0.3) });
    }
  });
}

function stern() {
  // Harfen-Lauf nach oben, passend zum Regenbogen, der aufgeht
  const run = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760, 2093];
  run.forEach((f, i) => pluck(f, i * 0.09, 0.11));
  // weicher Klang darunter, der zum Schluss ausschwingt
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, start: 0.9 + i * 0.04, dur: 2.6, gain: 0.06, attack: 0.5 }));
  bell(2093, 1.2, 0.08);
  bell(2637, 1.6, 0.06);
}

// Kleiner Bestätigungston, wenn der Ton wieder eingeschaltet wird
function ping() { bell(1568, 0, 0.12); }

export function playSound(kind) {
  if (muted) return;
  try {
    if (!audio()) return;
    if (kind === 'herz') herz();
    else if (kind === 'funke') funke();
    else if (kind === 'stern') stern();
    else if (kind === 'ping') ping();
  } catch { /* Ton ist nur Zugabe, nie wichtig genug für einen Fehler */ }
}
