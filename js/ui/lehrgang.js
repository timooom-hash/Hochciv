// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* js/ui/lehrgang.js – Erstes Spiel (v117 als „Alternatives Tutorial", seit v118 hinter „Erstes Spiel";
   Anweisungen des Autors): die Seite mit den vier Stufen – seit v120 „Kapitel 1: …“ bis „Kapitel 4: …“ –,
   die Erklärungen als Popup und ihre Bilder. Aufbau und Karte: js/lehrgang.js, die Regeln der Stufen:
   LEHR_REGELN in js/data.js. Teil der Oberfläche; alle Skripte teilen einen globalen Gültigkeitsbereich,
   die Reihenfolge steht in index.html (die einzige Liste).

   Erklärt wird genau, was der Autor je Stufe genannt hat – jedes einmal je Partie (S.lehr.gesehen,
   gespeichert wie jede Partie: wer fortsetzt, sieht Gezeigtes nicht noch einmal), mit „OK" zu schließen.
   Stehen mehrere an, kommen sie nacheinander. Gezeigt wird nur im eigenen Zug – nicht, solange ein Zug
   oder Kampf nachgespielt wird, nicht nach dem Spielende und nicht auf dem Analysebrett.
   · Stufe 1 bis 3 beginnen mit Fenstern, die es in Animationen zeigen (js/ui/lehrkapitel.js; Stufe 3 seit v123, 1 und 2
     seit v124, Anweisungen des Autors). In Stufe 1 und 2 steht dort alles – bis v123 kamen die Erklärungen als Popups
     mit Text, zum Teil erst beim ersten Gründen, Forschen, Preis in Münzen, Wachsen und am Zugende
   · Stufe 3 danach: nach der ersten Armee Präsenz und Macht; Macht ohne Armee wird beim ersten Mal abgelehnt; nach dem
     ersten Angriff auf eine eigene Stadt die Lage, nach der ersten Flanke gegen eine eigene Armee, was geschah
   · Stufe 4: vor dem Legen Fähigkeiten, Legen und „Welt"; danach das vierte Feld
   · Stufe 2 bis 4: jede neue Technologie der Stufe beim ersten Erforschen – im Popup „Forschung
     sichtbar" (v116), das dann stehen bleibt (Rückfrage beim Autor: ein Popup): Name, die Animation als
     Bild, die Erklärung und „OK"; Rad und Eisenbahn mit einem Beispiel statt der Animation. */
const LEHR_KEY = 'hochciv.lehr';          // auf dem Gerät: { gewonnen: [Stufen, die schon gewonnen sind] }
let LEHR_RUHE_MS = 250;                    // so lange nimmt „OK" nach dem Öffnen keinen Tipp an; Tests: 0

/* ------------------------------------------------------------------ Seite und Start */
let lehrSitzung = [];                     // dieselben, falls das Gerät nichts merken kann (privater Modus)
function lehrGewonnen() {
  const o = (typeof load === 'function' && load(LEHR_KEY)) || {};
  return LEHR_STUFEN.filter(n => lehrSitzung.includes(n) || (Array.isArray(o.gewonnen) && o.gewonnen.includes(n)));
}
function lehrGewonnenMerken(stufe) {
  const alt = lehrGewonnen();
  if (!LEHR_STUFEN.includes(stufe) || alt.includes(stufe)) return;
  lehrSitzung = alt.concat(stufe);
  store(LEHR_KEY, { gewonnen: lehrSitzung });
}
// Die Namen der Stufen – wie der Autor sie genannt hat; Stufe 3 und 4 heißen wie ihr Feld
const lehrName = n => n === 1 ? T('Forschung und Expansion') : n === 2 ? T('Wachstum und Wirtschaftssieg') : FIELDS[n - 1];
const lehrTitel = n => T('Kapitel %s: %s', n, lehrName(n));
/* An der Reihe: zu Beginn Kapitel 1, jedes weitere, sobald das davor gewonnen ist (Rückfrage beim Autor:
   abgeschlossen heißt gewonnen, wie der Haken); wer eines schon gewonnen hat, für den bleibt es das. Die übrigen
   sind ausgegraut, aber spielbar (v123, Anweisung des Autors – von v120 bis v122 waren sie gesperrt). */
const lehrDran = n => n === 1 || lehrGewonnen().some(g => g === n || g === n - 1);
/* Die Seite hinter „Erstes Spiel" (seit v118 nur sie): die vier Kapitel untereinander, ohne Unterzeilen;
   gewonnene mit Haken (Rückfrage beim Autor). Wer sie schließt, steht wieder, wo er war. */
function lehrSeite() {
  const fertig = lehrGewonnen();
  modal('', `<div class="lehr-wahl">${LEHR_STUFEN.map(n =>
    `<button class="btn${lehrDran(n) ? '' : ' grau'}" data-lehr="${n}"><span>${esc(lehrTitel(n))}${fertig.includes(n) ? ' <span class="lehr-ja">✓</span>' : ''}</span></button>`).join('')}</div>`);
  $('ov-body').querySelectorAll('[data-lehr]').forEach(b => b.onclick = () => startLehr(+b.dataset.lehr));
}
/* Eine neue Partie der Stufe – von der Seite (gegen die leichte KI), mit „Nochmal spielen" und „Weiter" am
   Spielende (rematch, gameOver; `kiLevel` dort die Stufe der KI). */
