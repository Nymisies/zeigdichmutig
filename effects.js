// Kleine Freude-Effekte, wenn jemand Zuspruch schenkt. Je Art ein eigener Effekt:
//   herz  -> Glitzerregen aus Herzen
//   funke -> Feuerwerk: Raketen steigen in Schlangenlinien auf und explodieren
//   stern -> Regenbogen (Farben wie am Himmel) mit Sternen
// Basis ist die selbst gehostete Bibliothek canvas-confetti (vendor/), es werden keine
// Daten an Dritte übertragen. Bei "Bewegung reduzieren" im Betriebssystem passiert nichts.

import { playSound } from './sounds.js';

const HEART_PATH = 'M167 72c19,-38 37,-56 75,-56 42,0 76,33 76,75 0,76 -76,151 -151,227 -76,-76 -151,-151 -151,-227 0,-42 33,-75 75,-75 38,0 57,18 76,56z';

function reducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

function rand(min, max) { return min + Math.random() * (max - min); }

// ---------- Herz: dichter, langer Glitzerregen ----------
function glitterRain(confetti) {
  const heart = confetti.shapeFromPath ? confetti.shapeFromPath({ path: HEART_PATH }) : 'circle';
  const heartColors = ['#e0457b', '#ff6f9f', '#ff9fbd', '#ffd1df', '#ffffff'];
  const glitterColors = ['#ffd166', '#fff3b0', '#ffffff', '#f6c453', '#ffe28a'];
  const end = Date.now() + 4200;
  (function frame() {
    // Herzen: größer, langsam, mit leichtem Schweben
    confetti({
      particleCount: 9,
      angle: 270,
      spread: 140,
      startVelocity: 9,
      gravity: 0.42,
      drift: rand(-0.6, 0.6),
      ticks: 420,
      origin: { x: Math.random(), y: -0.06 },
      colors: heartColors,
      shapes: [heart],
      scalar: rand(1.6, 2.4),
      zIndex: 10000,
      disableForReducedMotion: true
    });
    // Glitzer dazwischen: viele kleine, funkelnde Punkte und Sterne
    confetti({
      particleCount: 14,
      angle: 270,
      spread: 160,
      startVelocity: 11,
      gravity: 0.5,
      drift: rand(-0.8, 0.8),
      ticks: 380,
      origin: { x: Math.random(), y: -0.06 },
      colors: glitterColors,
      shapes: ['circle', 'star'],
      scalar: rand(0.7, 1.1),
      zIndex: 10000,
      disableForReducedMotion: true
    });
    if (Date.now() < end) setTimeout(frame, 55);
  })();
}

