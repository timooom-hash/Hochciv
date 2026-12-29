// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* js/ui/boot.js – Start: Sprache, Menü, Verdrahtung der Knöpfe, Regeln, Laden und Speichern.
   Teil der Oberfläche; alle Skripte teilen einen globalen Gültigkeitsbereich, die
   Reihenfolge steht in index.html (die einzige Liste). */
/* ------------------------------------------------------------------ Start */
/* ---------------------------------------------------------------- Sprache
   Der feste Text aus index.html wird beim Start einmal eingesammelt (deutsche Fassung
   als Schlüssel) und beim Sprachwechsel neu gesetzt – seit v122 auch title und aria-label (die Kästchen der
   Kopfzeile sagten beim Zeigen auch englisch „Nahrung"). Dynamische Texte laufen ohnehin
   durch T(); für sie genügt ein Neuzeichnen. */
let staticText = null, staticAttr = [];
function collectStatic() {
  staticText = [];
  staticAttr = ['title', 'aria-label'].flatMap(a => [...document.querySelectorAll(`body [${a}]`)].map(el => [el, a, el.getAttribute(a)]));
  const walk = document.createTreeWalker(document.body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = n.nodeValue.trim();
    if (!t || t.length < 2) continue;
    if (n.parentNode && /SCRIPT|STYLE/.test(n.parentNode.nodeName)) continue;
    staticText.push([n, n.nodeValue]);
  }
}
function applyStaticLang() {
  if (!staticText) return;
  staticText.forEach(([n, de]) => {
    if (!n.parentNode) return;                 // inzwischen neu gezeichnet
    const roh = de.trim();
    // Schlüssel ohne Zeilenumbrüche und Einrückung – im Markup umbrochene Sätze sollen
    // im Wörterbuch als ein Satz stehen.
    const neu = T(roh.replace(/\s+/g, ' '));
    n.nodeValue = de.replace(roh, neu);
  });
  staticAttr.forEach(([el, a, de]) => el.setAttribute(a, T(de)));
}
function langRow() {
  const box = $('m-lang');
  if (!box) return;
  box.innerHTML = LANGS.map(l =>
    `<button class="lang-btn${l.k === LANG ? ' on' : ''}" data-lang="${l.k}"
       title="${l.n}" aria-label="${l.n}">${l.flag}</button>`).join('');
  box.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => switchLang(b.dataset.lang));
}
function switchLang(k) {
  if (k === LANG) return;
  setLang(k);
  document.documentElement.lang = k;
  applyStaticLang();
  langRow();
  bootTexts();
  // was gerade offen ist, neu zeichnen
  if (S && $('screen-game').classList.contains('show')) redraw();
  if ($('screen-setup').classList.contains('show')) setupScreen();
  if ($('screen-editor').classList.contains('show')) editorScreen();
  closeModal(); closeSheet();
}
/* Erstes Spiel mit drei Wegen (v92–v117) und vereinfachtes Spiel (v113–v117) sind entfallen (Anweisung
   des Autors, v118): ihre Haken gehen, ein laufender Spielstand davon auch – „Spiel fortsetzen" bietet ihn
   nicht mehr an (Rückfrage beim Autor), „Spielstand laden" nimmt ihn nicht. */
const alterModus = o => !!(o && (o.fg || o.einfach));
function alteModiAufraeumen() {
  store('hochciv.fg', null);
  store('hochciv.einfach', null);
  if (alterModus(load('hochciv.save'))) store('hochciv.save', null);
}
/* Ein gespeichertes Spiel (v102): „Spiel fortsetzen" steht oben und trägt den roten Knopf,
   sonst „Erstes Spiel". */
function menuButtons() {
  const saved = !!load('hochciv.save');
  $('m-continue').hidden = !saved;
  $('m-continue').classList.toggle('primary', saved);
  $('m-first').classList.toggle('primary', !saved);
}
/* Texte, die boot() einmalig setzt – beim Sprachwechsel dieselben Zeilen erneut. */
function bootTexts() {
  const ver = $('m-version');
  if (ver) ver.textContent = swOffline === false ? T('%s · nur online', APP_VERSION) : APP_VERSION;
}

