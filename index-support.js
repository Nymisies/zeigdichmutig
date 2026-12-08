// Startseite: schaltet je nach Phase zwischen "Mitmachen" (data-phase="submit"), "Zuspruch"
// (data-phase="support") und "Buch ist da" (data-phase="after") um und zeigt den
// Gemeinschaftszähler (Banner + schmale Leiste unten).
import { loadSettings, supportPhase, pagePhase } from './contest.js';
import { mountSupport } from './support-ui.js';

const settings = await loadSettings();
const page = pagePhase(settings);
document.documentElement.dataset.phase = page;

// Zeitlich begrenzte Hinweise (z. B. Weihnachtsangebot) nach ihrem Stichtag ausblenden
document.querySelectorAll('[data-until]').forEach((el) => {
  if (new Date() >= new Date(el.dataset.until)) el.classList.add('hidden');
});

const banner = document.getElementById('support-banner');
const bar = document.getElementById('support-bar');

// Nach dem Buchstart steht der Dank für den Zuspruch weiter unten, nicht ganz oben.
if (page === 'after') {
  document.getElementById('support-slot')?.appendChild(banner);
}

// Vor einer neuen Runde (Ansicht "after", Zuspruch noch nicht offen) gibt es nichts zu zählen.
if (page !== 'after' || supportPhase(settings) === 'ended') {
  mountSupport({ phase: supportPhase(settings), bannerEl: banner, barEl: bar, galleryLink: true });
}

// Die Leiste unten wiederholt die Zahlen des Banners: erst zeigen, wenn das Banner nicht mehr im Bild ist.
if (banner && bar && 'IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => bar.classList.toggle('bar-away', entry.isIntersecting)).observe(banner);
}

// "Weitersagen": auf dem Handy öffnet sich das Teilen-Menü, sonst wird der Link kopiert.
const shareBtn = document.getElementById('book-share-btn');
const shareFeedback = document.getElementById('book-share-feedback');
shareBtn?.addEventListener('click', async () => {
  const url = location.origin + '/';
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Zeig dich Mutig – das Buch ist da', text: 'Mutmomente von Kindern: Das Buch "Zeig dich Mutig" ist da!', url });
      return;
    }
    await navigator.clipboard.writeText(url);
    shareFeedback.textContent = 'Link kopiert – jetzt kannst du ihn verschicken.';
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    shareFeedback.textContent = 'Link zum Weitergeben: ' + url;
  }
});
