// Gemeinsame Oberfläche für "Zuspruch": die drei Arten (Herz, Funke, Stern) mit ihren Icons
// und Bedeutungen, die Symbol-Anzeige je Beitrag (ohne Zahlen) und der Gemeinschaftszähler
// (Banner + schmale Leiste am unteren Rand).

import { loadTotals } from './contest.js';
import { isMuted, setMuted, playSound } from './sounds.js';

export const KINDS = [
  { kind: 'herz',  label: 'Herz',  meaning: 'Ich bin stolz auf dich' },
  { kind: 'funke', label: 'Funke', meaning: 'Das war mutig' },
  { kind: 'stern', label: 'Stern', meaning: 'Du machst mir Mut' }
];

export function kindInfo(kind) {
  return KINDS.find((k) => k.kind === kind);
}

const ICONS = {
  herz: '<path d="M12 20.4s-7.6-4.6-7.6-10.2A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.6 2.6c0 5.6-7.6 10.2-7.6 10.2Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>',
  funke: '<path d="M12 2.5v4.2M12 17.3v4.2M2.5 12h4.2M17.3 12h4.2M5.3 5.3l3 3M15.7 15.7l3 3M18.7 5.3l-3 3M8.3 15.7l-3 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/>',
  stern: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.3 6.8 19.1l1-5.8-4.3-4.1 5.9-.8L12 3Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>'
};