function boot() {
  initLang();
  document.documentElement.lang = LANG;
  document.querySelectorAll('i[data-y]').forEach(el => { el.innerHTML = yIcon(+el.dataset.y); });      // Kopfzeile (v123)
  collectStatic();
  applyStaticLang();
  langRow();
  customMap = load('hochciv.map');
  loadPrefs();
  store('hochciv.yields', null);     // Wahl des Umschalters „Erträge" (v75–v86) – entfallen
  store('hochciv.opts', null);       // Module (bis v101) – stehen seit v102 direkt im Aufbau
  store('hochciv.noturn', null);     // „Hochkant drehen: aus" (bis v101) – seit v102 immer an
  alteModiAufraeumen();
  menuButtons();
  bootTexts();

  $('m-new').onclick = () => { show('screen-setup'); setupScreen(); };
  // Erstes Spiel, ganz oben im Menü: seit v118 (Anweisung des Autors) die vier Stufen (js/ui/lehrgang.js)
  $('m-first').onclick = () => lehrSeite();
  anInit();                     // Analysebrett (v115)
  forschInit();                 // Forschung sichtbar (v116)
  lehrInit();                   // Popups des Ersten Spiels (v117)
  vsInit();                     // Vorschau einer Technologie beim Zeigen und Halten (v120)
  $('m-editor').onclick = () => { show('screen-editor'); editorScreen(); };
  $('m-rules').onclick = () => rulesModal();
  // migrateState: Spielstände von vor v82 behalten ihren Techtree (S.altTree → S.oldTree)
  $('m-continue').onclick = () => { uiZuruecksetzen(); S = migrateState(load('hochciv.save')); startGameScreen(); };
  $('m-load').onclick = () => upload(txt => {
    try {
      const o = JSON.parse(txt);
      if (alterModus(o)) throw new Error('entfallen');
      uiZuruecksetzen(); S = migrateState(o); saveGame(); startGameScreen(); toast(T('Spielstand geladen'));
    } catch { toast(T('Datei nicht lesbar')); }
  });
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => show('screen-menu'));
  $('ov-close').onclick = closeModal;
  $('overlay').onclick = e => { if (e.target === $('overlay')) closeModal(); };
  $('sheet-grip').onclick = closeSheet;
  // Frisch gezeigte Blätter (v89): vor dem onclick prüfen, danach den getippten Knopf vergessen
  $('sheet').addEventListener('click', sheetCalmGuard, true);
  $('sheet').addEventListener('click', () => { sheetCalm.tapped = null; });
  $('sheet-close').onclick = closeSheet;

  $('setup-go').onclick = () => {
    const players = startPlayers();      // Zufall auflösen, dann Ziffern und Farben
    if (!players.some(p => p.kind === 'human')) return toast(T('Mindestens eine menschliche Zivilisation.'));
    const duel = setupMode === 'duell';
    const pick = setupPick();
    const startWahl = $('setup-start').value;
    const recipe = setupRecipe(pick, startWahl);
    const cfg = {
      players, duel, recipe,
      startPlayer: startWahl === 'zufall'
        ? Math.floor(Math.random() * players.length) : +startWahl,
      events: recipe.events, eventMode: recipe.eventMode,
      wonders: recipe.wonders, expCivs: recipe.expCivs,             // experimentelle (v111)
      seatOrder: platzNummern(setupMode, pick, players.length),     // Zugfolge nach Plätzen (v90)
    };
    uiZuruecksetzen();
    // Marathon: Zufallskarte, dann sehen alle Karte und Starttechnologien und draften
    if (setupMode === 'marathon') return startMarathon(cfg);
    // Plättchenkarte: erst legen alle ihr Startdreieck, dann beginnt das Spiel.
    if (isTilePick(pick)) return startPlacement(cfg);
    cfg.map = pick === 'eigene' ? customMap : MAPS[+pick];
    S = newGame(cfg);
    startGameScreen();
  };
  $('a-tech').onclick = techModal;
  $('a-found').onclick = toggleFoundMode;
  $('a-power').onclick = powerSheet;
  $('a-abil').onclick = () => abilSheet(true);
  // Welt (v102): über den Reichsnamen (▾) und die Bevölkerung – nicht mehr als Knopf der Leiste
  const zurWelt = () => { if (S && !document.body.classList.contains('blocked')) worldModal(); };
  $('hud-civ').onclick = zurWelt;
  $('hud-pop').onclick = zurWelt;
  // Oben rechts öffnet die Wissenschaft den Technologiebogen (v122) und die Macht ihr Blatt (v123, Anweisungen des
  // Autors) – wann immer der Knopf in der Leiste es tut. Der offene Bogen lässt die Kopfzeile frei (v124): Die
  // Wissenschaft schließt ihn wieder, ein Blatt kommt an seine Stelle – es läge sonst darunter.
  const wieLeiste = (knopf, fn) => () => { if (!$(knopf).disabled && !document.body.classList.contains('blocked')) fn(); };
  const statt = blatt => () => { if (bogenOffen()) closeModal(); blatt(); };
  $('hud-tech').onclick = wieLeiste('a-tech', () => bogenOffen() ? closeModal() : techModal());
  $('hud-macht').onclick = wieLeiste('a-power', statt(powerSheet));
  $('hud-feed').onclick = () => { if (!isAuto(P(S)) && !S.over && !ui.combat) statt(foodSheet)(); };
  $('a-end').onclick = endHumanTurn;
  $('g-menu').onclick = () => {
    // Läuft gerade ein Kampf-Nachspiel (v90), ist es damit vorbei – wie mit einem Tipp auf die
    // Karte. So zeigt (und exportiert) das Menü nie den halben Zugwechsel.
    if (ui.combat) endCombat();
    // Das Menü (v102): Regeln, Protokoll, die eine Vorliebe (Animationen), Export, Ende.
    // „Hochkant drehen" ist immer an, die Einstellungen sind entfallen.
    const stufe = (k, n) => `<button data-anim="${k}"${prefs.anim === k ? ' class="on"' : ''}>${n}</button>`;
    // Stadtnamen auf der Karte (v115): an/aus, gleich sichtbar
    const namen = (an, n) => `<button data-names="${an ? 1 : 0}"${prefs.names === an ? ' class="on"' : ''}>${n}</button>`;
    modal('', `<button class="btn wide" id="mm-rules">${T('Regeln & Technologien')}</button>
      <button class="btn wide" id="mm-log">${T('Protokoll')}</button>
      <div class="mm-row"><span>${T('Animationen')}</span><div class="seg" id="mm-anim">${stufe('langsam', T('Langsam'))}${stufe('schnell', T('Schnell'))}${stufe('aus', T('Keine'))}</div></div>
      <div class="mm-row"><span>${T('Stadtnamen')}</span><div class="seg" id="mm-names">${namen(true, T('An'))}${namen(false, T('Aus'))}</div></div>
      <button class="btn wide" id="mm-export">${T('Spielstand exportieren')}</button>
      <button class="btn wide" id="mm-quit">${T('Spiel beenden')}</button>`);
    $('mm-rules').onclick = rulesModal;
    $('mm-log').onclick = logModal;
    $('mm-anim').querySelectorAll('[data-anim]').forEach(b => b.onclick = () => {
      setAnim(b.dataset.anim);
      $('mm-anim').querySelectorAll('[data-anim]').forEach(x => x.classList.toggle('on', x === b));
    });
    $('mm-names').querySelectorAll('[data-names]').forEach(b => b.onclick = () => {
      setNames(b.dataset.names === '1');
      $('mm-names').querySelectorAll('[data-names]').forEach(x => x.classList.toggle('on', x === b));
      redraw();
    });
    $('mm-export').onclick = () => download(T('hochzeiv-spielstand.json'), JSON.stringify(anAktiv() ? AN.ende : S));
    $('mm-quit').onclick = () => { store('hochciv.save', null); location.reload(); };
  };
  $('ed-save').onclick = () => {
    customMap = editMap; store('hochciv.map', editMap);
    toast(T('Karte gespeichert')); show('screen-menu');
  };
  $('ed-export').onclick = () => download(T('hochzeiv-karte.json'), JSON.stringify(editMap, null, 1));
  $('ed-import').onclick = () => upload(txt => { editMap = JSON.parse(txt); drawEditor(); toast(T('Karte geladen')); });
  $('ed-reset').onclick = () => { editMap = JSON.parse(JSON.stringify(DEFAULT_MAP)); drawEditor(); };
  $('ed-size').onclick = () => {
    const r = prompt(T('Zeilen'), editMap.rows.length), c = prompt(T('Spalten'), editMap.rows[0].length);
    if (!r || !c) return;
    const R = Math.max(4, Math.min(40, +r)), C = Math.max(4, Math.min(40, +c));
    const out = [];
    for (let i = 0; i < R; i++) out.push(((editMap.rows[i] || '').padEnd(C, 'M')).slice(0, C));
    editMap.rows = out; drawEditor();
  };

  attachTaps($('map'), tapHex, kartenrandTipp);
  attachTaps($('ed-map'), edTap);
  attachTaps($('pl-map'), plTap);
  $('pl-tech').onclick = placeTechView;
  $('pl-world').onclick = placeWorldView;
  $('pl-rot').onclick = placeRotate;
  $('pl-ok').onclick = placeConfirm;
  initOrientation();
  if ('serviceWorker' in navigator) swStart();
}
/* Offline-Cache (sw.js). Übernimmt eine neue Fassung, während das Menü offen ist, lädt die
   Seite neu (v106) – so kommt sie mit dem ersten Start nach dem Upload an, nicht erst mit dem
   zweiten. Mitten im Spiel nicht: dann beim nächsten Start. `vorher`: beim allerersten Einbau
   gab es keine alte Fassung, die zu ersetzen wäre. Die Einzeldatei hat keinen Service Worker
   (build_single.py nimmt den Aufruf heraus).
   Seit v108: Ein Einbau, der nicht durchkam (Upload noch nicht fertig, App zu früh geschlossen,
   kein Netz), wird nachgeholt, sobald die App wieder sichtbar oder online ist – vom Home-Bildschirm
   bleibt sie oft tagelang offen, ein Kaltstart kommt selten. Solange kein Service Worker sie
   offline bereithält, steht im Menü „nur online" neben der Version. Als App vom Home-Bildschirm
   bittet sie, ihren Speicher behalten zu dürfen (WebKit gewährt das dort). */
