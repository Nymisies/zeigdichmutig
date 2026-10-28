// Kleine Freude-Effekte, wenn jemand Zuspruch schenkt. Je Art ein eigener Effekt:
//   herz  -> Glitzerregen aus Herzen
//   funke -> Feuerwerk
//   stern -> Regenbogen mit Sternen
// Basis ist die selbst gehostete Bibliothek canvas-confetti (vendor/), es werden keine
// Daten an Dritte übertragen. Bei "Bewegung reduzieren" im Betriebssystem passiert nichts.

const HEART_PATH = 'M167 72c19,-38 37,-56 75,-56 42,0 76,33 76,75 0,76 -76,151 -151,227 -76,-76 -151,-151 -151,-227 0,-42 33,-75 75,-75 38,0 57,18 76,56z';

function reducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

function rand(min, max) { return min + Math.random() * (max - min); }

function glitterRain(confetti) {
  const heart = confetti.shapeFromPath ? confetti.shapeFromPath({ path: HEART_PATH }) : 'circle';
  const colors = ['#e0457b', '#ff8fb1', '#ffd166', '#ffffff', '#f6c453'];
  const end = Date.now() + 1700;
  (function frame() {
    confetti({
      particleCount: 7,
      angle: 270,
      spread: 120,
      startVelocity: 10,
      gravity: 0.55,
      ticks: 260,
      origin: { x: Math.random(), y: -0.05 },
      colors,
      shapes: [heart, 'circle'],
      scalar: 1.3,
      zIndex: 10000,
      disableForReducedMotion: true
    });
    if (Date.now() < end) setTimeout(frame, 70);
  })();
}

function fireworks(confetti) {
  const colors = ['#ffd166', '#f08c00', '#ffffff', '#ff6b6b', '#a9c139'];
  for (let i = 0; i < 4; i++) {
    setTimeout(() => {
      confetti({
        particleCount: 80,
        spread: 360,
        startVelocity: 32,
        gravity: 0.9,
        ticks: 75,
        decay: 0.92,
        origin: { x: rand(0.15, 0.85), y: rand(0.15, 0.45) },
        colors,
        scalar: 0.95,
        zIndex: 10000,
        disableForReducedMotion: true
      });
    }, i * 330);
  }
}

function rainbow(confetti) {
  // Regenbogenbogen als CSS-Overlay (siehe .rainbow-fx in style.css) ...
  const arc = document.createElement('div');
  arc.className = 'rainbow-fx';
  document.body.appendChild(arc);
  setTimeout(() => arc.remove(), 2600);
  // ... plus bunte Sterne aus der Bildschirmmitte unten.
  const colors = ['#ff595e', '#ff924c', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93'];
  [0, 350].forEach((delay) => setTimeout(() => {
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
  const confetti = window.confetti;
  if (!confetti || reducedMotion()) return;
  try {
    if (kind === 'herz') glitterRain(confetti);
    else if (kind === 'funke') fireworks(confetti);
    else if (kind === 'stern') rainbow(confetti);
  } catch { /* Effekte sind nur Zugabe, nie wichtig genug für einen Fehler */ }
}