// ---------- Funke: Feuerwerk mit Rakete ----------
function flash(xFrac, yFrac) {
  const el = document.createElement('div');
  el.className = 'firework-flash';
  el.style.left = (xFrac * 100) + 'vw';
  el.style.top = (yFrac * 100) + 'vh';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

function explode(confetti, x, y) {
  flash(x, y);
  const bright = ['#fff7c2', '#ffd166', '#ffb703', '#ff7b00', '#ffffff'];
  const palettes = [
    ['#ff4d6d', '#ff8fa3', '#ffffff', '#ffd166'],
    ['#4cc9f0', '#80ffdb', '#ffffff', '#ffd166'],
    ['#b388ff', '#ff80ab', '#ffffff', '#ffe066'],
    ['#7bf1a8', '#f5ff8a', '#ffffff', '#ffb703']
  ];
  const colors = palettes[Math.floor(Math.random() * palettes.length)];
  // Kern: leuchtend, schnell
  confetti({
    particleCount: 170, spread: 360, startVelocity: 64, gravity: 0.7, decay: 0.935, ticks: 130,
    origin: { x, y }, colors: bright, shapes: ['circle'], scalar: 1.1, zIndex: 10000, disableForReducedMotion: true
  });
  // Farbiger Ring aus Sternen
  confetti({
    particleCount: 100, spread: 360, startVelocity: 46, gravity: 0.65, decay: 0.93, ticks: 140,
    origin: { x, y }, colors, shapes: ['star'], scalar: 1.9, zIndex: 10000, disableForReducedMotion: true
  });
  // Glitzernde Nachzügler
  setTimeout(() => confetti({
    particleCount: 90, spread: 360, startVelocity: 26, gravity: 0.5, decay: 0.95, ticks: 160,
    origin: { x, y }, colors: ['#ffffff', '#fff3b0', ...colors], shapes: ['circle'], scalar: 0.7, zIndex: 10000, disableForReducedMotion: true
  }), 220);
}

function launchRocket(confetti, targetX, targetY, onDone) {
  const startX = Math.min(0.95, Math.max(0.05, targetX + rand(-0.12, 0.12)));
  const duration = rand(850, 1050);
  const wiggleAmp = rand(0.025, 0.045);
  const wiggleWaves = rand(3, 4.5);
  const t0 = performance.now();
  let last = 0;
  (function step(now) {
    const t = Math.min(1, (now - t0) / duration);
    const ease = 1 - Math.pow(1 - t, 1.6);               // wird nach oben hin langsamer
    const x = startX + (targetX - startX) * ease + Math.sin(t * Math.PI * wiggleWaves) * wiggleAmp * (1 - t * 0.6);
    const y = 1.02 - (1.02 - targetY) * ease;
    if (now - last > 16) {
      last = now;
      // Kopf der Rakete (hell) + funkelnder Schweif
      confetti({
        particleCount: 2, spread: 10, startVelocity: 2, gravity: 0.2, decay: 0.9, ticks: 30,
        origin: { x, y }, colors: ['#ffffff', '#fff3b0'], shapes: ['circle'], scalar: 1.1, zIndex: 10000, disableForReducedMotion: true
      });
      confetti({
        particleCount: 3, spread: 30, startVelocity: 4, gravity: 0.5, decay: 0.9, ticks: 45,
        origin: { x, y: y + 0.01 }, colors: ['#ffb703', '#ff7b00', '#ffd166'], shapes: ['circle'], scalar: 0.6, zIndex: 10000, disableForReducedMotion: true
      });
    }
    if (t < 1) requestAnimationFrame(step);
    else onDone();
  })(t0);
}

function fireworks(confetti) {
  const targets = [
    { x: rand(0.18, 0.32), y: rand(0.22, 0.38), delay: 0 },
    { x: rand(0.68, 0.82), y: rand(0.2, 0.36), delay: 380 },
    { x: rand(0.42, 0.58), y: rand(0.14, 0.28), delay: 820 },
    { x: rand(0.25, 0.4), y: rand(0.3, 0.45), delay: 1350 },
    { x: rand(0.6, 0.75), y: rand(0.28, 0.42), delay: 1700 }
  ];
  targets.forEach((tg) => setTimeout(() => launchRocket(confetti, tg.x, tg.y, () => explode(confetti, tg.x, tg.y)), tg.delay));
}

// ---------- Stern: Regenbogen wie am Himmel ----------
function rainbow(confetti) {
  const arc = document.createElement('div');
  arc.className = 'rainbow-fx';
  document.body.appendChild(arc);
  setTimeout(() => arc.remove(), 3200);
  // Spektralfarben: Rot, Orange, Gelb, Grün, Blau, Indigo, Violett
  const colors = ['#e8333c', '#ff8c1a', '#ffd800', '#3fb950', '#1e90ff', '#4b3bb8', '#8a4fc7'];
  [0, 350, 750].forEach((delay) => setTimeout(() => {
    confetti({
      particleCount: 70,
      angle: 90,
      spread: 75,
      startVelocity: 55,
      gravity: 0.9,
      ticks: 200,
      origin: { x: 0.5, y: 1 },
      colors,
      shapes: ['star'],
      scalar: 1.4,
      zIndex: 10000,
      disableForReducedMotion: true
    });
  }, delay));
}

export function playEffect(kind) {
  playSound(kind); // Klang unabhängig von den Bildeffekten (auch bei "Bewegung reduzieren")
  const confetti = window.confetti;
  if (!confetti || reducedMotion()) return;
  try {
    if (kind === 'herz') glitterRain(confetti);
    else if (kind === 'funke') fireworks(confetti);
    else if (kind === 'stern') rainbow(confetti);
  } catch { /* Effekte sind nur Zugabe, nie wichtig genug für einen Fehler */ }
}
