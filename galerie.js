import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { loadSettings, supportPhase, submissionsPhase, pagePhase, formatDay } from './contest.js';
import { KINDS, kindInfo, icon, topChips, mountSupport } from './support-ui.js';
import { playEffect } from './effects.js';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Die Galerie lädt die schlanke Version "web-<Dateiname>" (spart Datenvolumen bei Supabase).
// Gibt es sie nicht (z.B. bei einem ganz neuen Beitrag), springt der Browser auf das große Foto zurück.
function webSrc(url) {
  return url.replace(/\/([^/]+)$/, '/web-$1');
}
function photoAttrs(url) {
  return `src="${escapeHtml(webSrc(url))}" data-full="${escapeHtml(url)}"`;
}
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img && img.tagName === 'IMG' && img.dataset.full && img.getAttribute('src') !== img.dataset.full) {
    img.src = img.dataset.full;
  }
}, true);

const grid = document.getElementById('gallery-grid');
const intro = document.getElementById('gallery-intro');
const emptyState = document.getElementById('empty-state');
const spotlightSection = document.getElementById('spotlight');
const supportStartText = document.getElementById('support-start-text');

let settings = null;
let phase = 'soon';        // 'soon' | 'open' | 'ended'  (Zuspruch-Phase)
let totalsCtl = null;      // Gemeinschaftszähler