function startLehr(stufe, kiLevel) {
  $('sheet').classList.remove('locked');
  closeModal(); closeSheet();
  // erst danach: Schließen fragt lehrPruefen noch mit der alten Partie – ein Popup daraus geht hier mit
  uiZuruecksetzen();
  const schnipsel = $('confetti'); if (schnipsel) schnipsel.remove();
  const cfg = lehrCfg(stufe, Math.floor(Math.random() * 2 ** 31) || 1, kiLevel || LEHR_KI);
  if (stufe === 4) return startPlacement(cfg);    // Stufe 4: legen wie auf jeder Plättchenkarte
  S = newGame(cfg);
  startGameScreen();
}

/* ------------------------------------------------------------------ Popup
   Ein Fenster über allem (auch über Technologiebogen und Blättern), darunter erreicht kein Tipp das
   Spiel. Inhalt: optional ein Titel, HTML mit Plätzen für Bilder (data-bild), „OK". Die Bilder laufen im
   Takt des Popups „Forschung sichtbar" (--warte, --wachsen, --danach); bei „Animationen: Keine" und
   reduzierter Bewegung steht gleich der Stand danach. */
const lehrL = () => ui.lehr || (ui.lehr = { queue: [], offen: null, schon: new Set(), lauf: null, seit: 0 });
// Kann dieses Popup (noch) kommen? Nicht, wenn es schon ansteht oder in dieser Partie gezeigt wurde.
function lehrWill(id) {
  return !lehrL().schon.has(id) && !(S && S.lehr && S.lehr.gesehen[id]);
}
/* it = { id, titel?, farbe?, html, bilder?: { name: (el, lauf, still) => … }, persist? (ab Werk ja), nachher? } –
   oder statt html `schritte`: ein Popup zum Blättern (js/ui/lehrfenster.js) */
function lehrPopup(it) {
  const L = lehrL();
  if (L.schon.has(it.id) || (it.persist !== false && S && S.lehr && S.lehr.gesehen[it.id])) return false;
  L.schon.add(it.id);
  L.queue.push(it);
  lehrZeigen();
  return true;
}
function lehrZeigen() {
  const L = lehrL();
  if (L.offen || !L.queue.length) return;
  const it = L.offen = L.queue.shift();
  forschSchliessen(true);                 // ein Popup „Forschung sichtbar" geht vorher zu
  vsWeg();                                // … und eine Vorschau (v120)
  const box = $('lpop'), still = forschStill() || prefs.anim === 'aus';
  forschTakt(box);
  box.querySelector('.lpop-titel').innerHTML = it.titel || '';
  reichKarte(box.querySelector('.lpop-karte'), it.farbe);
  box.classList.toggle('fenster', !!it.schritte);
  box.classList.toggle('still', still);
  if (!it.schritte) {
    const inhalt = box.querySelector('.lpop-inhalt');
    inhalt.innerHTML = it.html;
    inhalt.scrollTop = 0;
    $('lpop-ok').textContent = T('OK');
    L.lauf = { timer: [], raf: 0, seit: Date.now() };
    inhalt.querySelectorAll('[data-bild]').forEach(el => {
      const f = it.bilder && it.bilder[el.dataset.bild];
      if (f) f(el, L.lauf, still);
    });
  }
  box.dataset.lehr = it.id;
  box.classList.remove('los');
  box.hidden = false;
  if (it.schritte) lfSchritt(0);            // erst jetzt: es misst seine Sprechblase
  void box.offsetWidth;                    // Startwerte stehen, erst dann beginnen die Übergänge
  box.classList.add('los');
  L.seit = Date.now();
}
const lehrRuhe = L => !L.offen || Date.now() - L.seit < LEHR_RUHE_MS;     // ein nachlaufender Tipp der Aktion selbst
function lehrOk() {
  const L = lehrL(), it = L.offen;
  if (lehrRuhe(L)) return;
  if (it.schritte && L.schritt < it.schritte.length - 1) return lfSchritt(L.schritt + 1);
  lehrSchliessen();
}
function lehrSchliessen() {
  const L = lehrL(), it = L.offen;
  L.offen = null;
  lehrBildAus(L);
  $('lpop').hidden = true;
  if (it.persist !== false && S && S.lehr) { S.lehr.gesehen[it.id] = true; saveGame(); }
  if (it.nachher) it.nachher();
  if (L.queue.length) lehrZeigen(); else lehrPruefen();
  forschFrei();                             // kam kein weiteres, geht weiter, was darauf wartet (v120)
}
function lehrBildAus(L) {
  if (!L.lauf) return;
  L.lauf.aus = true;
  L.lauf.timer.forEach(clearTimeout);
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(L.lauf.raf);
  L.lauf = null;
}
// Neue Partie: ein offenes Popup der alten geht mit (uiZuruecksetzen, vor dem Zurücksetzen von ui)
function lehrAus() {
  if (ui && ui.lehr) lehrBildAus(ui.lehr);
  const box = typeof document !== 'undefined' && $('lpop');
  if (box) box.hidden = true;
}
function lehrInit() {
  $('lpop-ok').onclick = lehrOk;
  $('lpop-zurueck').onclick = () => { const L = lehrL(); if (!lehrRuhe(L) && L.schritt > 0) lfSchritt(L.schritt - 1); };
  $('lpop-zu').onclick = () => { if (!lehrRuhe(lehrL())) lehrSchliessen(); };
  $('hud-undo').onclick = lehrZurueck;
}

