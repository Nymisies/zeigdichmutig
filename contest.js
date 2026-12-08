// Gemeinsame Bausteine für Startseite und Galerie: Termine/Jahrgang aus der Datenbank
// (Tabelle contest_settings), daraus die aktuelle Phase, und die Gesamtsummen für den
// Gemeinschaftszähler. Per einfachem fetch statt über die Supabase-Bibliothek, damit es
// auch dann funktioniert, wenn die Bibliothek nicht geladen wurde.
//
// Fällt die Datenbank aus oder fehlt die Tabelle (noch), gelten die festen Termine unten —
// die Seite bleibt also bedienbar.

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const DEFAULTS = {
  edition: 2026,
  submissions_open: '2026-09-01T00:00:00+02:00',
  submissions_close: '2026-11-01T00:00:00+01:00',
  support_start: '2026-11-01T00:00:00+01:00',
  support_end: '2026-12-01T00:00:00+01:00'
};

async function rest(path) {
  // Nach 4 s aufgeben, damit die Seite bei schlechter Verbindung nicht ewig auf die Phase wartet
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    signal: AbortSignal.timeout(4000)
  });
  if (!res.ok) throw new Error(`Abfrage fehlgeschlagen: ${res.status}`);
  return res.json();
}

function normalize(raw) {
  return {
    edition: raw.edition,
    submissionsOpen: new Date(raw.submissions_open),
    submissionsClose: new Date(raw.submissions_close),
    supportStart: new Date(raw.support_start),
    supportEnd: raw.support_end ? new Date(raw.support_end) : null
  };
}

let settingsPromise = null;
export function loadSettings() {
  if (!settingsPromise) {
    settingsPromise = rest('contest_settings?select=*&id=eq.1')
      .then((rows) => normalize(rows && rows[0] ? rows[0] : DEFAULTS))
      .catch(() => normalize(DEFAULTS));
  }
  return settingsPromise;
}

// 'before' | 'open' | 'closed'
export function submissionsPhase(s, now = new Date()) {
  if (now < s.submissionsOpen) return 'before';
  if (now >= s.submissionsClose) return 'closed';
  return 'open';
}

// 'soon' | 'open' | 'ended'
export function supportPhase(s, now = new Date()) {
  if (now < s.supportStart) return 'soon';
  if (s.supportEnd && now >= s.supportEnd) return 'ended';
  return 'open';
}

// Welche Ansicht zeigt die Seite?
//   'submit'  = Mitmachen (Einsendephase läuft)
//   'support' = Zuspruch schenken (Einsendeschluss vorbei, Zuspruch noch nicht beendet)
//   'after'   = Buch ist da / nächste Runde kommt (Zuspruch beendet ODER neue Runde noch nicht gestartet)
// Für die nächste Runde genügt es, in der Tabelle contest_settings die neuen Termine einzutragen:
// Ab submissions_open schaltet die Seite von selbst wieder auf 'submit'.
export function pagePhase(s, now = new Date()) {
  const sub = submissionsPhase(s, now);
  if (sub === 'open') return 'submit';
  if (sub === 'closed' && supportPhase(s, now) !== 'ended') return 'support';
  return 'after';
}

// Letzter Tag der Einsendephase für Texte ("31. Oktober 2026"): submissions_close ist
// der Beginn des Folgetags, also einen Tag zurück.
export function lastSubmissionDay(s) {
  const d = new Date(s.submissionsClose.getTime() - 60 * 1000);
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatDay(date) {
  return date.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
}

export async function loadTotals() {
  try {
    const rows = await rest('public_support_totals?select=*');
    const r = rows && rows[0] ? rows[0] : {};
    return { herz: r.hearts || 0, funke: r.sparks || 0, stern: r.stars || 0 };
  } catch {
    return null; // Sicht gibt es noch nicht oder Netzwerkfehler -> Zähler einfach nicht zeigen
  }
}