let swOffline = null;   // ohne Service Worker (Einzeldatei, http) null – sonst: offline bereit?
function swStart() {
  const sw = navigator.serviceWorker, vorher = !!sw.controller;
  const stand = () => { swOffline = !!sw.controller; bootTexts(); };
  sw.addEventListener('controllerchange', () => {
    if (vorher && $('screen-menu').classList.contains('show')) return location.reload();
    stand();
  });
  const einbau = () => sw.register('sw.js').then(r => r.active && r.update()).catch(() => { });
  stand();
  einbau();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) einbau(); });
  addEventListener('online', einbau);
  const app = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (app && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
}
function startGameScreen() {
  histZiel(S);                  // diese Partie wird fürs Analysebrett aufgezeichnet (v115)
  show('screen-game');
  redraw();
  setBarHeight();
  if (isAuto(P(S))) setTimeout(runBots, 400);
  else setTimeout(humanTurnStart, 60);
}
/* Kurzregeln („Regeln & Technologien"). Die Abschnitte „Bewegung, Straßen und Eisenbahn"
   und „Kontrollzone (Schießpulver)" kamen mit v81 dazu – Wortlaut vom Autor freigegeben
   (2.10.); die Handelsrouten, vorher ein eigener Absatz, stehen jetzt im ersten davon.
   Jede Aussage dort ist an der Regelmaschine geprüft (moveCost, buildRoad, tradeRoutes,
   zocStop, arriveAt) – wer eine dieser Regeln ändert, ändert den Text mit. */