/* ------------------------------------------------------------------ Rückgängig (v123, Anweisung des Autors)
   Ein Pfeil in der Kopfzeile, links neben der Weltbevölkerung – nur im Tutorial. Jeder Tipp nimmt die letzte eigene
   Aktion zurück, auch „Zug beenden" samt dem Zug der KI danach – und so auch ein verlorenes oder gewonnenes Ende;
   gemerkt ist dafür der Spielstand vor jeder Aktion (HIST_DAVOR, js/analyse.js), solange die App offen ist. Der Zufall
   steckt im Spielstand (S.seed): Wer dasselbe noch einmal tut, bekommt dieselben Würfel. Gezeigte Erklärungen bleiben
   gezeigt. Beim allerersten Tipp auf dem Gerät sagt ein Popup, dass es das nur im Tutorial gibt; mit „OK" geht es
   dann zurück. */
const LEHR_ZURUECK_MAX = 150;
HIST_DAVOR = (X, name) => {
  // Das Zugende sind zwei Aktionen: Kampf (finishTurn) und Zugwechsel – zurück geht es vor den Kampf
  if (!X.lehr || X !== S || isAuto(P(X)) || name === 'advanceTurn') return null;
  const stand = JSON.stringify(X);
  return () => {
    const L = ui.zurueck || (ui.zurueck = []);
    L.push(stand);
    if (L.length > LEHR_ZURUECK_MAX) L.shift();
  };
};
const lehrZurueckKann = () => !!(S && S.lehr && (S.over || !isAuto(P(S))) && !anAktiv() &&
  !ui.anim && !ui.combat && !ui.botLock && ui.zurueck && ui.zurueck.length);
function lehrZurueckKnopf() {
  const b = $('hud-undo');
  b.hidden = !(S && S.lehr) || anAktiv();
  b.disabled = !lehrZurueckKann();
}
function lehrZurueck() {
  if (!lehrZurueckKann()) return;
  if (prefs.zurueck) return lehrRueckgaengig();
  lehrPopup({
    id: 'zurueck', persist: false, html: lehrP(T('Rückgängig machen geht nur im Tutorial.')),
    nachher: () => { prefs.zurueck = true; store(PREF_KEY, prefs); lehrRueckgaengig(); },
  });
}
function lehrRueckgaengig() {
  const { round, lehr } = S, blatt = ui.blatt;
  forschSchliessen(true);
  S = JSON.parse(ui.zurueck.pop());
  Object.assign(S.lehr.gesehen, lehr.gesehen);
  histZiel(S);
  // Ausgewählt ist nichts mehr, nach „Zug beenden" fragt das Spiel wieder, und der Bogen deckt Neues wieder auf
  Object.assign(ui, { army: null, confirmedEnd: false, bogen: null });
  bogenMerken(S.cur);
  if (!blatt || S.round !== round) ui.sel = null;
  redraw();
  // Das offene Blatt zeigt gleich den Stand davor; eines aus dem nächsten Zug geht zu. Der offene Bogen bleibt (v124)
  if (blatt && S.round === round) blatt(); else closeSheet();
  if (bogenOffen()) techModal();
  futterZuerst();
}

/* ------------------------------------------------------------------ Wann was kommt
   lehrPruefen läuft nach jedem Neuzeichnen, nach jedem Öffnen und Schließen eines Fensters oder Blatts
   und zu Zugbeginn; was ansteht, meldet es an. Nur im eigenen Zug einer Partie des Ersten Spiels. */
function lehrAktiv() {
  return !!(S && S.lehr && !S.over && ui && !ui.anim && !ui.combat && !ui.botLock &&
    !(typeof anAktiv === 'function' && anAktiv()) && !isAuto(P(S)) &&
    $('screen-game').classList.contains('show') && S.cur === lehrIch());
}
const lehrIch = () => S.players.findIndex(p => p.kind === 'human');
function lehrPruefen() {
  if (!lehrAktiv()) return;
  const st = S.lehr.stufe, me = S.cur;
  if (S.round === 1 && lehrWill('start' + st)) lehrPopup(LEHR_ANFANG[st]());
  if (st === 3) {
    if (armiesOf(S, me).length && lehrWill('armee3')) lehrPopup(lehrArmee3());
    const o = S.lehr.offen || {};
    if (o.angriff3 && lehrWill('angriff3')) lehrPopup(lehrAngriff3(o.angriff3));
    if (o.flanke3 && lehrWill('flanke3')) lehrPopup(lehrFlanke3(o.flanke3));
  }
}
/* Vor dem Kauf von Macht (powerSheet, js/ui/sheets.js) – bisher die einzige Aktion, die das Erste Spiel
   ablehnen kann (Stufe 3): Macht ohne Armee beim ersten Mal – außer mit Burgenbau, dann verteidigt die Macht. */
