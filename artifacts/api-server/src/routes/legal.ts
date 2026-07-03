import { Router, type Request, type Response } from "express";

const router = Router();

const HTML_SHELL = (title: string, body: string) => `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} – FoodLoop</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #fff;
      color: #111;
      max-width: 720px;
      margin: 0 auto;
      padding: 48px 24px 80px;
      line-height: 1.7;
    }
    header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 48px;
    }
    header span {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.3px;
    }
    h1 { font-size: 28px; font-weight: 800; letter-spacing: -0.5px; margin-bottom: 8px; }
    h2 { font-size: 18px; font-weight: 700; margin: 36px 0 8px; }
    p  { margin-bottom: 12px; color: #333; }
    ul { padding-left: 20px; margin-bottom: 12px; color: #333; }
    li { margin-bottom: 6px; }
    a  { color: #111; }
    .meta { font-size: 13px; color: #888; margin-bottom: 32px; }
    footer { margin-top: 64px; font-size: 12px; color: #aaa; border-top: 1px solid #eee; padding-top: 24px; }
  </style>
</head>
<body>
  <header>
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="14" cy="14" r="13" stroke="#111" stroke-width="1.5"/>
      <circle cx="14" cy="14" r="8" stroke="#111" stroke-width="1.5"/>
      <line x1="20" y1="6" x2="20" y2="2" stroke="#111" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="20" y1="26" x2="20" y2="11" stroke="#111" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="17" y1="6" x2="17" y2="2" stroke="#111" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="23" y1="6" x2="23" y2="2" stroke="#111" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="8" y1="2" x2="8" y2="26" stroke="#111" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M5.5 2 C5.5 2 5.5 8 8 8 C10.5 8 10.5 2 10.5 2" stroke="#111" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </svg>
    <span>FoodLoop</span>
  </header>
  ${body}
  <footer>FoodLoop GmbH &nbsp;·&nbsp; Ballindamm 3, 20095 Hamburg &nbsp;·&nbsp; kontakt@foodloop.life</footer>
</body>
</html>`;

const PRIVACY_BODY = `
  <h1>Datenschutzerklärung</h1>
  <p class="meta">Stand: Juni 2025 · Version 1.0</p>

  <p>
    Der Schutz deiner persönlichen Daten ist uns ein zentrales Anliegen.
    Diese Datenschutzerklärung erläutert, welche Daten FoodLoop erhebt,
    wie sie verwendet werden und welche Rechte du hast.
  </p>

  <h2>1. Verantwortliche Stelle</h2>
  <p>
    FoodLoop GmbH<br/>
    Ballindamm 3, 20095 Hamburg<br/>
    E-Mail: datenschutz@foodloop.life
  </p>

  <h2>2. Erhobene Daten</h2>
  <p>Wir verarbeiten folgende Datenkategorien, soweit du dein Einverständnis erteilt hast:</p>
  <ul>
    <li><strong>Kontodaten</strong> – E-Mail-Adresse, Name (für Authentifizierung über Clerk)</li>
    <li><strong>Gesundheitsdaten</strong> – Schlafdauer, Herzfrequenz, Aktivitätsdaten, Ernährungsdaten (nur mit Consent-Block B)</li>
    <li><strong>Nutzungsdaten</strong> – App-Interaktionen, Score-Verlauf (anonym, nur mit Consent-Block G)</li>
    <li><strong>Gerätedaten</strong> – Betriebssystem, App-Version (für Absturzberichte, Consent-Block G)</li>
  </ul>

  <h2>3. Zweck der Verarbeitung</h2>
  <ul>
    <li>Berechnung und Darstellung des Biological Score</li>
    <li>Personalisierte Empfehlungen durch den KI-Coach (Consent-Block J)</li>
    <li>Verbesserung der App-Qualität und Fehlerbehebung</li>
    <li>Kommunikation bei Anfragen oder Support</li>
  </ul>

  <h2>4. Rechtsgrundlage</h2>
  <p>
    Die Verarbeitung erfolgt auf Basis deiner ausdrücklichen Einwilligung (Art. 6 Abs. 1 lit. a DSGVO)
    sowie, für Gesundheitsdaten, Art. 9 Abs. 2 lit. a DSGVO. Du kannst deine Einwilligung
    jederzeit im Privacy Center der App widerrufen.
  </p>

  <h2>5. Datenweitergabe</h2>
  <p>
    Wir geben deine Daten nicht ohne deine Einwilligung an Dritte weiter.
    Technische Dienstleister (Hosting, Authentifizierung) sind vertraglich zur
    Vertraulichkeit verpflichtet und handeln ausschließlich auf unsere Weisung.
  </p>

  <h2>6. Deine Rechte</h2>
  <ul>
    <li>Auskunft über gespeicherte Daten (Art. 15 DSGVO)</li>
    <li>Berichtigung unrichtiger Daten (Art. 16 DSGVO)</li>
    <li>Löschung deiner Daten (Art. 17 DSGVO) – direkt in der App unter Profil → Datenschutz</li>
    <li>Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
    <li>Datenübertragbarkeit (Art. 20 DSGVO)</li>
    <li>Widerspruch (Art. 21 DSGVO)</li>
  </ul>

  <h2>7. Datenspeicherung & Löschung</h2>
  <p>
    Gesundheitsdaten werden auf EU-Servern gespeichert und nach Löschung des Kontos
    innerhalb von 30 Tagen vollständig entfernt. Du kannst deine Daten jederzeit
    über Profil → Privacy Center → Konto löschen selbst löschen.
  </p>

  <h2>8. Cookies & Tracking</h2>
  <p>
    Die native App setzt keine Browser-Cookies. Anonymisierte Nutzungsanalysen
    erfolgen nur mit Consent-Block G und sind jederzeit abwählbar.
  </p>

  <h2>9. Kontakt</h2>
  <p>
    Bei Fragen zum Datenschutz erreichst du uns unter <a href="mailto:datenschutz@foodloop.life">datenschutz@foodloop.life</a>.
    Du hast das Recht, dich bei der zuständigen Aufsichtsbehörde zu beschweren.
  </p>
`;

