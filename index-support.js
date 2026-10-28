// Startseite: Gemeinschaftszähler "Schon X Mal wurde Zuspruch geschenkt" (Banner oben +
// schmale Leiste unten). Vor dem 1. November zeigt das Banner stattdessen eine Ankündigung.
import { loadSettings, supportPhase } from './contest.js';
import { mountSupport } from './support-ui.js';

const settings = await loadSettings();
mountSupport({
  phase: supportPhase(settings),
  bannerEl: document.getElementById('support-banner'),
  barEl: document.getElementById('support-bar'),
  galleryLink: true
});