function lehrDarf(art) {
  if (art !== 'macht' || !lehrAktiv() || S.lehr.stufe !== 3) return true;
  const me = S.cur;
  if (armiesOf(S, me).length || has(S.players[me], 'burgenbau') || !lehrWill('macht3')) return true;
  lehrPopup(lehrMacht3());
  return false;
}
/* Kämpfe aus dem Zug der KI (runBots, js/ui/turns.js): der erste Angriff auf eine eigene Stadt und die
   erste Flanke gegen eine eigene Armee – vermerkt im Spielstand, gezeigt zu Beginn des eigenen Zugs. */
function lehrKaempfe(kaempfe) {
  if (!S || !S.lehr || S.lehr.stufe !== 3) return;
  const me = lehrIch(), g = S.lehr.gesehen, o = S.lehr.offen || (S.lehr.offen = {});
  for (const f of kaempfe || []) {
    if (f.gegner !== me) continue;
    if (f.art === 'stadt' && !g.angriff3 && !o.angriff3) {
      const ct = (f.snap ? f.snap.cities : S.cities).find(c => c.r === f.r && c.c === f.c);
      o.angriff3 = { pi: f.pi, nm: ct ? ct.nm : null, r: f.r, c: f.c, a: f.a, d: f.d, sieg: !!f.sieg };
    }
    if (f.art === 'flanke' && !g.flanke3 && !o.flanke3) o.flanke3 = { pi: f.pi, a: f.a, d: f.d, sieg: !!f.sieg };
  }
}
// Stufe 4: vor dem Legen (placeStep, js/ui/place.js) – einmal, die Legephase hat noch keinen Spielstand
function lehrLegen(st) {
  if (!st || st.cfg.lehr !== 4 || st.lehrGezeigt) return;
  st.lehrGezeigt = true;
  lehrPopup(lehrPlatz4());
}

/* ------------------------------------------------------------------ Neue Technologien
   Welche Technologien die Stufe neu bringt: Stufe 2 die elf aus Stufe 1 gestrichenen, Stufe 3 das
   Militärfeld, Stufe 4 das Spezialfeld (ohne Weltwunder-Technologien – die Partien haben keine). */
function lehrNeueTechs(S2) {
  const st = S2.lehr.stufe, pool = techPool(S2);
  if (st === 2) return LEHR_OHNE.slice();
  if (st === 3) return pool.filter(t => t.f === 2).map(t => t.k);
  if (st === 4) return pool.filter(t => t.f === 3).map(t => t.k);
  return [];
}
// Für mitForschung (js/ui/forschung.js): die Technologien, die noch eine Erklärung bekommen – oder null
function lehrErklaerungen(S2, pi) {
  if (!S2 || S2 !== S || !S2.lehr || !lehrAktiv() || pi !== lehrIch()) return null;
  const neu = lehrNeueTechs(S2).filter(k => lehrWill('tech:' + k));
  return neu.length ? new Set(neu) : null;
}
/* Das Popup „Forschung sichtbar" mit Erklärung: Name mit dem Punkt in der Farbe des Reichs, das Bild,
   die Erklärung. A, B: Stand davor und danach – B wird festgehalten, falls das Popup warten muss. */
function lehrTechPopups(pi, keys, A, B) {
  const B2 = Object.assign({}, B, animSnap(B)), civ = civOf(B2.players[pi]);
  for (const k of keys) {
    const t = TECH_BY_KEY[k];
    if (!t || !LEHR_TECH[k]) continue;
    lehrPopup({
      id: 'tech:' + k, titel: `<i style="background:${civ.color}"></i>${esc(t.n)}`, farbe: civ.color,
      html: `<div class="lpop-bild" data-bild="b"></div>${LEHR_TECH[k](A, B2, pi)}`,
      bilder: {
        b: (el, lauf, still) => k === 'rad' || k === 'eisenbahn' ? lehrBildStrasse(el, k === 'eisenbahn', civ)
          : forschBuehne($('lpop'), el, pi, k, A, B2, lauf, still),
      },
    });
  }
}
const lehrP = (...saetze) => saetze.map(s => `<p>${s}</p>`).join('');
// Machtverlust zu Zugbeginn in Worten: die Hälfte, ein Drittel, ein Viertel
const lehrBruch = n => ({ 2: T('die Hälfte'), 3: T('ein Drittel'), 4: T('ein Viertel'), 6: T('ein Sechstel') })[n] || '1/' + n;
const lehrKopie = k => ({
  kundschafterei: T('für das Doppelte ihrer Kosten in Münzen'), spionage: T('für ihre Kosten in Münzen'), internet: T('kostenlos'),
})[k];
/* Die Erklärungen – kurz, mit den Zahlen der Regeln (aus den Konstanten bzw. aus dem Stand davor und
   danach, so stimmen sie auch, wenn schon eine verwandte Technologie da ist). Seit v120 stehen sie auch in der
   Vorschau jeder Technologie (js/ui/vorschau.js), also vor dem Forschen: deshalb ohne „jetzt“, für alle
   Technologien – auch die der Weltwunder und die Erträge (lehrErtrag) –, und wo sich nichts ändert, sagt
   lehrSchon genau das. */