const TERMS_BODY = `
  <h1>Allgemeine Nutzungsbedingungen</h1>
  <p class="meta">Stand: Juni 2025 · Version 1.0</p>

  <p>
    Diese Nutzungsbedingungen regeln die Nutzung der FoodLoop-App und der
    zugehörigen Dienste. Mit der Nutzung der App stimmst du diesen Bedingungen zu.
  </p>

  <h2>1. Anbieter</h2>
  <p>
    FoodLoop GmbH<br/>
    Ballindamm 3, 20095 Hamburg<br/>
    E-Mail: kontakt@foodloop.life
  </p>

  <h2>2. Leistungsbeschreibung</h2>
  <p>
    FoodLoop ist eine Gesundheits-App, die tägliche Metriken (Schlaf, Bewegung, Ernährung,
    mentale Gesundheit) zu einem <em>Biological Score</em> verdichtet und personalisierte
    Empfehlungen bereitstellt. Die App ersetzt keine medizinische Beratung, Diagnose oder Behandlung.
  </p>

  <h2>3. Nutzungsberechtigung</h2>
  <ul>
    <li>Mindestalter: 18 Jahre (oder 16 Jahre mit Zustimmung der Erziehungsberechtigten)</li>
    <li>Korrekte Angaben bei der Registrierung</li>
    <li>Ausschließlich persönliche, nicht-kommerzielle Nutzung (außer bei expliziter Vereinbarung)</li>
  </ul>

  <h2>4. Medizinischer Hinweis</h2>
  <p>
    FoodLoop ist kein Medizinprodukt. Der Biological Score und alle Empfehlungen
    dienen ausschließlich der allgemeinen Gesundheitsförderung und ersetzen keinen
    Arztbesuch. Bei gesundheitlichen Beschwerden wende dich an medizinisches Fachpersonal.
  </p>

  <h2>5. Deine Pflichten</h2>
  <ul>
    <li>Keine falsche oder irreführende Daten eingeben</li>
    <li>Zugangsdaten sicher verwahren und nicht weitergeben</li>
    <li>Die App nicht für rechtswidrige Zwecke nutzen</li>
    <li>Den Dienst nicht überlasten oder automatisiert abfragen</li>
  </ul>

  <h2>6. Verfügbarkeit</h2>
  <p>
    Wir sind bemüht, die App kontinuierlich verfügbar zu halten, übernehmen jedoch keine
    Garantie für unterbrechungsfreien Betrieb. Wartungsarbeiten werden nach Möglichkeit
    angekündigt.
  </p>

  <h2>7. Haftungsbeschränkung</h2>
  <p>
    FoodLoop haftet nicht für Schäden, die durch die Nutzung oder Nicht-Nutzung der
    bereitgestellten Informationen entstehen, soweit dies gesetzlich zulässig ist.
    Für Personenschäden und grobe Fahrlässigkeit gilt die gesetzliche Haftung.
  </p>

  <h2>8. Geistiges Eigentum</h2>
  <p>
    Alle Inhalte der App (Score-Engine, Design, Texte, Algorithmen) sind urheberrechtlich
    geschützt. Eine Vervielfältigung oder Weitergabe bedarf unserer schriftlichen Zustimmung.
  </p>

  <h2>9. Kündigung</h2>
  <p>
    Du kannst dein Konto jederzeit über Profil → Privacy Center → Konto löschen beenden.
    Wir können Konten bei Verstößen gegen diese Bedingungen ohne Vorankündigung sperren.
  </p>

  <h2>10. Änderungen</h2>
  <p>
    Wir behalten uns vor, diese Bedingungen anzupassen. Wesentliche Änderungen werden
    dir in der App angezeigt. Bei fortgesetzter Nutzung gelten die neuen Bedingungen als akzeptiert.
  </p>

  <h2>11. Anwendbares Recht</h2>
  <p>
    Es gilt deutsches Recht. Gerichtsstand ist Berlin, soweit gesetzlich zulässig.
  </p>

  <h2>12. Kontakt</h2>
  <p>
    Bei Fragen zu diesen Bedingungen: <a href="mailto:kontakt@foodloop.life">kontakt@foodloop.life</a>
  </p>
`;