// ---- Merken, welchen Zuspruch dieser Browser schon geschenkt hat (nur lokal, keine Personendaten) ----
function givenKey(id) { return `zdm_support_${id}`; }
function getGiven(id) {
  try { return localStorage.getItem(givenKey(id)); } catch { return null; }
}
function markGiven(id, kind) {
  try { localStorage.setItem(givenKey(id), kind); } catch { /* ignorieren */ }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Alle Stellen auf der Seite, die den Zuspruch-Bereich eines Beitrags zeigen
// (Grid-Karte und Spotlight können denselben Beitrag zeigen).
const controls = new Map(); // entry.id -> Map<container-Element, entry>

function register(container, entry) {
  if (!controls.has(entry.id)) controls.set(entry.id, new Map());
  controls.get(entry.id).set(container, entry); // gleicher Container überschreibt sich selbst
}

function renderSupportControl(container, entry) {
  register(container, entry);

  if (phase === 'soon') {
    container.innerHTML = `<span class="support-soon">Zuspruch schenken kannst du ab dem ${settings ? formatDay(settings.supportStart).replace(/ \d{4}$/, '') : '1. November'}.</span>`;
    return;
  }
  if (phase === 'ended') {
    container.innerHTML = '';
    return;
  }

  const given = getGiven(entry.id);
  if (given && kindInfo(given)) {
    container.innerHTML = `<p class="support-done">${icon(given, 20)}<span>Danke! Dein Zuspruch kommt bei ${escapeHtml(entry.child_name)} an.</span></p>`;
    return;
  }

  container.innerHTML = `
    <p class="support-prompt">Schenk ${escapeHtml(entry.child_name)} Zuspruch – such dir eins aus:</p>
    <div class="support-buttons">
      ${KINDS.map((k) => `
        <button type="button" class="support-btn support-btn-${k.kind}" data-kind="${k.kind}" title="${k.meaning}">
          <span class="support-btn-icon">${icon(k.kind, 26)}</span>
          <span class="support-btn-label">${k.label}</span>
          <span class="support-btn-meaning">${k.meaning}</span>
        </button>`).join('')}
    </div>
    <p class="support-error hidden" role="alert"></p>`;

  container.querySelectorAll('.support-btn').forEach((btn) => {
    btn.addEventListener('click', () => giveSupport(entry, btn.dataset.kind, container));
  });
}

async function giveSupport(entry, kind, container) {
  const buttons = container.querySelectorAll('.support-btn');
  const errorEl = container.querySelector('.support-error');
  buttons.forEach((b) => { b.disabled = true; });
  errorEl.classList.add('hidden');

  const { error } = await supabase.rpc('give_support', { p_id: entry.id, p_kind: kind });
  if (error) {
    console.error(error);
    buttons.forEach((b) => { b.disabled = false; });
    errorEl.textContent = 'Das hat leider nicht geklappt. Bitte versuch es gleich noch einmal.';
    errorEl.classList.remove('hidden');
    return;
  }

  markGiven(entry.id, kind);
  playEffect(kind);
  if (totalsCtl) totalsCtl.bump(kind);
  // Alle Anzeigen dieses Beitrags (Karte + Spotlight) auf "Danke" umstellen
  // (auf einer Kopie iterieren, weil renderSupportControl sich neu registriert)
  [...(controls.get(entry.id) || new Map())].forEach(([c, e]) => {
    if (c.isConnected) renderSupportControl(c, e);
  });
}

function nameLine(entry) {
  return `<p class="gallery-name">${escapeHtml(entry.child_name)}, ${entry.child_age} Jahre${phase === 'soon' ? '' : ` ${topChips(entry.top_reactions)}`}</p>`;
}

function renderCard(entry) {
  const card = document.createElement('div');
  card.className = 'gallery-card';

  const storyShort = entry.story.length > 180 ? entry.story.slice(0, 180) + '…' : entry.story;
  const needsToggle = entry.story.length > 180;

  card.innerHTML = `
    <img ${photoAttrs(entry.image_path)} alt="${escapeHtml(entry.child_name)}" class="gallery-photo" loading="lazy">
    <div class="gallery-body">
      ${nameLine(entry)}
      <p class="gallery-story">${escapeHtml(storyShort)}</p>
      ${needsToggle ? `<button type="button" class="gallery-more">weiterlesen</button><p class="gallery-story gallery-story-full hidden">${escapeHtml(entry.story)}</p>` : ''}
      <div class="gallery-support"></div>
    </div>
  `;

  if (needsToggle) {
    const btn = card.querySelector('.gallery-more');
    const full = card.querySelector('.gallery-story-full');
    const short = card.querySelector('.gallery-story:not(.gallery-story-full)');
    btn.addEventListener('click', () => {
      full.classList.toggle('hidden');
      short.classList.toggle('hidden');
      btn.textContent = full.classList.contains('hidden') ? 'weiterlesen' : 'weniger anzeigen';
    });
  }

  renderSupportControl(card.querySelector('.gallery-support'), entry);
  return card;
}

// ============ SPOTLIGHT-KARUSSELL ============

function setupSpotlight(entries) {
  if (entries.length === 0) { spotlightSection.classList.add('hidden'); return; }

  let current = Math.floor(Math.random() * entries.length);
  const wrap = document.getElementById('spotlight-track');

  function go(delta) {
    current = (current + delta + entries.length) % entries.length;
    render();
  }

  function render() {
    const prevEntry = entries[(current - 1 + entries.length) % entries.length];
    const nextEntry = entries[(current + 1) % entries.length];
    const entry = entries[current];
    const single = entries.length === 1;

    wrap.innerHTML = `
      ${!single ? `<button type="button" class="spot-peek spot-peek-left" aria-label="Vorherige Geschichte">
        <img ${photoAttrs(prevEntry.image_path)} alt="">
      </button>` : ''}

      <div class="spot-main">
        <div class="spot-photo-wrap">
          <img ${photoAttrs(entry.image_path)} alt="${escapeHtml(entry.child_name)}" class="spot-photo">
        </div>
        <div class="spot-text">
          ${nameLine(entry)}
          <div class="spot-story">${escapeHtml(entry.story)}</div>
          <div class="gallery-support spot-support"></div>
        </div>
      </div>

      ${!single ? `<button type="button" class="spot-peek spot-peek-right" aria-label="Nächste Geschichte">
        <img ${photoAttrs(nextEntry.image_path)} alt="">
      </button>` : ''}
    `;

    renderSupportControl(wrap.querySelector('.spot-support'), entry);

    if (!single) {
      wrap.querySelector('.spot-peek-left').addEventListener('click', () => go(-1));
      wrap.querySelector('.spot-peek-right').addEventListener('click', () => go(1));
    }
  }

  render();

  if (entries.length > 1) {
    // Pfeiltasten-Navigation
    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    });

    // Ziehen/Wischen (Maus + Touch über Pointer Events)
    let startX = null;
    wrap.addEventListener('pointerdown', (e) => {
      // Klicks auf Zuspruch-Buttons sind kein Wischen
      startX = e.target.closest('.support-btn') ? null : e.clientX;
    });
    wrap.addEventListener('pointerup', (e) => {
      if (startX === null) return;
      const delta = e.clientX - startX;
      startX = null;
      if (delta > 50) go(-1);
      else if (delta < -50) go(1);
    });
    wrap.addEventListener('pointercancel', () => { startX = null; });
  }

  spotlightSection.classList.remove('hidden');
}