const lehrSchon = () => lehrP(T('Du hast schon etwas mindestens ebenso Gutes.'));
const lehrStatt = (neu, alt, satz) => neu === alt ? lehrSchon() : lehrP(satz);
const LEHR_TECH = {
  // Stufe 2: Forschung und Produktion
  philosophie: () => lehrP(T('Beim Würfeln um die Verfügbarkeit reicht eine 3 statt einer 4: In jedem Zeitalter, das du danach öffnest, ist jede Technologie mit 2/3 statt 1/2 Chance verfügbar.')),
  alchemie: () => lehrP(T('Wissenschaft kann Münzen bezahlen, 1 zu 1.')),
  wiss_methode: (A, B) => {
    const w = methodDiscount(B).map(n => n * discountFactor(B));
    return lehrP(forschungssiegAn(B)
      ? T('Jede Technologie kostet weniger: %s in der Antike, %s im Mittelalter, %s in der Industrialisierung, %s in der Moderne und %s bei der Singularität.', ...w)
      : T('Jede Technologie kostet weniger: %s in der Antike, %s im Mittelalter, %s in der Industrialisierung und %s in der Moderne.', ...w));
  },
  computertechnik: (A, B, pi) => {
    const nach = rates(B, pi).coinsToSci, vor = rates(A, pi).coinsToSci;
    return lehrStatt(nach, vor, T('Münzen bezahlen Wissenschaft %s zu 1 statt %s zu 1.', nach, vor));
  },
  gentechnik: () => lehrP(T('Je %s Wissenschaft deines Einkommens bringen zusätzlich 1 Nahrung. Und zu Zugbeginn kann Wissenschaft deine Bevölkerung ernähren, 1 zu 1 – Wachstum endet dann nicht mehr bei 0 Nahrung.', GENE_SCI_PER_FOOD)),
  rad: () => lehrP(T('Tippe auf ein Feld zwischen deinen Städten und baue dort für 1 Münze eine Straße. Verbindet eine durchgehende Straße eine Stadt mit deiner Hauptstadt, bringt diese Handelsroute jeden Zug +%s Wissenschaft, Nahrung und Münzen.', TRADE_ROAD_BONUS)),
  keramik: () => lehrP(T('Jede Stadt kann einmal mehr je Zug wachsen.')),
  gilden: (A, B, pi) => {
    const nach = rates(B, pi).coinsToFood, vor = rates(A, pi).coinsToFood;
    return lehrStatt(nach, vor, T('Münzen bezahlen Nahrung %s zu 1 statt %s zu 1.', nach, vor));
  },
  dampfmaschine: () => lehrP(T('Jede Stadt kann einmal mehr je Zug wachsen – kostenlos.')),
  eisenbahn: () => lehrP(T('Eisenbahnen baust du wie Straßen, für 2 Münzen (auf einer Straße für 1). Verbindet eine durchgehende Eisenbahn eine Stadt mit deiner Hauptstadt, bringt diese Handelsroute jeden Zug +%s statt +%s Wissenschaft, Nahrung und Münzen.', TRADE_RAIL_BONUS, TRADE_ROAD_BONUS)),
  verbundwerkstoffe: () => lehrP(T('Wachsen kostet keine Münzen mehr, und jede Stadt kann einmal mehr je Zug wachsen.')),
  // Stufe 3: Militär
  taktik: () => lehrP(T('Zum Flankieren brauchst du keine gegenüberliegenden Seiten mehr: Zwei beliebige deiner Armeen neben einer gegnerischen Armee genügen.')),
  eisenverarbeitung: (A, B, pi) => lehrMachtVerlust(A, B, pi),
  belagerung: () => lehrP(T('Jede deiner Armeen greift Städte mit %s mehr an.', SIEGE_BONUS)),
  stadtmauern: () => lehrP(T('Jede deiner Städte verteidigt mit %s mehr – deine Hauptstadt mit %s.', 5, 5 * CAPITAL_DEFENSE_FACTOR)),
  burgenbau: () => lehrP(T('In jeder deiner Städte steht eine unbewegliche Armee: Sie zählt deine Macht zur Verteidigung der Stadt und flankiert gegnerische Armeen neben ihr mit.')),
  stahl: (A, B, pi) => lehrMachtPreis(A, B, pi),
  gewehre: (A, B, pi) => lehrMachtVerlust(A, B, pi),
  schiesspulver: () => lehrP(T('Deine Armeen haben eine Kontrollzone: Eine gegnerische Armee, die ein Feld daneben betritt, muss dort für diesen Zug anhalten.')),
  panzerschiff: (A, B, pi) => {
    const nach = moveAllowance(B, pi), vor = moveAllowance(A, pi);
    return lehrStatt(nach, vor, T('Deine Armeen ziehen %s statt %s Felder weit – auch auf das und über das Meer.', nach, vor));
  },
  dynamit: () => lehrP(T('Deine Armeen greifen Städte mit doppelter Stärke an.')),
  panzer: (A, B, pi) => lehrMachtPreis(A, B, pi),
  maschinengewehr: () => lehrP(T('Deine Städte verteidigen mit %s mehr je Bevölkerung.', MG_DEFENSE)),
  luftwaffe: (A, B, pi) => lehrP(T('Deine Armeen ziehen %s Felder weit und überfliegen alle Hindernisse – auch gegnerische Armeen und Städte; nur anhalten dürfen sie dort nicht.', moveAllowance(B, pi))),
  raketentechnik: () => lehrP(T('Deine Armeen reichen zwei Ringe weit: Sie greifen an, verteidigen und flankieren aus bis zu 2 Feldern Entfernung.')),
  atomwaffen: () => lehrP(T('Einmal je Runde kannst du auf ein beliebiges Feld tippen und einen Atomschlag auslösen: Alle Armeen darauf und ringsum werden zerstört – auch deine.')),
  // Stufe 4: Spezial
  navigation: () => lehrP(T('Deine Armeen können übers Meer ziehen (anhalten dürfen sie dort nicht), und neue Städte lassen sich übers Meer erreichen.')),
  demokratie: (A, B, pi) => lehrArmeeKosten(A, B, pi),
  nationalismus: (A, B, pi) => lehrArmeeKosten(A, B, pi),
  sklaverei: () => lehrP(T('Jede Stadt mit mindestens 2 Bevölkerung kann einmal je Zug 1 Bevölkerung für %s Münzen opfern (Stadt antippen). Mit deiner ersten Technologie der Moderne ist damit Schluss.', SLAVERY_COINS)),
  rittertum: (A, B, pi) => lehrEroberung(A, B, pi),
  militaergericht: (A, B, pi) => lehrEroberung(A, B, pi),
  kundschafterei: () => lehrP(T('Einmal je Runde kannst du eine Technologie kopieren, die ein anderes Reich hat – %s (unter „Fähigkeiten“).', lehrKopie('kundschafterei'))),
  spionage: () => lehrP(T('Einmal je Runde kannst du eine Technologie kopieren, die ein anderes Reich hat – %s (unter „Fähigkeiten“).', lehrKopie('spionage'))),
  internet: () => lehrP(T('Einmal je Runde kannst du eine Technologie kopieren, die ein anderes Reich hat – %s (unter „Fähigkeiten“).', lehrKopie('internet'))),
  buerokratie: () => lehrP(T('Deine Hauptstadt bringt das Doppelte – samt Umland, Handelsrouten, Ökologie, Gentechnik und beanspruchten Feldern.')),
  kartografie: () => lehrP(T('Neue Städte kosten nichts mehr für die Entfernung zur Hauptstadt.')),
  theologie: (A, B, pi) => lehrSchwelle(A, B, pi),
  un: (A, B, pi) => lehrSchwelle(A, B, pi),
  kolonialismus: () => lehrP(T('%s-mal je Runde kannst du ein herrenloses Feld kostenlos beanspruchen (antippen): Es bringt dir dann seinen Ertrag, und dort darfst du auch ohne Weg gründen.', COLONY_CLAIMS)),
  massenmedien: () => lehrP(T('Zu Beginn deines Zugs können Münzen deine Bevölkerung ernähren: 1 Münze ernährt %s. Wachstum endet dann nicht mehr bei 0 Nahrung.', FEED_COIN_RATE)),
  oekologie: () => lehrP(T('Je 2 Bevölkerung in deinem ganzen Reich bringen +1 Wissenschaft, Nahrung und Münzen.')),
  // mit Weltwundern (nie im Ersten Spiel) und die Singularität
  wallfahrt: () => lehrP(T('Jedes deiner Weltwunder bringt jeden Zug +%s Wissenschaft, Nahrung und Münzen.', 3)),
  baukraene: (A, B, pi) => lehrP(T('Weltwunder kosten dich weniger: das nächste %s statt %s Münzen.', wonderCost(B, pi), wonderCost(A, pi))),
  militaerlogistik: () => lehrP(T('Deine Armeen ziehen je eigenem Weltwunder 1 Feld weiter.')),
  raumfahrt: () => lehrP(T('Jedes Weltwunder, das du baust, bringt dir eine kostenlose Technologie – aus einem Zeitalter, das in ihrem Feld schon offen ist.')),
  singularitaet: () => lehrP(T('Erforschbar, sobald du in jedem Feld eine Technologie der Moderne hast. Damit gewinnst du am Ende der laufenden Runde.')),
};
/* Die Ertragstechnologien (Kapitel 1 erklärt sie an einem Beispiel): was ein Feld der Geländeart bzw. eine
   Bevölkerung danach bringt, gerechnet wie das Spiel – mit „statt“, wo es davor schon etwas war. */