function rulesModal() {
  modal(T('Kurzregeln'), `
    <p class="sub">${T('Zugablauf')}</p>
    <ol style="font-size:14px;line-height:1.5;padding-left:20px">
      <li>${T('Einkommen aus allen Feldern rund um deine Städte plus Bevölkerung.')}</li>
      <li>${T('Macht halbiert sich (aufgerundet).')}</li>
      <li>${T('Aktionen in beliebiger Reihenfolge, beliebig oft.')}</li>
      <li>${T('Kampf: Angriff = Macht je Armee, Verteidigung = Bevölkerung + benachbarte Armeen, in der Hauptstadt doppelt. Zwei Züge in Folge stärker → Stadt erobert.')}</li>
      <li>${siegText()}</li>
    </ol>
    <p class="sub">${T('Ressourcen gelten nur für den laufenden Zug – nur Macht bleibt liegen. 2 Münzen zählen als 1 Nahrung oder 1 Wissenschaft.')}</p>
    <p class="sub">${startBonusText()}</p>
    <p class="sub">${T('Die Nahrungsproduktion darf nicht negativ werden: Wachstum wird blockiert, sobald das Einkommen dadurch unter 0 fiele – gerechnet auf dem dauerhaften Wert, ein Ereignis dieser Runde zählt dafür nicht. Gentechnik und Massenmedien heben die Grenze auf: zu Zugbeginn ernährt jede Münze drei Bevölkerung, jede Wissenschaft eine – höchstens bis zur Höhe dessen, was die Bevölkerung isst, also kein allgemeiner Umtausch. Fehlt Nahrung, kommt das vor jeder anderen Aktion. Gentechnik bringt zusätzlich Nahrung ins Einkommen: je vier Wissenschaft eine.')}</p>
    <p class="sub">${T('Spielarten')}</p>
    ${spielartenHtml()}
    <p class="sub">${T('Bewegung, Straßen und Eisenbahn')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Jede Armee hat je Zug 3 Bewegungspunkte (mit Panzerschiff 6, mit Luftwaffe 9); ein Schritt aufs Nachbarfeld kostet 1 – oder den Rest, wenn weniger übrig ist. Armeen ziehen nicht auf Städte und nicht auf andere Armeen. Eine Armee, die in einer Stadt entsteht, muss sie im selben Zug verlassen.')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Straßen (ab Rad) und Eisenbahnen (ab Eisenbahn, auch ohne Rad) baust du, indem du ein Feld antippst – auf Land, in deinem Gebiet oder auf herrenlosen Feldern, nicht auf Städten. Straße 1 Münze, Eisenbahn 2 Münzen, auf einer Straße 1.')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Ein Schritt kostet ½, wenn beide Felder mindestens eine Straße haben, und 1/10, wenn beide eine Eisenbahn haben. Ein Stadtfeld zählt als Straße bzw. Eisenbahn, sobald ein Nachbarfeld eine hat. Straßen und Eisenbahnen gehören niemandem – auch gegnerische Armeen fahren darauf.')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Handelsrouten: jede eigene Stadt außer der Hauptstadt, die über einen durchgehenden Weg mit ihr verbunden ist, bringt +%s auf alle drei Erträge – über eine reine Eisenbahn +%s. Gemischte Strecken zählen als Straße. Der Weg darf durch herrenloses und fremdes Gebiet führen; nur eine fremde Stadt unterbricht ihn.', TRADE_ROAD_BONUS, TRADE_RAIL_BONUS)} ${T('Mit Bürokratie zählt das doppelt.')}</p>
    <p class="sub">${T('Kontrollzone (Schießpulver)')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Mit Schießpulver hat jede deiner Armeen eine Kontrollzone: die sechs Felder ringsum, mit Raketentechnik auch den zweiten Ring. Mit Burgenbau gilt das auch für deine Städte.')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Eine fremde Armee, die ein Feld in einer Kontrollzone betritt, hält dort an: Ihre übrige Bewegung verfällt für diesen Zug, auch auf Straße und Eisenbahn. Durch eine Kontrollzone kommt sie also nicht hindurch – eine Straße oder Eisenbahn, die hindurchführt, ist für sie dort unterbrochen.')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Eine Armee, die ihren Zug in einer Kontrollzone beginnt, darf heraus; betritt sie dabei wieder ein Feld einer Kontrollzone, hält sie dort an. Die Luftwaffe ignoriert Kontrollzonen. Handelsrouten unterbrechen sie nicht.')}</p>
    <p class="sub">${T('Machtringe auf der Karte')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Ringe auf der Karte, ein Teilstück je Punkt: in der Farbe des Besitzers seine Verteidigung bzw. sein Machtwert, in fremder Farbe der Angriff bzw. die Flankierer. Überwiegt ein fremder Anteil, läuft die Belagerung bzw. fällt die Armee – bei Gleichstand hält der Verteidiger. Über %s Punkte nur noch als Anteil.', RING_MAX_PUNKTE)}</p>
    <p class="sub">${T('Geländeerträge je Feld')}</p>
    <table style="width:100%;font-size:13px;border-collapse:collapse">
      <tr style="color:var(--ink-soft);font-size:11px"><th align="left">${T('Feld')}</th>${[0, 1, 2].map(i => `<th>${yIcon(i)}</th>`).join('')}</tr>
      ${Object.values(TERRAIN).filter(t => !t.off).map(t => `<tr style="border-top:1px solid var(--rule)">
        <td>${t.name}</td>${t.yield.map(n => `<td align="center">${n || '·'}</td>`).join('')}</tr>`).join('')}
      <tr style="border-top:1px solid var(--rule)"><td>${T('Stadt (je Bevölkerung)')}</td>
        <td align="center">1</td><td align="center">−1</td><td align="center">1</td></tr>
    </table>
    <p style="font-size:13px;margin:6px 0 4px">${T('Ertragstechnologien nennen, was ein Feld bzw. jede Bevölkerung damit insgesamt bringt. Für dasselbe Gelände und denselben Ertrag zählt nur die beste: Mit Mathematik bringt Wald 1 Wissenschaft, mit Elektrizität 2, mit Künstlicher Intelligenz 3 – auch mit allen dreien.')}</p>
    <p class="sub">${T('Zivilisationen — je drei wählbare Fähigkeiten (Bots haben keine)')}</p>
    ${CIVS.map(civRuleHTML).join('')}
    <p class="sub">${T('Experimentelle Zivilisationen — im Aufbau zuschaltbar, nicht im Marathon')}</p>
    ${EXP_CIVS.map(civRuleHTML).join('')}
    <p class="sub">${T('Weltwunder (Erweiterung)')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Kosten 10/20/30/40 … für das 1./2./3./4. Wunder. Stufe 2 muss seltener sein als Stufe 1, Stufe 3 seltener als Stufe 2. Je Stadt zwei Wunder. Ein Wunder der Stufe 3 gewinnt zu Beginn des nächsten Zuges.')}</p>
    <p class="sub">${T('Ereignisse (Erweiterung)')}</p>
    <p style="font-size:13px;margin:4px 0">${T('Zu Rundenbeginn wird gewürfelt: Zeile, dann Spalte. Hart trifft jede Runde, leicht etwa jede zweite. Bots sind nie betroffen.')}</p>
    ${$('screen-game').classList.contains('show') ? '' : technologienHtml()}`);
}
/* Alle Technologien – nur in den Regeln aus dem Menü (v122, Anweisung des Autors): Im Spiel zeigt sie der
   Technologiebogen, mit Preis und Erklärung. */