const SUPPORT_BODY = `
  <h1>Support</h1>
  <p class="meta">Wir helfen dir gerne weiter</p>

  <p>
    Du hast eine Frage zu FoodLoop, einen Fehler gefunden oder brauchst Hilfe
    bei deinem Konto? Schreib uns – wir antworten in der Regel innerhalb von
    1–2 Werktagen.
  </p>

  <h2>Kontakt</h2>
  <p>
    E-Mail: <a href="mailto:support@foodloop.life">support@foodloop.life</a><br/>
    FoodLoop GmbH · Ballindamm 3, 20095 Hamburg
  </p>

  <h2>Häufige Fragen</h2>

  <h2>Wie funktioniert der Biological Score?</h2>
  <p>
    Dein Score wird täglich aus deinen Gesundheitsdaten (Schlaf, Herzfrequenz,
    HRV, Bewegung, Ernährung) berechnet – deterministisch, ohne Schätzungen.
    Mehr Details findest du im Score-Bereich der App unter „Warum dieser Wert?".
  </p>

  <h2>Muss ich Apple Health verbinden?</h2>
  <p>
    Nein. FoodLoop funktioniert auch ohne Apple Health – du kannst Werte manuell
    eintragen. Mit HealthKit-Zugriff aktualisiert sich dein Score automatisch.
  </p>

  <h2>Wie lösche ich mein Konto?</h2>
  <p>
    Direkt in der App unter <strong>Profil → Privacy Center → Konto löschen</strong>.
    Alle deine Daten werden dabei unwiderruflich entfernt (siehe
    <a href="/api/legal/privacy">Datenschutzerklärung</a>, Abschnitt 7).
  </p>

  <h2>Die App zeigt einen Fehler oder stürzt ab</h2>
  <p>
    Schreib uns kurz, was du gemacht hast, bevor der Fehler auftrat, sowie
    dein Gerätemodell und die iOS-Version. Screenshots helfen uns sehr.
  </p>

  <h2>Ich möchte Feedback geben oder eine Funktion vorschlagen</h2>
  <p>
    Wir freuen uns über jedes Feedback – schreib uns einfach eine E-Mail
    oder nutze die Feedback-Funktion im Profil-Tab.
  </p>
`;

router.get("/support", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.send(HTML_SHELL("Support", SUPPORT_BODY));
});

router.get("/privacy", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.send(HTML_SHELL("Datenschutzerklärung", PRIVACY_BODY));
});

router.get("/terms", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.send(HTML_SHELL("Nutzungsbedingungen", TERMS_BODY));
});

export default router;