const LEHR_ERTRAG = {
  G: w => T('Jedes Grasland um deine Städte bringt %s.', w), W: w => T('Jeder Wald um deine Städte bringt %s.', w),
  B: w => T('Jedes Gebirge um deine Städte bringt %s.', w), F: w => T('Jeder Fluss um deine Städte bringt %s.', w),
  M: w => T('Jedes Meerfeld um deine Städte bringt %s.', w), pop: w => T('Jede Bevölkerung bringt %s.', w),
};
function lehrErtrag(A, B, pi, k) {
  const on = YIELD_TECHS[k].on, ertrag = S2 => on === 'pop' ? cityPopYield(S2, pi) : tileYield(S2, pi, on);
  const vor = ertrag(A), nach = ertrag(B), teile = [];
  nach.forEach((n, i) => {
    if (n === vor[i]) return;
    const w = vor[i] > 0 ? T('%s statt %s', n, vor[i]) : String(n);
    teile.push(i === 0 ? T('%s Wissenschaft', w) : i === 1 ? T('%s Nahrung', w) : n === 1 ? T('%s Münze', w) : T('%s Münzen', w));
  });
  return teile.length ? lehrP(LEHR_ERTRAG[on](teile.join(T(' und ')))) : lehrSchon();
}
const lehrTechText = (k, A, B, pi) => (LEHR_TECH[k] || lehrErtrag)(A, B, pi, k);
function lehrMachtVerlust(A, B, pi) {
  const nach = powerDecay(B.players[pi]), vor = powerDecay(A.players[pi]);
  return lehrStatt(nach, vor, T('Zu Beginn deines Zugs verlierst du nur noch %s deiner Macht statt %s.', lehrBruch(nach), lehrBruch(vor)));
}
function lehrMachtPreis(A, B, pi) {
  const nach = powerPrice(B, pi), vor = powerPrice(A, pi);
  return lehrStatt(nach, vor, T('Macht kostet %s statt %s Münzen.', nach, vor));
}
function lehrArmeeKosten(A, B, pi) {
  const nach = armyCostPer(B.players[pi]), vor = armyCostPer(A.players[pi]);
  return lehrStatt(nach, vor, T('Armeen kosten %s statt %s Münzen je Armee – deine nächste %s statt %s.', nach, vor, armyCost(B, pi), armyCost(A, pi)));
}
function lehrEroberung(A, B, pi) {
  const n = p => techZahl(p, 'eroberungsVerlust', CONQUEST_LOSS, Math.min);
  const vor = n(A.players[pi]), nach = n(B.players[pi]);
  return lehrStatt(nach, vor, nach <= 0 ? T('Eine eroberte Stadt verliert keine Bevölkerung mehr.')
    : T('Eine eroberte Stadt verliert nur %s statt %s Bevölkerung.', nach, vor));
}
function lehrSchwelle(A, B, pi) {
  const nach = victoryOption(B, B.players[pi]).label, vor = victoryOption(A, A.players[pi]).label;
  return lehrStatt(nach, vor, T('Für den Wirtschaftssieg reicht mehr als %s der Weltbevölkerung statt %s.', nach, vor));
}