function technologienHtml() {
  const zeile = (t, text) => `<div class="rule-tech"><span class="c">${techBase(null, t)}</span><b>${t.n}</b><i>${text}</i></div>`;
  return `<p class="sub">${T('Alle Technologien')}</p>
    <p style="font-size:12px;color:var(--ink-soft);margin:0 0 8px">${T('Kosten links, Wirkung rechts. Verfügbar wird eine Technologie erst, wenn sie ausgewürfelt ist.')}</p>` +
    FIELDS.map((fn, f) => `<p class="rule-field">${fn}</p>` + AGES.map((an, a) => `<p class="rule-age">${an}</p>` +
      // der ganze Text (v96): hier steht, was die Bürokratie mitverdoppelt, auf den Kacheln nicht
      techsIn(f, a, null).map(t => zeile(t, techEffectFull(t, null))).join('')).join('')).join('') +
    `<p class="rule-field">${T('Sieg')}</p>` + zeile(SINGULARITY, SINGULARITY.e);
}
/* Wie man gewinnt – in Kapitel 1 bis 3 des Ersten Spiels nur auf dem einen Weg, den es dort gibt (v120) */
function siegText() {
  const R = lehrRegel(S), L = victoryLabels(S);
  if (R && R.forschung) return T('Sieg: Singularität – das Spiel endet mit der laufenden Runde.');
  if (R && R.wirtschaft) return T('Sieg: mehr als %s der Weltbevölkerung, geprüft am Ende jeder Runde, wenn alle gleich oft gezogen haben.', L.base);
  if (R) return T('Sieg: gegnerische Hauptstadt – sofort.');
  return T('Sieg: Singularität · mehr als %s der Weltbevölkerung (UN %s, Theologie %s; geprüft am Ende jeder Runde, wenn alle gleich oft gezogen haben – dann endet das Spiel sofort) · gegnerische Hauptstadt · Weltwunder der Stufe 3. Außer beim Militärsieg endet das Spiel erst am Rundenende; mehrere Ansprüche entscheiden Punkte (Bevölkerung + Wunder + Technologien).',
    L.base, L.un, L.theologie);
}
// Eine Zivilisation im Regelbogen: Name, je Fähigkeit ihr Text – experimentelle (v111) mit dem
// Hinweis, wenn es sie nur mit Weltwundern gibt
function civRuleHTML(c) {
  return `<p style="font-size:13px;margin:6px 0"><b>${SYM[c.sym]} ${c.n}</b>` +
    (c.wo ? ` <span style="color:var(--ink-soft)">${T('(nur mit Weltwundern)')}</span>` : '') + '<br>' +
    c.abilities.map((a, j) => `<span style="color:var(--ink-soft)">${j === 0 ? T('Grund') : T('Alt. %s', j + 1)}:</span> ${abilEffect(Object.assign({ civ: c.k }, a), S)}`).join('<br>') +
    '</p>';
}
/* Die Spielarten in den Regeln (v102): was bis v101 als Hinweis unter dem Aufbau stand. Alle
   Zahlen kommen aus den Tabellen (VICTORY_THRESHOLDS, MARATHON_…) – kein Bruch steht hier fest. */
