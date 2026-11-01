// Startseite: schaltet je nach Phase zwischen "Mitmachen" (data-phase="submit") und "Zuspruch"
// (data-phase="support") um und zeigt den Gemeinschaftszähler (Banner oben + schmale Leiste unten).
// Vor dem 1. November zeigt das Banner stattdessen eine Ankündigung.
import { loadSettings, submissionsPhase, supportPhase } from './contest.js';
import { mountSupport } from './support-ui.js';

const settings = await loadSettings();
document.documentElement.dataset.phase = submissionsPhase(settings) === 'closed' ? 'support' : 'submit';

mountSupport({
  phase: supportPhase(settings),
  bannerEl: document.getElementById('support-banner'),
  barEl: document.getElementById('support-bar'),
  galleryLink: true
});

// Die Leiste unten wiederholt die Zahlen des Banners: erst zeigen, wenn das Banner nicht mehr im Bild ist.
const banner = document.getElementById('support-banner');
const bar = document.getElementById('support-bar');
if (banner && bar && 'IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => bar.classList.toggle('bar-away', entry.isIntersecting)).observe(banner);
}