async function loadGallery() {
  settings = await loadSettings();
  phase = supportPhase(settings);
  if (supportStartText) {
    supportStartText.textContent = formatDay(settings.supportStart);
  }
  // "ab dem 1. November" nur vor dem Start; "Jetzt mitmachen" nur, solange noch eingereicht werden kann
  if (phase !== 'soon') document.getElementById('support-start-wrap')?.classList.add('hidden');
  if (submissionsPhase(settings) === 'open') document.getElementById('join-card')?.classList.remove('hidden');
  // Nach dem Ende der Runde zeigt die Galerie keine Beiträge mehr: Anleitung ausblenden, aufs Buch hinweisen.
  // (Die Datenbank-Sicht public_submissions liefert dann auch nichts mehr, siehe schema.sql.)
  if (pagePhase(settings) === 'after') {
    document.querySelector('.hero-banner').textContent = 'Danke für eure Mut-Geschichten!';
    intro.textContent = 'Diese Runde ist abgeschlossen. Die Geschichten der Kinder findest du jetzt im Buch. Danke an alle, die mitgemacht und Zuspruch geschenkt haben!';
    document.getElementById('support-explainer')?.classList.add('hidden');
    document.getElementById('book-card')?.classList.remove('hidden');
    return;
  }
  totalsCtl = mountSupport({
    phase,
    barEl: document.getElementById('support-bar'),
    galleryLink: false,
    soundToggle: true
  });

  const { data: all, error } = await supabase
    .from('public_submissions')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    intro.textContent = 'Die Galerie konnte gerade nicht geladen werden. Bitte versuch es später noch einmal.';
    spotlightSection.classList.add('hidden');
    return;
  }

  // Nur der aktuelle Jahrgang (ältere Runden bleiben gespeichert, erscheinen hier aber nicht mehr).
  const data = (all || []).filter((e) => e.edition == null || e.edition === settings.edition);

  if (data.length === 0) {
    intro.classList.add('hidden');
    spotlightSection.classList.add('hidden');
    emptyState.classList.remove('hidden');
    return;
  }

  setupSpotlight(data);

  // Zufällige Reihenfolge fürs Grid, damit keine Geschichte durch ihre Position bevorzugt wird.
  const shuffled = [...data].sort(() => Math.random() - 0.5);

  if (phase === 'soon') {
    intro.textContent = `${data.length} Kinder haben schon mitgemacht. Ab dem ${formatDay(settings.supportStart)} kannst du ihnen Zuspruch schenken.`;
  } else if (phase === 'open') {
    intro.textContent = `${data.length} mutige Geschichten sind dabei. Schenk den Kindern Zuspruch – ein Herz, einen Funken oder einen Stern.`;
  } else {
    intro.textContent = `${data.length} mutige Geschichten waren dabei. Danke an alle, die Zuspruch geschenkt haben!`;
  }

  shuffled.forEach((entry) => grid.appendChild(renderCard(entry)));
}

// Symbole in der Erklärung ("So funktioniert Zuspruch") einsetzen
document.querySelectorAll('.support-legend-icon').forEach((el) => {
  el.innerHTML = icon(el.dataset.kind, 26);
});

loadGallery();