export function icon(kind, size = 22) {
  return `<svg class="support-svg support-svg-${kind}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[kind]}</svg>`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Die am häufigsten geschenkte(n) Art(en) eines Beitrags — nur Symbole, keine Zahlen.
export function topChips(topReactions) {
  const kinds = (topReactions || '').split(',').map((s) => s.trim()).filter((k) => kindInfo(k));
  if (kinds.length === 0) return '';
  const names = kinds.map((k) => kindInfo(k).label).join(' und ');
  return `<span class="top-reactions" title="Am häufigsten geschenkt: ${escapeHtml(names)}" aria-label="Am häufigsten geschenkt: ${escapeHtml(names)}">${kinds
    .map((k) => `<span class="top-chip top-chip-${k}">${icon(k, 18)}<span class="top-chip-label">${kindInfo(k).label}</span></span>`)
    .join('')}</span>`;
}

// ---------- Gemeinschaftszähler ----------

// totals bleibt null, bis die echten Summen geladen sind: so erscheint nie eine erfundene "0".
const state = { totals: null, phase: 'soon', bannerEl: null, barEl: null, galleryLink: false, soundToggle: false };

function sum(t) { return t.herz + t.funke + t.stern; }

function partHtml(kind, count) {
  const k = kindInfo(kind);
  return `<div class="support-part support-part-${kind}">
    <span class="support-part-icon">${icon(kind, 30)}</span>
    <span class="support-part-text"><strong class="support-count" data-kind="${kind}">${count}×</strong> <span>${k.meaning}</span></span>
  </div>`;
}

function renderBanner() {
  const el = state.bannerEl;
  if (!el) return;
  const t = state.totals;
  if (state.phase === 'soon') {
    el.innerHTML = `
      <p class="support-banner-title">Ab dem 1. November: Zuspruch schenken</p>
      <div class="support-banner-parts">
        ${KINDS.map((k) => `<div class="support-part support-part-${k.kind}"><span class="support-part-icon">${icon(k.kind, 30)}</span><span class="support-part-text"><strong>${k.label}</strong> <span>${k.meaning}</span></span></div>`).join('')}
      </div>
      <p class="support-banner-note">Keine Punkte, keine Rangliste – jeder Beitrag zeigt nur das Symbol, das ihm am häufigsten geschenkt wurde.</p>`;
  } else {
    const ended = state.phase === 'ended';
    const cta = state.galleryLink
      ? `<div class="support-cta-wrap"><a href="galerie.html" class="support-cta">${ended ? 'Zur Galerie' : 'Zur Galerie – und Zuspruch schenken'}</a></div>`
      : '';
    // Echte Zahlen, nur insgesamt. Noch nichts geschenkt -> Bedeutung der Symbole statt Nullen.
    let stats = '';
    if (t) {
      const total = sum(t);
      const parts = total > 0
        ? `${partHtml('herz', t.herz)}${partHtml('funke', t.funke)}${partHtml('stern', t.stern)}`
        : KINDS.map((k) => `<div class="support-part support-part-${k.kind}"><span class="support-part-icon">${icon(k.kind, 30)}</span><span class="support-part-text"><strong>${k.label}</strong> <span>${k.meaning}</span></span></div>`).join('');
      const totalLine = total > 0
        ? (ended
          ? `Insgesamt wurde <span class="support-total">${total}</span> Mal Zuspruch geschenkt`
          : `Schon <span class="support-total">${total}</span> Mal wurde Zuspruch geschenkt`)
        : 'Mach den Anfang: Das erste Symbol gehört dir.';
      stats = `<div class="support-banner-stats">
        <p class="support-banner-total">${totalLine}</p>
        <div class="support-banner-parts">${parts}</div>
      </div>`;
    }
    el.innerHTML = `
      <h2 class="support-banner-title">${ended ? 'Danke für allen Zuspruch' : 'Schenk den Kindern Zuspruch'}</h2>
      <p class="support-banner-lead">${ended
        ? 'Der Zeitraum für Zuspruch ist vorbei. Die Geschichten der Kinder findest du weiter in der Galerie.'
        : 'Jede Geschichte in der Galerie zeigt einen Moment, in dem ein Kind mutig war. Zeig ihm: Ich sehe deinen Mut.'}</p>
      ${cta}
      ${stats}`;
  }
  el.classList.remove('hidden');
}

const SPEAKER_ON = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6L12.5 19V5L7.6 9.5H4Z" fill="currentColor"/><path d="M15.5 8.6a4.8 4.8 0 0 1 0 6.8M18 6.2a8.2 8.2 0 0 1 0 11.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const SPEAKER_OFF = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6L12.5 19V5L7.6 9.5H4Z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function soundToggleHtml() {
  if (!state.soundToggle) return '';
  const off = isMuted();
  const label = off ? 'Ton einschalten' : 'Ton ausschalten';
  return `<button type="button" class="sound-toggle${off ? ' is-off' : ''}" aria-label="${label}" title="${label}" aria-pressed="${off ? 'true' : 'false'}">${off ? SPEAKER_OFF : SPEAKER_ON}</button>`;
}

function renderBar() {
  const el = state.barEl;
  if (!el) return;
  const t = state.totals;
  if (state.phase !== 'open' || !t) { el.classList.add('hidden'); return; }
  el.innerHTML = `
    <span class="support-bar-title">Schon <strong>${sum(t)}</strong> Mal Zuspruch</span>
    <span class="support-bar-parts">
      <span class="support-bar-part support-part-herz" title="Ich bin stolz auf dich">${icon('herz', 18)}<strong>${t.herz}</strong></span>
      <span class="support-bar-part support-part-funke" title="Das war mutig">${icon('funke', 18)}<strong>${t.funke}</strong></span>
      <span class="support-bar-part support-part-stern" title="Du machst mir Mut">${icon('stern', 18)}<strong>${t.stern}</strong></span>
    </span>
    ${state.galleryLink ? '<a href="galerie.html" class="support-bar-link">Zuspruch schenken</a>' : ''}
    ${soundToggleHtml()}`;
  el.classList.remove('hidden');
}

function renderAll() { renderBanner(); renderBar(); }

// Hängt Banner und/oder Leiste ein, lädt die Summen und aktualisiert sie jede Minute.
// Gibt { bump(kind) } zurück, damit die Galerie den eigenen Zuspruch sofort mitzählen kann.
export function mountSupport({ phase, bannerEl = null, barEl = null, galleryLink = false, soundToggle = false }) {
  state.phase = phase;
  state.bannerEl = bannerEl;
  state.barEl = barEl;
  state.galleryLink = galleryLink;
  state.soundToggle = soundToggle;

  if (soundToggle && barEl) {
    barEl.addEventListener('click', (e) => {
      if (!e.target.closest('.sound-toggle')) return;
      setMuted(!isMuted());
      renderBar();
      if (!isMuted()) playSound('ping');
    });
  }

  renderAll();

  async function refresh() {
    if (phase === 'soon') return;
    const totals = await loadTotals();
    if (totals) { state.totals = totals; renderAll(); }
  }
  refresh();
  if (phase === 'open') setInterval(refresh, 60000);

  return {
    bump(kind) {
      if (!state.totals || !(kind in state.totals)) return;
      state.totals[kind] += 1;
      renderAll();
      document.querySelectorAll(`.support-count[data-kind="${kind}"], .support-total`).forEach((el) => {
        el.classList.remove('pop');
        void el.offsetWidth; // Animation neu starten
        el.classList.add('pop');
      });
    }
  };
}