function spielartenHtml() {
  const zeile = (titel, text) => `<p style="font-size:13px;margin:4px 0"><b>${titel}</b> · ${text}</p>`;
  const sieg = m => T('Wirtschaftssieg über %s der Weltbevölkerung (Theologie %s, Vereinte Nationen %s).',
    victoryLabels(m).base, victoryLabels(m).theologie, victoryLabels(m).un);
  return zeile(T('Vier Reiche'), sieg('vier')) +
    zeile(T('Drei Reiche'), T('Immer die Plättchenkarte.') + ' ' + sieg('drei')) +
    zeile(T('1 gegen 1'), T('Immer die Plättchenkarte aus acht Dreiecken.') + ' ' + sieg('duell')) +
    zeile(T('Marathon'), T('Vier Reiche auf einer Zufallskarte, viermal so groß wie die Originalkarte. Technologien kosten je Zeitalter das %s-Fache, die Singularität %s; Griechenlands Rabatt und die Wissenschaftliche Methode zählen %s-fach. Der Militärsieg verlangt %s eroberte Hauptstädte; eine eroberte ist danach eine gewöhnliche Stadt, ihr altes Reich spielt ohne Hauptstadt weiter. Vor dem ersten Zug draften alle ihre Fähigkeiten: je zwei, in Schlangenreihenfolge.',
      MARATHON_TECH_FACTOR.join('/'), MARATHON_SINGULARITY, MARATHON_DISCOUNT_FACTOR, MARATHON_CAPITALS)) +
    zeile(T('Plättchenkarte'), T('Plättchenkarte: die offenen Dreiecke liegen gleich, das eigene legt jede*r selbst – Lage wählen, Hauptstadt setzen, verdeckt.').replace(/^[^:]*:\s*/, '') + ' ' +
      T('Jeder Platz wählt frei, auch zweimal dieselbe Zivilisation; Doppelte bekommen Ziffern und eine eigene Farbe. Gezogen wird in der Reihenfolge der Plätze.')) +
    zeile(T('Startdreiecke'), T('Die inneren Dreiecke liegen alle offen, die Startdreiecke außen daran: zu zweit an zwei gegenüberliegenden Kanten des Sechsecks, zu dritt an jeder zweiten, zu viert an jeder zweiten Außenkante der zehn.')) +
    zeile(T('KI'), T('Die KI spielt nach denselben Regeln wie ein Mensch: sie bezahlt alles, hat ihre Zivilisationsfähigkeit, und Ereignisse treffen sie.'));
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
function upload(cb) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json';
  i.onchange = () => { const f = i.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => cb(rd.result); rd.readAsText(f); };
  i.click();
}
boot();