/* ------------------------------------------------------------------ Die Popups der Stufen */
const lehrIchCiv = () => civOf(S.players[lehrIch()]);
const lehrErCiv = () => civOf(S.players.find(p => p.kind !== 'human' && p.kind !== 'barbar') || S.players[1]);
const LEHR_ANFANG = {
  // Kapitel 1 bis 3: Fenster mit Animationen (js/ui/lehrkapitel.js) – Kapitel 3 seit v123, Kapitel 1 und 2 seit v124
  1: () => ({ id: 'start1', schritte: lehrFenster1() }),
  2: () => ({ id: 'start2', schritte: lehrFenster2() }),
  3: () => ({ id: 'start3', schritte: lehrFenster3() }),
  4: () => ({
    id: 'start4', html: lehrP(T('Der Technologiebogen hat jetzt sein viertes und letztes Feld: %s. Darin stecken viele Sonderwirkungen – billigere Armeen, eine niedrigere Schwelle für den Wirtschaftssieg, weniger Verlust beim Erobern, Spionage und mehr.', FIELDS[3])),
  }),
};
function lehrArmee3() {
  const me = lehrIch();
  return {
    id: 'armee3', html: lehrP(
      T('Diese Armee ist deine militärische Präsenz auf der Karte. Eigene Stärke hat sie nicht: Sie kämpft mit deiner Macht ⚔︎ – im Moment %s.', powerOf(S, me)),
      T('Macht kaufst du mit Münzen unter „Macht“, %s Münzen je Punkt. Zu Beginn jedes deiner Züge verlierst du %s davon.', powerPrice(S, me), lehrBruch(powerDecay(S.players[me])))),
  };
}
const lehrMacht3 = () => ({ id: 'macht3', html: lehrP(T('Macht wirkt nur über Armeen – ohne Armee bringt sie nichts. Baue zuerst eine Armee in einer deiner Städte.')) });
function lehrAngriff3(f) {
  const er = civOf(S.players[f.pi]).n, stadt = esc(cityNameIn(LANG, f.nm) || T('Stadt auf %s/%s', f.r, f.c));
  return {
    id: 'angriff3', nachher: () => { delete S.lehr.offen.angriff3; saveGame(); },
    html: lehrP(f.sieg
      ? T('%s greift %s an: Angriff %s gegen Verteidigung %s. Ist %s im nächsten Zug wieder stärker, fällt die Stadt.', esc(er), `<b>${stadt}</b>`, f.a, f.d, esc(er))
      : T('%s hat %s angegriffen: Angriff %s gegen Verteidigung %s – deine Verteidigung hat gehalten. Zwei Siege in Folge nähmen die Stadt aber ein.', esc(er), `<b>${stadt}</b>`, f.a, f.d),
    T('So wehrst du dich: Zieh Armeen neben die Stadt und kaufe Macht – jede Armee daneben zählt deine Macht zur Verteidigung. Oder flankiere den Angreifer und zerstöre ihn.')),
  };
}
function lehrFlanke3(f) {
  const er = esc(civOf(S.players[f.pi]).n);
  return {
    id: 'flanke3', nachher: () => { delete S.lehr.offen.flanke3; saveGame(); },
    html: lehrP(T('%s hat deine Armee flankiert – von zwei Seiten zugleich.', er),
      f.sieg ? T('Die Macht von %s (%s) war größer als deine (%s), deshalb ist deine Armee zerstört.', er, f.a, f.d)
        : T('Deine Macht (%s) war mindestens so groß wie die von %s (%s), deshalb hat deine Armee gehalten.', f.d, er, f.a)),
  };
}
function lehrPlatz4() {
  const a = abilById('england:kuestenstaedte');
  return {
    id: 'platz4', persist: false, html: lehrP(
      T('Jede Zivilisation hat eine Fähigkeit. Du spielst England mit %s: Jede Stadt am Meer bringt +%s Wissenschaft, Nahrung und Münzen.', `<b>${esc(a.n)}</b>`, SEA_CITY_BONUS),
      T('Vor der Partie legst du dein Startplättchen: „%s“ wechselt seine Lage, ein Tipp auf ein markiertes Feld setzt deine Hauptstadt. Mit %s lohnt sich eine Hauptstadt am Meer.', T('Drehen'), esc(a.n)),
      T('Die Fähigkeiten aller Reiche siehst du unter „%s“ – hier unten und im Spiel über den Namen deines Reichs oben links.', T('Welt'))),
  };
}

