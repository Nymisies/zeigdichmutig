// Verschickt nach JEDER Einreichung eine Bestätigungsmail an die Eltern —
// mit Hinweis auf den Zuspruch ab 1. November (Teilen-Aufruf) und, falls
// gewünscht, dem Link zum kostenlosen Kurs "Kleine Helden". Läuft im
// Hintergrund; ein Fehlschlag hier hat keinen Einfluss auf die eigentliche
// Einreichung (die steht schon vorher sicher in der Datenbank).

const RESEND_API_KEY = process.env.RESEND_API_KEY;
// Absender: Solange bei Resend keine eigene Domain verifiziert ist, liefert nur
// "onboarding@resend.dev" und das AUSSCHLIESSLICH an die Adresse des Resend-Kontos
// (an Eltern scheitert es mit 403). Sobald die Domain verifiziert ist, in Netlify
// die Umgebungsvariable MAIL_FROM setzen, z.B. "Stark in Action <hallo@mail.stark-in-action.de>".
const MAIL_FROM = process.env.MAIL_FROM || 'Stark in Action <onboarding@resend.dev>';
const REPLY_TO = process.env.MAIL_REPLY_TO || 'claas.altenhr@freenet.de';
const SITE_URL = 'https://zeigdichmutig.stark-in-action.de';
const FREEBIE_URL = 'https://zeigdichmutig.stark-in-action.de/kleine-helden'; // leitet per _redirects zu ThriveCart

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const { parent_email, child_name, wants_freebie } = payload;
  if (!parent_email) {
    return { statusCode: 400, body: 'Missing parent_email' };
  }

  if (!RESEND_API_KEY) {
    console.error('RESEND_API_KEY fehlt für send-confirmation');
    return { statusCode: 200, body: 'skipped (missing env)' };
  }

  const name = child_name || 'dein Kind';

  const freebieTextBlock = wants_freebie
    ? `\nAls Dankeschön für deine Teilnahme hier dein kostenloser Kurs "Kleine Helden":\n${FREEBIE_URL}\n`
    : '';
  const freebieHtmlBlock = wants_freebie
    ? `<p>Als Dankeschön für deine Teilnahme hier dein kostenloser Kurs <strong>"Kleine Helden"</strong>:<br><a href="${FREEBIE_URL}">${FREEBIE_URL}</a></p>`
    : '';

  const text = `Hallo,\n\nvielen Dank, dass ${name} bei "Zeig dich Mutig" mitmacht! Deine Geschichte ist bei uns angekommen.\n\nWie geht's weiter?\n- Einsendeschluss: 31. Oktober 2026\n- Ab dem 1. November kann jeder auf der Seite den Beiträgen Zuspruch schenken – ein Herz (Ich bin stolz auf dich), einen Funken (Das war mutig) oder einen Stern (Du machst mir Mut): ${SITE_URL}\n- Es gibt keine Punkte, keine Rangliste und keine Gewinner nach Stimmen. Jeder Beitrag zeigt nur das Symbol, das ihm am häufigsten geschenkt wurde.\n- Die Geschichten erscheinen im Buch "Zeig dich Mutig" (Dezember 2026), und unter allen Einsendungen werden 3 Exemplare verlost.\n- Teile den Link gerne mit Familie und Freunden, damit ${name} und alle anderen Kinder viel Zuspruch bekommen!\n${freebieTextBlock}\nWir freuen uns auf dich im November!\nDein Team von Stark in Action`;

  const html = `<p>Hallo,</p><p>vielen Dank, dass ${name} bei <strong>"Zeig dich Mutig"</strong> mitmacht! Deine Geschichte ist bei uns angekommen.</p><p><strong>Wie geht's weiter?</strong></p><ul><li>Einsendeschluss: 31. Oktober 2026</li><li>Ab dem 1. November kann jeder auf der Seite den Beiträgen Zuspruch schenken – ein Herz (Ich bin stolz auf dich), einen Funken (Das war mutig) oder einen Stern (Du machst mir Mut): <a href="${SITE_URL}">${SITE_URL}</a></li><li>Es gibt keine Punkte, keine Rangliste und keine Gewinner nach Stimmen. Jeder Beitrag zeigt nur das Symbol, das ihm am häufigsten geschenkt wurde.</li><li>Die Geschichten erscheinen im Buch "Zeig dich Mutig" (Dezember 2026), und unter allen Einsendungen werden 3 Exemplare verlost.</li><li>Teile den Link gerne mit Familie und Freunden, damit ${name} und alle anderen Kinder viel Zuspruch bekommen!</li></ul>${freebieHtmlBlock}<p>Wir freuen uns auf dich im November!<br>Dein Team von Stark in Action</p>`;

  try {
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: MAIL_FROM,
        reply_to: [REPLY_TO],
        to: [parent_email],
        subject: 'Danke für deine Teilnahme bei "Zeig dich Mutig"',
        text,
        html
      })
    });
    if (!emailRes.ok) throw new Error(`Resend-Fehler: ${emailRes.status} ${await emailRes.text()}`);
    return { statusCode: 200, body: 'ok' };
  } catch (err) {
    console.error('send-confirmation Fehler:', err);
    return { statusCode: 200, body: 'error logged' };
  }
};