/* ------------------------------------------------------------------ Bild
   SVG 240 × 104 wie die Bühne von „Forschung sichtbar" (fx…, js/ui/forschung.js), in den Farben der Karte. */
/* Straße bzw. Eisenbahn an einem Beispiel: deine Hauptstadt, zwei Felder Weg, eine Stadt – der Weg zieht
   sich Feld für Feld (gezeichnet wie auf der Karte: Straße durchgezogen, Eisenbahn gestrichelt), darunter
   der Preis je Feld, dann an der verbundenen Stadt, was die Handelsroute bringt. */
function lehrBildStrasse(el, bahn, civ) {
  const svg = fxBuehne(el), y = 62, s = 0.95;
  const xs = fxReihe(svg, ['G', 'G', 'G', 'G'], s, y);
  for (let i = 0; i < 3; i++) {
    const verzug = fxSpaeter(i * 160);
    if (bahn) fxG(svg, 0, 0, 'fx-auf', verzug).appendChild(svgEl('line', {
      x1: xs[i], y1: y, x2: xs[i + 1], y2: y, stroke: '#5b4a33', 'stroke-width': 3, 'stroke-dasharray': '6 4',
    }));
    else svg.appendChild(svgEl('line', {
      x1: xs[i], y1: y, x2: xs[i + 1], y2: y, stroke: '#5b4a33', 'stroke-width': 2.4, pathLength: 100, class: 'fx-zieh', style: verzug,
    }));
  }
  fxStadt(svg, xs[0], y, civ, 1, true, 0.85);
  fxStadt(svg, xs[3], y, civ, 1, false, 0.85);
  [xs[1], xs[2]].forEach((x, i) => fxWert(fxG(svg, x, y + 36, 'fx-auf', fxSpaeter(i * 160)), 0, 0, bahn ? 2 : 1, 2, { gr: 12 }));
  const n = '+' + (bahn ? TRADE_RAIL_BONUS : TRADE_ROAD_BONUS);
  [0, 1, 2].forEach(j => fxChip(fxG(svg, xs[3] + (j - 1) * 23, y - 42, 'fx-spaet', `animation-delay:calc(var(--danach) + ${j * 80}ms)`), 0, 0, j, n, 9));
}
