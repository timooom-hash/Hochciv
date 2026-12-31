// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* Führt die echte Oberfläche in jsdom aus: Aufbau → Spielzug → Forschen →
   Kartenwechsel → Bot-Züge. Fängt Referenz- und Laufzeitfehler ab. */
const { JSDOM } = require('jsdom');
const fs = require('fs');

const dom = new JSDOM(fs.readFileSync(__dirname + '/index.html', 'utf8'), {
  runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/',
});
const { window } = dom;
// jsdom kennt kein SVG-Layout – die drei benötigten Methoden nachrüsten
const SVG = window.SVGElement.prototype;
SVG.createSVGPoint = function () {
  return { x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } };
};
SVG.getScreenCTM = function () { return { a: 1, d: 1, inverse: () => ({}) }; };
window.Element.prototype.getBoundingClientRect = () => ({ width: 800, height: 600, left: 0, top: 0 });
// … und keine Layouthöhe: die Leisten (setBarHeight, seit v103 über offsetHeight) bekommen dieselbe
Object.defineProperty(window.HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return 600; } });
window.Element.prototype.setPointerCapture = () => { };
window.URL.createObjectURL = () => 'blob:x';
window.URL.revokeObjectURL = () => { };
// Derselbe Zufall in jedem Lauf (v102): Math.random des Fensters mit festem Startwert – ein roter
// Schritt ist dann bei jedem Lauf rot, nicht nur manchmal. SMOKE_SEED=… probiert einen anderen.
window.eval(`(() => { let a = ${+process.env.SMOKE_SEED || 102}; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })()`);

/* Wissenschaft, Nahrung und Münzen sind seit v123 gezeichnet (yIcon in js/ui/map.js, fxWert in js/ui/forschung.js, beide
   mit `data-y`); als Text gelesen wären sie leer. Hier liest sich jedes wieder wie das frühere Emoji – so bleiben Preise und Erträge in den
   Prüfungen lesbar, und ein falsches Zeichen fällt auf. `alsText`: dasselbe für eine Zeichenkette mit HTML. */
const ZEICHEN = ['🔬', '🌾', '🪙'];
const rohText = Object.getOwnPropertyDescriptor(window.Node.prototype, 'textContent');
Object.defineProperty(window.Node.prototype, 'textContent', { configurable: true, set: rohText.set, get() {
  if (this.nodeType !== 1 || !(this.matches('[data-y]') || this.querySelector('[data-y]'))) return rohText.get.call(this);
  if (this.matches('[data-y]')) return ZEICHEN[this.dataset.y];
  const k = this.cloneNode(true);
  k.querySelectorAll('[data-y]').forEach(z => z.replaceWith(ZEICHEN[z.dataset.y]));
  return rohText.get.call(k);
} });
const alsText = html => { const d = window.document.createElement('div'); d.innerHTML = html; return d.textContent; };

const errors = [];
window.addEventListener('error', e => errors.push(e.message));
// Im Browser teilen sich <script>-Tags den globalen Gültigkeitsbereich; eval nicht.
// Deshalb alles zusammen auswerten und einen Zugriffspunkt für den Test anhängen.
// Die eine Skriptliste (v102): die <script>-Tags in index.html, in ihrer Reihenfolge
const src = [...fs.readFileSync(__dirname + '/index.html', 'utf8').matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1])
  .map(f => fs.readFileSync(__dirname + '/' + f, 'utf8')).join('\n');
window.eval(src + '\n;window.__get = n => eval(n); window.__set = (n, v) => eval(n + "=v");');
const G = n => window.__get(n);
const CIV_BY_KEY_TEST = k => G('CIV_BY_KEY')[k];
const CIVS_TEST = () => G('CIVS');
const SET = (n, v) => window.__set(n, v);
// Züge ohne Eingabe: Bots und KI (beide laufen über das Blatt mit „Weiter“)
const AUTO = p => p.kind === 'bot' || p.kind === 'ki';
// Ebenso das Nachspielen der Kämpfe am Zugende (v90): ohne Wartezeit läuft der Zugwechsel
// wie bisher synchron durch. Der Schritt „v90" schaltet es eigens ein.
SET('COMBAT_MS', 0);
/* Züge von KI und Bots (v94): ab Werk nachgespielt, ohne Blatt. Die älteren Schritte prüfen das
   Blatt mit „Weiter" – sie laufen mit Animationen „Keine" (wie bis v93); die Schritte „v94: …"
   und „v95: …" schalten die Animationen eigens ein (ANIM_MS 0: sofort durch, sonst Szene für
   Szene). */
SET('ANIM_MS', 0);
G('prefs').anim = 'aus';

const $ = id => window.document.getElementById(id);
/* Zug beenden wie ein Mensch (v109): Bleibt etwas ungenutzt, fragt das Spiel einmal je Zug nach –
   bestätigt wird mit „Zug beenden" im Fenster. Sonst endet der Zug gleich beim ersten Tipp. */
const zugEnde = () => {
  $('a-end').onclick();
  if ($('overlay').classList.contains('show') && $('end-ok')) $('end-ok').onclick();
};
/* Ausgabe (v102): grün nur eine Zeile („smoke  185 passed"), rot jede FAIL-Zeile; der Rest nur
   mit `node smoke.js --verbose`. */
const VERBOSE = process.argv.includes('--verbose') || process.argv.includes('-v');
const say = console.log;
if (!VERBOSE) console.log = (...a) => { const z = a.join(' '); if (z.startsWith('FAIL')) say(z); };
let passed = 0;
const step = (label, fn) => {
  try { fn(); passed++; console.log('  ok  ' + label); }
  catch (e) { errors.push(label + ': ' + e.message); console.log('FAIL ' + label + ': ' + e.message); }
};

/* Die Regeln, wie sie das Hauptmenü zeigt (v122): nur dort mit der Liste aller Technologien – im Spiel zeigt sie der
   Bogen. `lesen` läuft bei offenem Fenster; danach steht wieder der Bildschirm von vorher. */
const regelnImMenue = lesen => {
  const schirm = window.document.querySelector('.screen.show').id;
  G('show')('screen-menu'); $('m-rules').onclick();
  try { return lesen(); } finally { G('closeModal')(); G('show')(schirm); }
};

step('Menü gerendert', () => { if (!$('m-new')) throw new Error('kein Startknopf'); });
step('Aufbaubildschirm', () => { $('m-new').onclick(); if (!$('setup-list').children.length) throw new Error('leer'); });
step('Bots einstellen', () => {
  [1, 2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
});
step('Kartenauswahl vorhanden', () => {
  const n = $('setup-map').options.length;
  if (n < 2) throw new Error('nur ' + n + ' Karte(n) wählbar');
  console.log('       ' + [...$('setup-map').options].map(o => o.text).join(' · '));
});
step('Schwierigkeit ist global (ein Dropdown)', () => {
  const sel = $('setup-diff');
  if (!sel || sel.options.length < 3) throw new Error('kein globales Schwierigkeit-Dropdown');
  if ($('setup-list').querySelector('[data-diff]')) throw new Error('noch Pro-Bot-Schwierigkeit vorhanden');
  console.log('       ' + [...sel.options].map(o => o.text).join(' · '));
});
step('Kartenmenü: feste Karten und Plättchenkarte, kein Rastergenerator mehr', () => {
  const opts = [...$('setup-map').options].map(o => o.value);
  if (!opts.includes('plaettchen')) throw new Error('keine Plättchenkarte im Kartenmenü');
  if (opts.includes('zufall')) throw new Error('die alte Rasterkarte steht noch im Menü');
  if (!opts.includes('0')) throw new Error('die Originalkarte fehlt');
  console.log('       ' + [...$('setup-map').options].map(o => o.text).join(' · '));
});
step('1-gegen-1-Modus im Aufbau', () => {
  $('setup-mode').querySelector('[data-mode=duell]').onclick();
  const slots = [...$('setup-list').children];
  if (slots.length !== 2) throw new Error('nicht zwei Plätze, sondern ' + slots.length);
  // Im Duell gibt es nur die Plättchenkarte – die festen Karten haben vier Startsterne.
  // Bei nur einer Möglichkeit bleibt die Kartenzeile weg.
  const karten = [...$('setup-map').options].map(o => o.value);
  if (karten.join() !== 'plaettchen') throw new Error('Kartenauswahl im Duell: ' + karten.join(','));
  if (!$('setup-map-row').hidden) throw new Error('Kartenzeile im Duell nicht versteckt');
  if (!$('setup-map').disabled) throw new Error('Kartenauswahl im Duell nicht abgeschaltet');
  const picks = slots.map(x => x.querySelector('[data-civpick]'));
  // vier Zivilisationen plus „Zufall"
  if (picks.some(p => !p) || picks[0].options.length !== 5)
    throw new Error('Zivilisationsliste hat ' + (picks[0] ? picks[0].options.length : 0) + ' Einträge');
  if ([...picks[0].options].pop().value !== 'zufall') throw new Error('kein Zufall in der Liste');
  /* Dieselbe Zivilisation zweimal: im Duell liegt immer die Plättchenkarte, und dort wählt
     jeder Platz frei (Doppelte bekommen Ziffern und eine eigene Farbe). Bis v98 löste der Aufbau
     die Doppelung im Duell trotzdem auf – obwohl der Hinweis darunter das Gegenteil sagte und
     „Nochmal spielen“ Doppelte zuließ; seit v99 gilt die Regel der Plättchenkarte auch hier. */
  const vorher = slots.map(x => x.dataset.civ);
  picks[0].value = vorher[1]; picks[0].onchange();
  const now = [...$('setup-list').children].map(x => x.dataset.civ);
  if (now[0] !== now[1]) throw new Error('im Duell keine Doppelten: ' + now.join(','));
  const zurueck = $('setup-list').children[0].querySelector('[data-civpick]');
  zurueck.value = vorher[0]; zurueck.onchange();
  if (![...$('setup-list').children][1].querySelector('[data-abil]').options.length)
    throw new Error('keine Fähigkeiten im zweiten Platz');
  console.log('       ' + now.join(' gegen ') + ', Startspieler-Auswahl: ' +
    [...$('setup-start').options].map(o => o.text).join('/'));
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  if ($('setup-list').children.length !== 4) throw new Error('Rückschalten auf vier Reiche misslingt');
});
step('Originalkarte ist vorausgewählt', () => {
  const sel = $('setup-map');
  if ($('setup-map-row').hidden) throw new Error('Kartenzeile fehlt bei vier Reichen');
  const chosen = sel.options[sel.selectedIndex >= 0 ? sel.selectedIndex : 0].text;
  if (!/^Originalkarte/.test(chosen)) throw new Error('vorausgewählt ist: ' + chosen);
  console.log('       ' + chosen);
});
step('Kein Regelmodus-Dropdown mehr', () => {
  if ($('setup-rules')) throw new Error('das v2-Dropdown existiert noch');
});
step('v102: Ereignisse und Weltwunder stehen im Aufbau, ab Werk aus – keine Einstellungen mehr', () => {
  if ($('m-options') || $('screen-options')) throw new Error('Einstellungen gibt es noch');
  if ($('setup-events-row').hidden || $('setup-wonders-row').hidden) throw new Error('Ereignis- oder Wunderzeile fehlt im Aufbau');
  if ($('setup-events').checked || $('setup-wonders').checked) throw new Error('ab Werk angehakt');
  if ($('setup-start-row').hidden || $('setup-map-row').hidden) throw new Error('Beginnt oder Karte fehlt');
  if (window.document.querySelector('#screen-setup .hint')) throw new Error('Hinweistexte im Aufbau');
  console.log('       Ereignisse und Weltwunder im Aufbau, ab Werk aus');
});
step('Erweiterungen ankreuzbar (Ereignisse, Weltwunder)', () => {
  if (!$('setup-events') || !$('setup-wonders')) throw new Error('Checkboxen fehlen');
  if (!$('setup-evmode-row').hidden) throw new Error('Ereignisstärke wird ohne Ereignisse gezeigt');
  $('setup-events').checked = true; $('setup-events').onchange();
  if ($('setup-evmode-row').hidden) throw new Error('Ereignisstärke bleibt versteckt');
  const modes = [...$('setup-evmode').options].map(o => o.text);
  if (modes.length !== 2) throw new Error('kein Easy/Hard-Modus');
  $('setup-wonders').checked = true;
  console.log('       ' + modes.join(' · '));
});
step('Fähigkeitswahl je Zivilisation', () => {
  const sels = [...$('setup-list').querySelectorAll('[data-abil]')];
  if (sels.length !== 4) throw new Error('nur ' + sels.length + ' Fähigkeits-Dropdowns');
  // drei Fähigkeiten plus „Zufall"
  if (sels[0].options.length !== 4)
    throw new Error(sels[0].options.length + ' Einträge statt drei Fähigkeiten plus Zufall');
  if ([...sels[0].options].pop().value !== 'zufall') throw new Error('kein Zufall in der Liste');
  const botSlot = $('setup-list').children[1];
  botSlot.querySelector('[data-kind="bot"]').onclick();
  if (!botSlot.querySelector('[data-abil]').disabled) throw new Error('Bot-Fähigkeit nicht gesperrt');
  const bk = botSlot.querySelector('[data-abilpick]');
  if (!bk.disabled || bk.textContent !== '—') throw new Error('Bot: Auswahl nicht gesperrt oder nicht „—": ' + bk.textContent);
  botSlot.querySelector('[data-kind="ki"]').onclick();
  // v102: die Auswahl zeigt Name und Wirkung jeder Fähigkeit, die gewählte markiert
  const k0 = $('setup-list').children[0].querySelector('[data-abilpick]');
  const vorher = sels[0].value;
  k0.onclick();
  const opts = [...$('ov-body').querySelectorAll('[data-k]')];
  if (opts.length !== 4 || opts.filter(o => o.querySelector('small')).length !== 4) throw new Error('Auswahl: ' + opts.length + ' Möglichkeiten');
  if (!opts.find(o => o.dataset.k === vorher).classList.contains('on')) throw new Error('die gewählte ist nicht markiert');
  opts[1].onclick();
  if (sels[0].value !== opts[1].dataset.k || $('overlay').classList.contains('show')) throw new Error('Wahl nicht übernommen');
  if (k0.textContent !== sels[0].selectedOptions[0].text) throw new Error('Knopf zeigt nicht die Wahl: ' + k0.textContent);
  sels[0].value = vorher; sels[0].onchange();
  console.log('       ' + [...sels[0].options].map(o => o.text).join(' · '));
});
step('Spiel starten (mit Ereignissen und Weltwundern)', () => {
  // Seit v99 steht der Startspieler ab Werk auf „Zufällig“ – die folgenden Schritte brauchen den
  // Menschen (Platz 1) am Zug, also wird er hier ausdrücklich gewählt.
  $('setup-start').value = '0'; $('setup-start').onchange();
  $('setup-go').onclick();
  const S = G('S');
  if (!S.ev || !S.wo) throw new Error('Erweiterungen nicht übernommen');
  console.log('       Ereignis Runde 1: ' + (S.event && S.event.k ? S.event.k : 'keines'));
});
step('Karte gezeichnet', () => {
  const n = $('map').querySelectorAll('[data-r]').length;
  if (n < 100) throw new Error('nur ' + n + ' Felder');
  console.log('       ' + n + ' Felder, ' + $('map').querySelectorAll('circle').length + ' Stadtkreise');
});
step('Feld antippen (Hauptstadt)', () => {
  const S = G('S'), cap = G('capitalOf')(S, S.cur);
  G('tapHex')(cap.r, cap.c);
  if (!$('sheet').classList.contains('open')) throw new Error('Aktionsblatt öffnet nicht');
  console.log('       ' + $('sheet-body').textContent.replace(/\s+/g, ' ').slice(0, 96));
});
step('Stadt wachsen lassen', () => {
  const before = G('popOf')(G('S'), G('S').cur);
  const btns = [...$('sheet-body').querySelectorAll('.opt')].filter(b => !b.disabled);
  if (btns.length) btns[0].onclick();
  console.log('       Bevölkerung ' + before + ' → ' + G('popOf')(G('S'), G('S').cur));
});
step('Freies Feld antippen', () => {
  const S = G('S'), cap = G('capitalOf')(S, S.cur);
  const spot = G('within')(cap.r, cap.c, 4).find(([r, c]) => !G('canFound')(S, S.cur, r, c));
  if (spot) { G('tapHex')(spot[0], spot[1]); console.log('       ' + $('sheet-body').textContent.replace(/\s+/g, ' ').slice(0, 80)); }
});
step('Technologiebogen', () => {
  $('a-tech').onclick();
  const n = $('ov-body').querySelectorAll('.tech').length;
  if (n < 50) throw new Error('nur ' + n + ' Technologien');
  const open = $('ov-body').querySelectorAll('[data-tech]').length;
  console.log('       ' + n + ' Technologien, davon ' + open + ' jetzt erforschbar');
  if (open) $('ov-body').querySelector('[data-tech]').onclick();
});
step('Machtblatt', () => { G('closeModal')(); $('a-power').onclick(); });
step('Protokoll (v102: im Spielmenü ☰)', () => {
  if ($('a-log') || $('a-info')) throw new Error('Welt oder Protokoll noch in der Leiste');
  $('g-menu').onclick(); $('mm-log').onclick();
  if (!/Protokoll/.test($('ov-title').textContent)) throw new Error('kein Protokoll: ' + $('ov-title').textContent);
  G('closeModal')();
});
step('Armee bauen, in der Stadt anwählen und bewegen', () => {
  const S = G('S'), pi = S.cur, cap = G('capitalOf')(S, pi);
  S.players[pi].res.coins = 60;
  const err = G('buildArmy')(S, pi, cap);
  if (err) throw new Error(err);
  const army = S.armies.filter(a => a.owner === pi).pop();
  if (army.r !== cap.r || army.c !== cap.c) throw new Error('Armee steht nicht in der Stadt');
  G('tapHex')(cap.r, cap.c);
  const b = [...$('sheet-body').querySelectorAll('.opt')].find(x => /Armee bewegen/.test(x.textContent));
  if (!b) throw new Error('Armee auf dem Stadtfeld nicht anwählbar');
  b.onclick();
  const ziel = G('neighbors')(cap.r, cap.c).find(([r, c]) => G('canPass')(S, pi, r, c));
  G('tapHex')(ziel[0], ziel[1]);
  if (army.r === cap.r && army.c === cap.c) throw new Error('Armee hat sich nicht bewegt');
  console.log('       Armee von ' + cap.r + '/' + cap.c + ' nach ' + army.r + '/' + army.c);
});
step('Kein Knopf „Armeen" mehr (v79) – Armeen wählt man auf der Karte', () => {
  if ($('a-army')) throw new Error('der Knopf „Armeen" ist noch da');
  if (G('typeof armySheet') !== 'undefined') throw new Error('armySheet gibt es noch');
  const knoepfe = [...$('screen-game').querySelectorAll('.actionbar button')].map(b => b.textContent.trim());
  if (knoepfe.some(t => /Armee/.test(t))) throw new Error('Leiste: ' + knoepfe.join(', '));
  // eine eigene Armee auf freiem Feld: antippen → „Armee bewegen"
  const S = G('S'), pi = S.cur;
  if (AUTO(S.players[pi]) || S.over) return console.log('       kein menschlicher Zug – nur der Knopf geprüft');
  const a = S.armies.find(x => x.owner === pi && !G('cityAt')(S, x.r, x.c) && x.mp > 0);
  if (!a) return console.log('       Leiste ohne „Armeen" (' + knoepfe.length + ' Knöpfe), keine freie Armee zum Antippen');
  G('tapHex')(a.r, a.c);
  const b = [...$('sheet-body').querySelectorAll('.opt')].find(x => /Armee bewegen/.test(x.textContent));
  if (!b || b.disabled) throw new Error('Armee auf der Karte nicht anwählbar');
  b.onclick();
  if (G('ui').army !== a) throw new Error('Armee nicht ausgewählt');
  G('ui').army = null; G('redraw')();
  console.log('       Leiste: ' + knoepfe.join(' · ') + ' · Armee auf ' + a.r + '/' + a.c + ' über die Karte gewählt');
});
step('Welt-Ansicht zeigt Ereignis und Weltwunder', () => {
  const S = G('S');
  while (AUTO(S.players[S.cur]) && !S.over && $('bot-next')) $('bot-next').onclick();
  if (S.over) return console.log('       Spiel schon entschieden – übersprungen');
  $('hud-civ').onclick();                // v102: der Reichsname (▾) öffnet die Welt
  const txt = $('ov-body').textContent.replace(/\s+/g, ' ');
  if (!/Weltwunder|Ereignis/.test(txt)) throw new Error('Welt-Ansicht ohne Inhalt');
  G('closeModal')(); $('hud-pop').onclick();   // ebenso die Bevölkerung
  if (!$('overlay').classList.contains('show')) throw new Error('Bevölkerung öffnet die Welt nicht');
  console.log('       ' + txt.slice(0, 90));
  G('closeModal')();
});
step('Weltwunder in der Stadt bauen', () => {
  const S = G('S'), pi = S.cur, cap = G('capitalOf')(S, pi);
  if (!cap || AUTO(S.players[pi])) return console.log('       kein menschlicher Zug – übersprungen');
  S.players[pi].res.coins = 200;
  G('tapHex')(cap.r, cap.c);
  const b = [...$('sheet-body').querySelectorAll('.opt')].find(x => /Weltwunder bauen/.test(x.textContent));
  if (!b) throw new Error('kein Weltwunder-Knopf im Stadtblatt');
  if (b.disabled) throw new Error('Weltwunder-Knopf gesperrt trotz Münzen');
  b.onclick();
  const opts = [...$('sheet-body').querySelectorAll('[data-w]')].filter(x => !x.disabled);
  if (!opts.length) throw new Error('keine baubaren Wunder angeboten');
  const before = S.wonders.length;
  opts[0].onclick();
  if (S.wonders.length !== before + 1) throw new Error('Wunder nicht gebaut');
  console.log('       gebaut: ' + G('WONDER_BY_KEY')[S.wonders[before].k].n +
    ' · Marker auf der Karte: ' + $('map').querySelectorAll('rect').length);
  G('closeModal')(); G('closeSheet')();
});
step('Nahrungsfenster: Bevölkerungskosten aus Münzen bestreiten', () => {
  const S = G('S'), pi = S.cur, p = S.players[pi];
  if (AUTO(p)) return console.log('       kein menschlicher Zug – übersprungen');
  p.techs.massenmedien = true;
  // Lage von Hand stellen: Saldo −3, Bevölkerung isst 5
  p.res.coins = 12; p.res.food = 0; p.foodDeficit = 3; p.foodRaw = -3;
  p.popFood = 5; p.popCovered = 0; p.popCoveredBy = { sci: 0, coins: 0 };
  p.popSpent = { sci: 0, coins: 0 }; p.popDefPart = 0;
  $('hud-feed').onclick();
  const txt = $('sheet-body').textContent;
  if (!/Das Land produziert/.test(txt)) throw new Error('keine Produktionszeile');
  if (!/Die Bevölkerung isst/.test(txt)) throw new Error('keine Kostenzeile');
  const b = [...$('sheet-body').querySelectorAll('[data-k]')];
  if (!b.length) throw new Error('kein Deckungsknopf');
  // größten Knopf wählen: deckt alles, was die Bevölkerung isst
  b.sort((x, y) => +y.dataset.n - +x.dataset.n)[0].onclick();
  if (p.popCovered !== 5) throw new Error('nicht voll gedeckt: ' + p.popCovered);
  if (p.foodDeficit !== 0) throw new Error('Defizit nicht gedeckt');
  if (p.res.food !== 2) throw new Error('falsche Nahrung: ' + p.res.food + ' statt 2');
  // eine Münze deckt drei (v66) – fünf offene Kosten brauchen also zwei Münzen
  if (p.res.coins !== 10) throw new Error('falscher Münzabzug: ' + p.res.coins);
  // Zurücknehmen muss angeboten werden und wirken
  const zurueck = $('sheet-body').querySelector('[data-back]');
  if (!zurueck) throw new Error('kein Rücknahmeknopf');
  zurueck.onclick();
  if (p.popCovered !== 0 || p.res.coins !== 12)
    throw new Error('Rücknahme unvollständig: ' + p.popCovered + '/' + p.res.coins);
  console.log('       Land 2, isst 5 → voll gedeckt für 2 Münzen: 2 Nahrung, 10 Münzen; Rücknahme klappt');
  G('closeSheet')();
});
step('Gentechnik: Nahrung im Einkommen UND Füttern 1:1 im Blatt', () => {
  const S = G('S'), p = G('P')(S);
  if (AUTO(p)) return console.log('       kein menschlicher Zug – übersprungen');
  const hatteMM = !!p.techs.massenmedien, hatteGT = !!p.techs.gentechnik;
  /* Ereignisse für die Messung stummschalten: läuft gerade eine Hungersnot, produziert
     niemand Nahrung – dann wäre auch der Gentechnik-Posten korrekt 0 und der Vergleich
     unten schlüge grundlos an. Genau daran lag ein sporadischer Fehlschlag. */
  const stumm = S.evMuted;
  S.evMuted = true;
  const cap = G('capitalOf')(S, S.cur), popVorher = cap ? cap.pop : null;
  if (cap) cap.pop = Math.max(cap.pop, 12);   // genug Wissenschaft, damit der Posten greift
  delete p.techs.massenmedien;
  p.techs.gentechnik = true;
  const mit = G('income')(S, S.cur).food;
  delete p.techs.gentechnik;
  const basis = G('income')(S, S.cur).food, wiss = G('income')(S, S.cur).sci;
  p.techs.gentechnik = true;
  const je = G('GENE_SCI_PER_FOOD');
  if (cap) cap.pop = popVorher;
  S.evMuted = stumm;
  const ohne = mit;
  if (mit - basis !== Math.floor(wiss / je))
    throw new Error('Einkommensposten falsch: ' + (mit - basis) + ' statt ' + Math.floor(wiss / je));
  if (mit - basis < 1) throw new Error('Posten bleibt 0, die Probe sagt dann nichts');
  // und daneben steht die Wissenschaft weiter als Futterquelle im Blatt
  p.res.sci = 20; p.res.food = 0; p.foodDeficit = 0; p.foodRaw = 0;
  p.popFood = 4; p.popCovered = 0; p.popCoveredBy = { sci: 0, coins: 0 };
  p.popSpent = { sci: 0, coins: 0 }; p.popDefPart = 0;
  G('foodSheet')();
  const b = [...$('sheet-body').querySelectorAll('[data-k="sci"]')];
  if (!b.length) throw new Error('Wissenschaft wird nicht als Quelle angeboten');
  b.sort((x, y) => +y.dataset.n - +x.dataset.n)[0].onclick();
  if (p.popCovered !== 4) throw new Error('nicht voll gedeckt: ' + p.popCovered);
  if (p.res.sci !== 16) throw new Error('kein 1:1-Abzug: ' + p.res.sci + ' statt 16');
  G('closeSheet')();
  // Lage hinterlassen, wie sie war – die folgenden Schritte rechnen damit weiter
  if (hatteMM) p.techs.massenmedien = true;
  if (!hatteGT) delete p.techs.gentechnik;
  console.log('       Einkommen +' + (ohne - basis) + ' 🌾 aus ' + wiss +
    ' Wissenschaft · und 4 Kosten für 4 Wissenschaft gedeckt');
});
step('Sklaverei wird im Techbogen als obsolet markiert', () => {
  const S = G('S'), pi = S.cur;
  S.players[pi].techs.sklaverei = true; S.players[pi].techs.robotik = true;
  $('a-tech').onclick();
  const tile = [...$('ov-body').querySelectorAll('.tech')].find(t => /Sklaverei/.test(t.textContent));
  if (!tile.classList.contains('obsolete')) throw new Error('keine Obsoleszenz-Markierung');
  if (!/obsolet/.test(tile.textContent)) throw new Error('kein Hinweistext');
  console.log('       ' + tile.textContent.replace(/\s+/g, ' ').trim().slice(0, 60));
  G('closeModal')();
});
/* v105 (Anweisung des Autors): Internet, Spionage und Kundschafterei sind je eine Kopie je Runde,
   unabhängig voneinander. Eine Zeile je Technologie, rechts je offenem Weg sein Preis als Knopf;
   ein genutzter Weg verschwindet aus allen Zeilen. */
step('v105: Kopieren – je Weg eine Kopie je Runde, die Preise als Knöpfe in der Zeile', () => {
  const S = G('S'), pi = S.players.findIndex(q => q.kind === 'human'), p = S.players[pi];
  const o = (pi + 1) % S.players.length, cur = S.cur;
  const merk = { techs: Object.assign({}, p.techs), res: Object.assign({}, p.res), fremd: Object.assign({}, S.players[o].techs), copied: p.copied };
  const geld = n => alsText(G('costText')({ coins: n }, n + '🪙'));
  try {
    S.cur = pi;
    ['internet', 'spionage', 'kundschafterei'].forEach(k => { p.techs[k] = true; });
    ['eisenverarbeitung', 'taktik', 'astronomie'].forEach(k => { S.players[o].techs[k] = true; delete p.techs[k]; });
    p.res = { sci: 0, food: 0, coins: 3 }; delete p.copied;   // nichts, was in Münzen einspringt
    G('redraw')(); $('a-abil').onclick();
    const preise = k => {
      const b = $('sheet-body').querySelector(`.copy-row [data-act$=":${k}"]`);
      return b ? [...b.closest('.copy-row').querySelectorAll('button')].map(x => x.textContent + (x.disabled ? ' (aus)' : '')).join(' · ') : '–';
    };
    const tippe = act => { const b = $('sheet-body').querySelector(`[data-act="${act}"]`); if (!b) throw new Error('kein Knopf ' + act); b.onclick(); };
    const stand = () => ['eisenverarbeitung', 'taktik', 'astronomie'].map(k => k + ': ' + preise(k)).join(' | ');
    const a = stand();
    if (a !== `eisenverarbeitung: gratis · ${geld(2)} · 4🪙 (aus) | taktik: gratis · ${geld(1)} · ${geld(2)} | astronomie: gratis · ${geld(2)} · 4🪙 (aus)`)
      throw new Error('drei Wege, 3 Münzen: ' + a);
    tippe('kopie:kundschafterei:taktik');                 // 2 Münzen, Kundschafterei ist verbraucht
    const b = stand();
    if (b !== 'eisenverarbeitung: gratis · 2🪙 (aus) | taktik: – | astronomie: gratis · 2🪙 (aus)') throw new Error('nach Kundschafterei: ' + b);
    tippe('kopie:internet:astronomie');                   // gratis, Internet ist verbraucht
    p.res = { sci: 0, food: 0, coins: 5 }; G('redraw')(); G('abilSheet')();
    const c = stand();
    if (c !== `eisenverarbeitung: ${geld(2)} | taktik: – | astronomie: –`) throw new Error('nach dem Internet: ' + c);
    tippe('kopie:spionage:eisenverarbeitung');
    if (!['taktik', 'astronomie', 'eisenverarbeitung'].every(k => p.techs[k]) || p.res.coins !== 3) throw new Error('Kopien oder Münzen falsch: ' + p.res.coins);
    if ($('sheet-body').querySelector('.copy-row') || !/Diese Runde schon kopiert/.test($('sheet-body').textContent)) throw new Error('nach drei Kopien noch Zeilen');
    console.log('       ' + a.replace(/\s+/g, ' ') + '  →  drei Kopien in einer Runde, danach „Diese Runde schon kopiert."');
  } finally {
    G('closeSheet')();
    p.techs = merk.techs; p.res = merk.res; S.players[o].techs = merk.fremd; p.copied = merk.copied; S.cur = cur;
    G('redraw')();
  }
});
step('Internet: Gratiskopie unter „Fähigkeiten" (v87; bis v86 im Technologiebogen)', () => {
  const S = G('S'), pi = S.cur;
  S.players[pi].techs.internet = true;
  const other = (pi + 1) % S.players.length;
  S.players[other].techs.stadtmauern = true;
  delete S.players[pi].techs.stadtmauern;
  // Im Bogen steht kein Kopieren mehr
  $('a-tech').onclick();
  if ($('ov-body').querySelector('[data-copy]') || /Technologien kopieren/.test($('ov-body').textContent))
    throw new Error('der Technologiebogen bietet noch Kopieren an');
  G('closeModal')();
  G('redraw')();
  if ($('a-abil-n').hidden || +$('a-abil-n').textContent < 1) throw new Error('keine Zahl an „Fähigkeiten" trotz Gratiskopie');
  $('a-abil').onclick();
  /* Seit v105 eine Zeile je Technologie mit ihrer Wirkung (bis v72 stand dort nur „Internet ·
     Gratiskopie"), rechts je offenem Weg der Preis als Knopf – beim Internet „gratis",
     hervorgehoben, Name des Wegs als title. */
  const frei = $('sheet-body').querySelector('[data-act="kopie:internet:stadtmauern"]');
  if (!frei) throw new Error('keine Gratiskopie für Stadtmauern');
  if (!frei.classList.contains('free')) throw new Error('Gratiskopie nicht als kostenlos hervorgehoben');
  const zeile = frei.closest('.copy-row');
  const eff = zeile.querySelector('small').childNodes[0].textContent.trim();
  const soll = G('techEffect')(G('TECH_BY_KEY').stadtmauern, S);
  if (eff !== soll) throw new Error('Gratiskopie zeigt „' + eff + '" statt der Wirkung „' + soll + '"');
  if (frei.textContent !== 'gratis' || frei.title !== 'Internet') throw new Error('Preisknopf: „' + frei.textContent + '", title ' + frei.title);
  if (zeile.querySelectorAll('button').length !== 1) throw new Error('nur Internet: ein Preisknopf je Zeile');
  if (!zeile.querySelector('.owner-mark.has')) throw new Error('nicht zu sehen, wer sie hat');
  // auf Englisch: „free" und die englische Wirkung
  G('closeSheet')(); G('switchLang')('en'); $('a-abil').onclick();
  const freiEn = $('sheet-body').querySelector('[data-act="kopie:internet:stadtmauern"]');
  const effEn = freiEn.closest('.copy-row').querySelector('small').childNodes[0].textContent.trim();
  if (effEn !== 'Cities have +5 defence' || freiEn.textContent !== 'free') throw new Error('englisch: „' + effEn + '", „' + freiEn.textContent + '"');
  G('closeSheet')(); G('switchLang')('de'); $('a-abil').onclick();
  console.log('       Zeile: „' + eff + '" · Preis „gratis" · englisch „' + effEn + '", „free"');
  $('sheet-body').querySelector('[data-act="kopie:internet:stadtmauern"]').onclick();
  if (!G('has')(S.players[pi], 'stadtmauern')) throw new Error('Kopie nicht übernommen');
  if ($('sheet-body').querySelector('[data-act^="kopie:internet:"]')) throw new Error('zweite Gratiskopie in derselben Runde');
  if (!/Diese Runde schon kopiert/.test($('sheet-body').textContent)) throw new Error('kein Hinweis, dass diese Runde kopiert ist');
  G('closeSheet')();
});
step('Sklaverei- und Kolonialismus-Buttons erscheinen', () => {
  const S = G('S'), pi = S.cur, cap = G('capitalOf')(S, pi);
  // Sklaverei ist ab der Moderne obsolet – für diesen Test die Moderne-Techs entfernen
  const modern = G('TECHS').filter(t => t.age === 3 && S.players[pi].techs[t.k]).map(t => t.k);
  modern.forEach(k => delete S.players[pi].techs[k]);
  S.players[pi].techs.sklaverei = true; S.players[pi].techs.kolonialismus = true;
  cap.pop = 3; S.players[pi].res.coins = 30;
  G('tapHex')(cap.r, cap.c);
  const acts = [...$('sheet-body').querySelectorAll('.opt')].map(b => b.textContent);
  if (!acts.some(t => /opfern/i.test(t))) throw new Error('kein Sklaverei-Button');
  // mit einer Technologie der Moderne muss der Knopf verschwinden
  S.players[pi].techs.robotik = true;
  G('tapHex')(cap.r, cap.c);
  const acts2 = [...$('sheet-body').querySelectorAll('.opt')].map(b => b.textContent);
  if (acts2.some(t => /opfern/i.test(t))) throw new Error('Sklaverei ab Moderne noch anklickbar');
  console.log('       Stadtaktionen sichtbar: ' + acts.length + ', ab Moderne ohne Opfern-Knopf');
});
step('Atomwaffen: Knopf vorhanden und wirksam', () => {
  const S = G('S');
  S.players[S.cur].techs.atomwaffen = true;
  const cap = G('capitalOf')(S, S.cur);
  const spot = G('neighbors')(cap.r, cap.c).find(([r, c]) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c));
  S.armies.push({ id: 9999, owner: (S.cur + 1) % S.players.length, r: spot[0], c: spot[1], mp: 0, born: 0 });
  // Läuft gerade das Ereignis Atomwaffenproteste, muss der Knopf gesperrt sein
  if (S.nukeBan) {
    G('tapHex')(spot[0], spot[1]);
    const locked = [...$('sheet-body').querySelectorAll('.opt')].find(x => /Atomschlag/.test(x.textContent));
    if (!locked || !locked.disabled) throw new Error('Atomschlag trotz Atomwaffenprotesten möglich');
    console.log('       Atomwaffenproteste aktiv: Knopf korrekt gesperrt');
    S.nukeBan = false;   // für den eigentlichen Test aufheben
    G('closeSheet')();   // seit v122 schließt ein zweiter Tipp auf die Armee ihr Blatt – ein offenes bliebe sonst das alte
  }
  G('tapHex')(spot[0], spot[1]);
  const b = [...$('sheet-body').querySelectorAll('.opt')].find(x => /Atomschlag/.test(x.textContent));
  if (!b) throw new Error('kein Atomschlag-Knopf im Aktionsblatt');
  if (b.disabled) throw new Error('Atomschlag-Knopf ohne Grund gesperrt');
  b.onclick();
  if (S.armies.some(a => a.id === 9999)) throw new Error('Armee wurde nicht zerstört');
  const again = [...$('sheet-body').querySelectorAll('.opt')].find(x => /Atomschlag/.test(x.textContent));
  console.log('       Armee zerstört; zweiter Einsatz in derselben Runde ' +
    (again && again.disabled ? 'gesperrt' : 'NICHT gesperrt'));
});
step('Info-Sheet lässt sich schließen (Punkt 4)', () => {
  const cap = G('capitalOf')(G('S'), G('S').cur);
  G('tapHex')(cap.r, cap.c);
  if (!$('sheet').classList.contains('open')) throw new Error('Sheet öffnet nicht');
  if (!$('sheet-close')) throw new Error('kein Schließen-Knopf im Sheet');
  $('sheet-close').onclick();
  if ($('sheet').classList.contains('open')) throw new Error('Sheet lässt sich nicht schließen');
});
step('Technologiebogen zeigt, wer welche Tech hat (Punkt 2)', () => {
  const S = G('S'), pi = S.cur;
  S.players[pi].techs.schrift = true;
  S.players[(pi + 1) % S.players.length].techs.schrift = true;
  $('a-tech').onclick();
  const tile = [...$('ov-body').querySelectorAll('.tech')].find(t => /Schrift/.test(t.textContent));
  const marks = tile.querySelectorAll('.owner-mark');
  if (marks.length < 2) throw new Error('Besitzer-Marker fehlen');
  if (!tile.querySelector('.owner-mark.self')) throw new Error('eigenes Reich nicht hervorgehoben');
  console.log('       ' + marks.length + ' Reiche auf der Schrift-Kachel markiert');
  G('closeModal')();
});
step('Ertragsübersicht im Forschungsbogen (Punkt 2)', () => {
  const S = G('S'), pi = S.cur;
  G('capitalOf')(S, pi).pop = 3;
  $('a-tech').onclick();
  const panel = $('ov-body').querySelector('.yield-panel');
  if (!panel) throw new Error('keine Ertragsübersicht');
  const rows = panel.querySelectorAll('.yrow');
  if (rows.length < 2) throw new Error('Übersicht hat zu wenige Zeilen');
  if (!$('overlay').classList.contains('wide')) throw new Error('Modal nicht verbreitert');
  // die Summe muss dem Einkommen entsprechen
  const inc = G('income')(S, pi);
  console.log('       ' + rows.length + ' Zeilen · Summe ' + [inc.sci, inc.food, inc.coins].join('/'));
  G('closeModal')();
});
step('Bot-Fenster zeigt Einträge auch bei vollem Log (Bugfix)', () => {
  const S = G('S');
  for (let i = 0; i < 650; i++) G('log')(S, 'roll', 'Füller ' + i);
  if (S.log.length !== 600) throw new Error('Log nicht gekappt');
  zugEnde();                       // Bots laufen
  if (AUTO(S.players[S.cur])) {
    const lines = $('sheet-body').querySelectorAll('.logline').length;
    if (lines === 0) throw new Error('Bot-Fenster leer trotz Aktionen (der alte Bug)');
    console.log('       Bot-Fenster: ' + lines + ' Zeilen bei vollem Log');
    // die Runde zu Ende klicken
    let g = 0;
    while (AUTO(S.players[S.cur]) && !S.over && g++ < 6 && $('bot-next')) $('bot-next').onclick();
  }
});
step('Bot-Zug: nur „Weiter" führt weiter (Punkt 5)', () => {
  const S = G('S');
  zugEnde();                       // menschlichen Zug beenden → Bots laufen
  let guard = 0;
  while (AUTO(S.players[S.cur]) && !S.over && guard++ < 6) {
    if (!$('bot-next')) throw new Error('kein Weiter-Knopf im Bot-Sheet');
    if (!G('ui').botLock) throw new Error('Sheet ist während Bot-Zug nicht gesperrt');
    G('closeSheet')();                         // darf nichts bewirken
    if (!$('sheet').classList.contains('open')) throw new Error('Sheet ließ sich trotz Sperre schließen');
    $('bot-next').onclick();
  }
  if (G('ui').botLock) throw new Error('Sperre nach Bot-Runde nicht aufgehoben');
});
step('Zug beenden + Bot-Züge', () => {
  for (let i = 0; i < 8 && !G('S').over; i++) {
    zugEnde();
    let guard = 0;
    while (AUTO(G('S').players[G('S').cur]) && !G('S').over && guard++ < 6) {
      const next = $('bot-next'); if (!next) break; next.onclick();
    }
  }
  console.log('       Runde ' + G('S').round + ' · Bevölkerung ' +
    G('S').players.map((p, i) => G('popOf')(G('S'), i)).join('/') +
    (G('S').over ? ' · ' + G('S').over.how : ''));
});
step('Spielstand speicherbar', () => { JSON.parse(JSON.stringify(G('S'))); });
step('Karteneditor', () => {
  G('show')('screen-editor'); G('editorScreen')();
  window.__set('edTool', 'B'); G('edTap')(8, 8);
  if (G('editMap').rows[8][8] !== 'B') throw new Error('Gelände nicht gesetzt');
  window.__set('edTool', 'cap:england'); G('edTap')(8, 9);
  if (G('editMap').capitals.england[1] !== 9) throw new Error('Hauptstadt nicht gesetzt');
  $('ed-size').onclick && (window.prompt = () => '16');
});

/* ================================================ Die sieben Designänderungen
   Frisches Spiel: die Läufe davor enden im Siegbildschirm oder bei einem Bot. */
/* Ein frisches Spiel für die folgenden Prüfungen: vier Reiche, Originalkarte, Platz 1
   Mensch. Modus und Karte werden ausdrücklich gesetzt – vorherige Schritte hinterlassen
   ihre Wahl, und mit der Plättchenkarte käme statt eines Spiels die Legephase. */
const frischesSpiel = () => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
  [1, 2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
  $('setup-start').value = '0'; $('setup-start').onchange();
  $('setup-go').onclick();
  const S = G('S');
  if (!$('screen-game').classList.contains('show')) throw new Error('kein Spielbildschirm');
  if (S.over) throw new Error('frisches Spiel ist schon entschieden');
  if (G('P')(S).kind === 'bot') throw new Error('frisches Spiel beginnt mit einem Bot');
};
step('Karte: kein Zoomen und Schieben mehr, Treffer direkt auf dem Feld', () => {
  frischesSpiel();
  if (G('typeof view') !== 'undefined') throw new Error('Ansichts-Zustand noch vorhanden');
  if (G('typeof attachGestures') !== 'undefined') throw new Error('Gestenerkennung noch vorhanden');
  const svg = $('map');
  if (!svg.getAttribute('viewBox')) throw new Error('keine viewBox – Karte wird nicht eingepasst');
  const world = svg.querySelector('#world');
  if (world && world.getAttribute('transform')) throw new Error('Weltgruppe ist verschoben/skaliert');
  // Klick auf ein Sechseck wählt genau dieses Feld – ohne Koordinatenrechnung
  const S = G('S'); const cap = G('capitalOf')(S, S.cur);
  if (!cap) throw new Error('keine Hauptstadt');
  const poly = svg.querySelector(`[data-r="${cap.r}"][data-c="${cap.c}"]`);
  if (!poly) throw new Error('Feld nicht im SVG');
  poly.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  const sel = G('ui').sel;
  if (!sel || sel[0] !== cap.r || sel[1] !== cap.c) throw new Error('Klick wählt das falsche Feld');
  G('closeSheet')();
  console.log('       viewBox gesetzt, Klick trifft ' + sel.join('/'));
});
step('Aktionsleiste bleibt bedienbar, solange ein Blatt offen ist (Punkt 3)', () => {
  frischesSpiel();
  const S = G('S');
  const cap = G('capitalOf')(S, S.cur);
  G('tapHex')(cap.r, cap.c);
  if (!$('sheet').classList.contains('open')) throw new Error('Blatt öffnet nicht');
  if (window.document.body.classList.contains('blocked'))
    throw new Error('Blatt sperrt die Aktionsleiste weiterhin');
  const aus = [...$('screen-game').querySelectorAll('.actionbar button')].filter(b => b.disabled).map(b => b.id);
  if (aus.length) throw new Error('Menüpunkte gesperrt: ' + aus.join(', '));
  G('closeSheet')();
  // Das Bot-Fenster sperrt weiterhin – dort führt nur „Weiter" weiter
  G('ui').botLock = true; G('lockBar')();
  if (!window.document.body.classList.contains('blocked'))
    throw new Error('Bot-Fenster sperrt die Leiste nicht mehr');
  G('ui').botLock = false; G('lockBar')();
  console.log('       Blatt offen, alle ' + $('screen-game').querySelectorAll('.actionbar button').length + ' Menüpunkte frei');
});
step('v102: Kopfzeile – Bevölkerung als erstes Kästchen, Balken bis zur Siegschwelle', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur;
  G('redraw')();
  const mine = G('popOf')(S, pi), all = G('worldPop')(S), o = G('victoryOption')(S, S.players[pi]);
  if ($('hud-popn').textContent !== `${mine}/${all}`) throw new Error('Bevölkerung: ' + $('hud-popn').textContent);
  if (Math.abs(parseFloat($('hud-popf').style.width) - 100 * mine / all) > 0.01) throw new Error('Balken: ' + $('hud-popf').style.width);
  if (Math.abs(parseFloat($('hud-popk').style.left) - 100 * o.frac) > 0.01) throw new Error('Siegstrich: ' + $('hud-popk').style.left);
  if (!/^Runde \d+/.test($('hud-round').textContent) || /Bevölkerung/.test($('hud-round').textContent))
    throw new Error('Rundenzeile: ' + $('hud-round').textContent);
  // mit Theologie rückt der Strich nach links
  S.players[pi].techs.theologie = true; G('redraw')();
  const o2 = G('victoryOption')(S, S.players[pi]);
  if (!(o2.frac < o.frac) || Math.abs(parseFloat($('hud-popk').style.left) - 100 * o2.frac) > 0.01) throw new Error('Theologie: ' + $('hud-popk').style.left);
  delete S.players[pi].techs.theologie; G('redraw')();
  console.log('       ' + $('hud-popn').textContent + ' · Strich bei ' + o.label);
});
step('v102: fünf Kästchen ohne Beschriftung – Bevölkerung, Wissenschaft, Nahrung, Münzen, Macht', () => {
  const res = [...$('screen-game').querySelectorAll('.hud-res .res')].filter(r => !r.hidden);      // „Rückgängig" nur im Tutorial (v123)
  if (res.length !== 5) throw new Error(res.length + ' statt 5 Kästchen');
  if ($('screen-game').querySelector('.hud-res u')) throw new Error('Beschriftungen stehen noch da');
  const werte = [...res].map(r => r.querySelector('b') && r.querySelector('b').id);
  const want = ['hud-popn', 'hud-sci', 'hud-food', 'hud-coins', 'hud-power'];
  if (JSON.stringify(werte) !== JSON.stringify(want)) throw new Error('falsche Reihenfolge: ' + werte.join(','));
  if ($('hud-name').querySelector('.hud-abil')) throw new Error('Fähigkeit steht noch in der Kopfzeile');
  if ($('screen-game').querySelectorAll('.actionbar .btn').length !== 5) throw new Error('nicht fünf Knöpfe in der Leiste');
});
/* Das Blatt eines freien Felds (v120, Anweisung des Autors): im Gründungsmodus und ohne ihn dasselbe – Gelände,
   was eine Stadt hier brächte (ohne „Ertrag beim Siedeln" davor), der Knopf „Stadt gründen" mit dem Preis und
   sonst nichts; der Ertrag des Felds selbst steht nicht mehr da. Verglichen wird ohne die Zufalls-ids. */
const blattOhneIds = () => $('sheet-body').innerHTML.replace(/ id="[^"]*"/g, '');
step('v120: Feldblatt – ohne Gründungsmodus genau dasselbe wie mit: Gelände, Gewinn, „Stadt gründen" und Preis', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, cap = G('capitalOf')(S, pi), p = G('P')(S);
  // Nahrung großzügig setzen: sonst hängt der Test davon ab, wie viel das ausgewürfelte
  // Startreich in Runde 1 gerade übrig hat – das schlug in 4 von 8 Läufen fehl.
  p.res = { sci: 0, food: 40, coins: 0 };
  const alle = G('within')(cap.r, cap.c, 7).filter(([r, c]) => G('terrainAt')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c));
  const gut = alle.find(([r, c]) => !G('canFound')(S, pi, r, c)), nein = alle.find(([r, c]) => G('foundSiteError')(S, pi, r, c));
  if (!gut || !nein) throw new Error('kein gründbares Feld trotz 40 Nahrung');
  const g = G('settleGain')(S, pi, ...gut), preis = G('foundCost')(S, pi, ...gut);
  const lesen = (rc) => {
    G('tapHex')(...rc);
    if (G('ui').mode === 'found' !== $('a-found').classList.contains('on')) throw new Error('Knopf zeigt den Modus nicht');
    return blattOhneIds();
  };
  const ohne = lesen(gut), ohneNein = lesen(nein);
  p.res.food = 0; const ohneArm = lesen(gut); p.res.food = 40;
  G('closeSheet')(); $('a-found').onclick();
  const mit = lesen(gut);
  const kopf = $('sheet-body').querySelector('h3'), knopf = $('sheet-body').querySelector('.opt');
  if (kopf.textContent !== G('TERRAIN')[G('terrainAt')(S, ...gut)].name) throw new Error('Kopf: ' + kopf.textContent);   // v122: ohne Koordinaten
  if ($('sheet-body').querySelector('.gewinn').textContent !== alsText(G('fmtGain')(g))) throw new Error('Gewinn: ' + $('sheet-body').querySelector('.gewinn').textContent);
  if ($('sheet-body').querySelectorAll('.opt').length !== 1 || knopf.dataset.label !== 'Stadt gründen' || knopf.disabled || knopf.querySelector('small') ||
    knopf.textContent !== 'Stadt gründen' + preis + '🌾') throw new Error('Knopf: ' + knopf.outerHTML);
  if (/Ertrag|gründen auf|Feld \d/.test($('sheet-body').textContent.replace('Stadt gründen', ''))) throw new Error('noch Ertrag oder Unterzeile: ' + $('sheet-body').textContent);
  const mitNein = lesen(nein);
  p.res.food = 0; const mitArm = lesen(gut);
  const arm = $('sheet-body').querySelector('.opt');
  if (!arm.disabled || arm.querySelector('small') || arm.querySelector('.knapp').textContent !== preis + '🌾') throw new Error('knapp: ' + arm.outerHTML);
  for (const [was, a, b] of [['gründbar', ohne, mit], ['unmöglich', ohneNein, mitNein], ['zu teuer', ohneArm, mitArm]])
    if (a !== b) throw new Error(was + ': mit und ohne Modus verschieden');
  p.res.food = 40;
  $('a-found').onclick();
  console.log(`       ${gut.join('/')}: „${alsText(G('fmtGain')(g))}“, ${preis}🌾 · unmöglich ${nein.join('/')}, zu teuer: je zweimal dasselbe Blatt`);
});
/* … und was ein Feld sonst kann, steht darunter: Kolonialismus, Atomschlag, Straße – auch im Gründungsmodus */
step('v120: Feldblatt – Beanspruchen, Atomschlag und Straße kommen dazu, in beiden Modi', () => {
  const S = G('S'), pi = S.cur, cap = G('capitalOf')(S, pi), p = G('P')(S);
  const gut = G('within')(cap.r, cap.c, 7).find(([r, c]) => !G('canFound')(S, pi, r, c));
  const merk = Object.assign({}, p.techs);
  for (const k of ['kolonialismus', 'atomwaffen', 'rad']) p.techs[k] = true;
  p.res.coins = 9;
  const knoepfe = () => { G('tapHex')(...gut); return [...$('sheet-body').querySelectorAll('.opt')].map(b => b.dataset.label).join(', '); };
  const soll = 'Stadt gründen, Feld beanspruchen, Atomschlag auf dieses Feld, Straße bauen';
  const ohne = knoepfe();
  G('closeSheet')(); $('a-found').onclick();
  const mit = knoepfe();
  $('a-found').onclick();
  p.techs = merk;
  if (ohne !== soll || mit !== soll) throw new Error(ohne + ' | ' + mit);
  console.log('       ' + soll);
});
step('Gründungsmodus: Kosten auf der Karte im Umriss einer Stadt, Blatt, danach wieder aus (v75, v120)', () => {
  const S = G('S'), pi = S.cur, cap = G('capitalOf')(S, pi), p = G('P')(S);
  p.res.food = 40;
  $('a-found').onclick();
  if (G('ui').mode !== 'found') throw new Error('Modus geht nicht an');
  if (!$('a-found').classList.contains('on')) throw new Error('Knopf zeigt den Modus nicht');
  // Karte: jedes echte Feld ist genau eines – Kosten, knapp oder abgeblendet
  const marks = new Map([...$('map').querySelectorAll('[data-found]')].map(e => [e.getAttribute('data-rc'), e]));
  let ja = 0, nein = 0, falsch = [];
  S.map.rows.forEach((row, r) => [...row].forEach((t, c) => {
    if (G('isOff')(t)) return;
    const m = marks.get(r + '/' + c);
    const platz = !G('foundSiteError')(S, pi, r, c);
    if (!m) return falsch.push(r + '/' + c + ' ohne Markierung');
    const art = m.getAttribute('data-found');
    if (platz !== (art !== 'nein')) falsch.push(r + '/' + c + ' ' + art);
    if (platz) {
      ja++;
      const kosten = G('foundCost')(S, pi, r, c);
      if (m.nextSibling.textContent !== String(kosten)) falsch.push(r + '/' + c + ' Kosten ' + m.nextSibling.textContent);
      if ((art === 'knapp') !== (G('available')(S, pi, 'food') < kosten)) falsch.push(r + '/' + c + ' knapp?');
      // v120 (Anweisung des Autors): der Umriss einer Stadt statt eines Kreises
      if (m.tagName !== 'path' || m.getAttribute('d') !== G('CITY_OUTLINE')) falsch.push(r + '/' + c + ' kein Stadtumriss');
    } else nein++;
  }));
  if (falsch.length) throw new Error('Markierungen: ' + falsch.slice(0, 4).join(', '));
  // im Gründungsmodus stehen auch die Erträge auf der Karte
  if (!$('map').querySelector('[data-yield]')) throw new Error('keine Erträge im Gründungsmodus');
  // Meer: kein Gewinn, der Grund, Knopf gesperrt; die eigene Stadt zeigt ihr Stadtblatt (v120: wie ohne Modus)
  const gut = G('within')(cap.r, cap.c, 7).find(([r, c]) => !G('canFound')(S, pi, r, c));
  const meer = G('within')(cap.r, cap.c, 6).find(([r, c]) => G('terrainAt')(S, r, c) === 'M');
  if (meer) {
    G('tapHex')(...meer);
    const k = $('sheet-body').querySelector('[data-label="Stadt gründen"]');
    if ($('sheet-body').querySelector('.gewinn') || !k.disabled || $('sheet-body').querySelector('.sub').textContent !== G('foundSiteError')(S, pi, ...meer))
      throw new Error('Meer: ' + $('sheet-body').textContent);
  }
  G('tapHex')(cap.r, cap.c);
  if ($('sheet-body').querySelector('[data-label="Stadt gründen"]') || !$('sheet-body').querySelector('[data-label="Bevölkerungswachstum"]')) throw new Error('eigene Stadt: kein Stadtblatt');
  // Nur die Nahrung fehlt: rot auf der Karte
  p.res.food = 0; p.res.coins = 0;
  G('tapHex')(gut[0], gut[1]);
  if ($('map').querySelector(`[data-rc="${gut[0]}/${gut[1]}"][data-found]`).getAttribute('data-found') !== 'knapp')
    throw new Error('knappes Feld nicht rot markiert');
  // Gründen beendet den Modus
  p.res.food = 40;
  G('tapHex')(gut[0], gut[1]);
  $('sheet-body').querySelector('[data-label="Stadt gründen"]').onclick();
  const neu = G('cityAt')(S, gut[0], gut[1]);
  if (!neu || neu.owner !== pi) throw new Error('keine Stadt gegründet');
  if (G('ui').mode === 'found' || $('map').querySelector('[data-found]')) throw new Error('Modus bleibt nach dem Gründen an');
  // An und aus über den Knopf, andere Aktionen beenden ihn
  $('a-found').onclick(); $('a-found').onclick();
  if (G('ui').mode === 'found') throw new Error('zweiter Tipp schaltet nicht aus');
  $('a-found').onclick(); $('a-tech').onclick(); G('closeModal')();
  if (G('ui').mode === 'found') throw new Error('Forschen beendet den Modus nicht');
  console.log(`       ${ja} mögliche Plätze, ${nein} abgeblendet · gegründet auf ${gut.join('/')}, Modus danach aus`);
});
step('Erträge: Zeichen je Feld nur noch im Gründungsmodus, kein eigener Umschalter (v87); drei Formen (v120)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur;
  // Der Umschalter „Erträge" zeigte dasselbe wie der Gründungsmodus – er ist weg, samt Wahl
  if ($('a-yields')) throw new Error('Knopf „Erträge" steht noch in der Leiste');
  if (G('typeof showYields') !== 'undefined' || G('typeof toggleYields') !== 'undefined' || G('typeof viewerOf') !== 'undefined')
    throw new Error('Reste des Umschalters im Code');
  if (G('load')('hochciv.yields') !== null) throw new Error('die alte Wahl liegt noch im Speicher');
  if ($('map').querySelector('[data-yield]')) throw new Error('Chips außerhalb des Gründungsmodus');
  $('a-found').onclick();
  // je Feld genau die Erträge ≠ 0, in der Reihenfolge Wissenschaft, Nahrung, Münzen
  const ist = {};
  $('map').querySelectorAll('[data-yield]').forEach(ch => {
    const k = ch.getAttribute('data-rc');
    (ist[k] = ist[k] || []).push(+ch.getAttribute('data-yield') + ':' + ch.lastChild.textContent);
  });
  const falsch = [];
  let felder = 0;
  S.map.rows.forEach((row, r) => [...row].forEach((t, c) => {
    if (G('isOff')(t)) return;
    const y = G('dauerhaft')(S, pi, () => G('tileYieldAt')(S, pi, r, c));      // was es auf Dauer bringt (v126), gleich welches Ereignis gerade ist
    const soll = G('cityAt')(S, r, c) ? [] : [0, 1, 2].filter(i => y[i] > 0).map(i => i + ':' + y[i]);
    if ((ist[r + '/' + c] || []).join() !== soll.join()) falsch.push(r + '/' + c);
    if (soll.length) felder++;
  }));
  if (falsch.length) throw new Error('Chips falsch auf ' + falsch.slice(0, 5).join(', '));
  // v120 (Anweisung des Autors): drei Formen statt dreier Kreise – Glühbirne, Weizenbündel, Münze –, jede in ihrer Farbe
  const formen = [0, 1, 2].map(i => [...new Set([...$('map').querySelectorAll(`[data-yield="${i}"]`)].map(ch => ch.children[1].getAttribute('d') + ch.children[1].getAttribute('fill')))]);
  if (formen.some((f, i) => f.length > 1 || (f.length && f[0] !== G('YIELD_FORM')[i].d + G('YIELD_CHIP')[i])) || new Set(G('YIELD_FORM').map(f => f.d)).size !== 3 ||
    $('map').querySelector('[data-yield] circle')) throw new Error('Formen der Erträge');
  $('a-found').onclick();
  if ($('map').querySelector('[data-yield]')) throw new Error('Chips bleiben nach dem Gründungsmodus');
  console.log('       ' + felder + ' Felder mit Chips im Gründungsmodus, sonst keine');
});
step('Machtansicht: Ringe mit einem Teilstück je Punkt, nur solange das Machtblatt offen ist (v75/v76)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S), cap = G('capitalOf')(S, pi);
  const feind = S.players.findIndex((q, i) => i !== pi);
  // eine fremde Armee neben der eigenen Hauptstadt, zwei eigene diagonal gegenüber
  // einer zweiten fremden Armee
  S.armies = S.armies.filter(a => a.owner !== feind);
  const nb = G('neighbors')(cap.r, cap.c).filter(([r, c]) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c));
  if (nb.length < 2) throw new Error('keine zwei Nachbarfelder frei');
  S.armies.push({ id: 7001, owner: feind, r: nb[0][0], c: nb[0][1], mp: 0, born: 0 });
  // eine eigene Armee daneben: sie trägt den Machtwert zur Verteidigung bei, also muss
  // ein Machtkauf den eigenen Anteil vergrößern
  S.armies.push({ id: 7002, owner: pi, r: nb[1][0], c: nb[1][1], mp: 0, born: 0 });
  p.power = 2; p.res.coins = 40;
  if (G('P')(S).kind === 'bot') throw new Error('Mensch nicht am Zug');
  $('a-power').onclick();
  if (!G('ui').powerView) throw new Error('Machtansicht geht nicht an');
  const ring = tag => [...$('map').querySelectorAll(`[data-power="${tag}"]`)];
  const stadtRing = () => ring('stadt ' + cap.r + '/' + cap.c);
  const view = G('powerView')(S);
  const st = view.cities.find(x => x.city === cap);
  if (!st.atk.length) throw new Error('kein Angreifer an der Hauptstadt erkannt');
  const anteil = () => +stadtRing()[0].getAttribute('data-anteil');
  const soll = st.def / (st.def + st.atk.reduce((s2, a) => s2 + a.v, 0));
  if (stadtRing().length !== 1 + st.atk.length) throw new Error('Stadtring: ' + stadtRing().length + ' Teile');
  if (Math.abs(anteil() - soll) > 0.001) throw new Error('Anteil ' + anteil() + ' statt ' + soll.toFixed(3));
  // jede Stadt und jede Armee trägt einen Ring
  if (S.cities.some(c => !ring('stadt ' + c.r + '/' + c.c).length)) throw new Error('eine Stadt ohne Ring');
  if (S.armies.some(a => !ring('armee ' + a.r + '/' + a.c).length)) throw new Error('eine Armee ohne Ring');
  // v76: ein Teilstück je Punkt – so viele Trennstriche, wie der Ring Punkte hat
  const striche = tag => $('map').querySelectorAll(`[data-strich="${tag}"]`).length;
  const MAX = G('RING_MAX_PUNKTE'), falsch = [];
  const pruefe = (tag, punkte) => {
    const soll = punkte > MAX ? 0 : punkte;
    if (striche(tag) !== soll) falsch.push(`${tag}: ${striche(tag)} Striche, ${punkte} Punkte`);
  };
  const pv = () => G('powerView')(S);
  pv().cities.forEach(x => pruefe('stadt ' + x.city.r + '/' + x.city.c, x.def + x.atk.reduce((s2, a) => s2 + a.v, 0)));
  pv().armies.forEach(x => pruefe('armee ' + x.army.r + '/' + x.army.c, x.pow + x.flank.reduce((s2, f) => s2 + f.v, 0)));
  if (falsch.length) throw new Error('Teilstücke: ' + falsch.slice(0, 3).join(' · '));
  const stueckVorher = striche('stadt ' + cap.r + '/' + cap.c);
  // Macht kaufen: der eigene Anteil wächst sofort
  const a1 = anteil();
  $('sheet-body').querySelector('[data-n="5"]').onclick();
  if (!G('ui').powerView) throw new Error('nach dem Kauf ist die Ansicht weg');
  if (!(anteil() > a1)) throw new Error('eigener Anteil wächst nicht: ' + a1 + ' → ' + anteil());
  const nach = pv().cities.find(x => x.city === cap);
  const punkteNach = nach.def + nach.atk.reduce((s2, a) => s2 + a.v, 0);
  if (striche('stadt ' + cap.r + '/' + cap.c) !== (punkteNach > MAX ? 0 : punkteNach))
    throw new Error('nach dem Kauf: ' + striche('stadt ' + cap.r + '/' + cap.c) + ' Striche, ' + punkteNach + ' Punkte');
  // Das Beispiel aus der Rückmeldung: Verteidigung 1, Angriff 2 → drei Stücke, eines
  // in der Farbe des Verteidigers, zwei in der des Angreifers
  const probe = window.document.createElementNS('http://www.w3.org/2000/svg', 'g');
  G('powerRing')(probe, 0, 0, 17, 21.5, [{ v: 1, col: '#111' }, { v: 2, col: '#999' }], 'probe');
  const teile = [...probe.querySelectorAll('[data-anteil]')].map(e => [e.getAttribute('fill'), e.getAttribute('data-anteil')]);
  if (probe.querySelectorAll('[data-strich]').length !== 3) throw new Error('1 gegen 2: nicht drei Stücke');
  if (JSON.stringify(teile) !== JSON.stringify([['#111', '0.333'], ['#999', '0.667']]))
    throw new Error('1 gegen 2: ' + JSON.stringify(teile));
  // Über der Grenze keine Striche je Punkt mehr, nur die Grenzen zwischen den Reichen;
  // bei 0 Punkten ein leerer Ring
  const gross = window.document.createElementNS('http://www.w3.org/2000/svg', 'g');
  G('powerRing')(gross, 0, 0, 17, 21.5, [{ v: MAX, col: '#111' }, { v: 1, col: '#999' }], 'gross');
  if (gross.querySelectorAll('[data-strich]').length) throw new Error('über ' + MAX + ' Punkten noch Striche');
  if (gross.querySelectorAll('[data-grenze]').length !== 2) throw new Error('über ' + MAX + ' Punkten: ' + gross.querySelectorAll('[data-grenze]').length + ' Grenzen statt 2');
  const allein = window.document.createElementNS('http://www.w3.org/2000/svg', 'g');
  G('powerRing')(allein, 0, 0, 17, 21.5, [{ v: MAX + 5, col: '#111' }], 'allein');
  if (allein.querySelectorAll('[data-strich],[data-grenze]').length) throw new Error('voller Ring über ' + MAX + ': Striche');
  // unter der Grenze liegen die Reichsgrenzen auf Strichen: 1 gegen 2 → Striche bei 0°,
  // 120° (Grenze Verteidiger/Angreifer) und 240°
  const winkel = [...probe.querySelectorAll('[data-strich]')].map(e => Math.round(Math.atan2(+e.getAttribute('x2'), -e.getAttribute('y2')) * 180 / Math.PI));
  if (JSON.stringify(winkel) !== JSON.stringify([0, 120, -120])) throw new Error('1 gegen 2: Striche bei ' + winkel);
  const leer = window.document.createElementNS('http://www.w3.org/2000/svg', 'g');
  G('powerRing')(leer, 0, 0, 17, 21.5, [{ v: 0, col: '#111' }], 'leer');
  if (leer.querySelector('[data-anteil="1"]') || !leer.querySelector('[data-anteil="0"]')) throw new Error('0 Punkte: kein leerer Ring');
  // v102: das Blatt zeigt die Entscheidung – die Legende der Ringe steht in den Regeln
  if ($('sheet-body').querySelector('.power-legend, p.sub')) throw new Error('Erklärtext im Machtblatt');
  if (+$('sheet-body').querySelector('.sheet-now').textContent.match(/\d+/)[0] !== p.power) throw new Error('Macht jetzt fehlt im Kopf');
  G('closeSheet')(); G('rulesModal')();
  if (!/Machtringe auf der Karte/.test($('ov-body').textContent) || !/ein Teilstück je Punkt/.test($('ov-body').textContent)) throw new Error('Legende fehlt in den Regeln');
  G('closeModal')(); $('a-power').onclick();
  // Schließen und Feld antippen beenden die Ansicht
  G('closeSheet')();
  if (G('ui').powerView || $('map').querySelector('[data-power]')) throw new Error('Ringe bleiben nach dem Schließen');
  $('a-power').onclick(); G('tapHex')(cap.r, cap.c);
  if ($('map').querySelector('[data-power]')) throw new Error('Ringe bleiben beim Feldblatt');
  $('a-power').onclick(); $('a-found').onclick();
  if ($('map').querySelector('[data-power]')) throw new Error('Ringe bleiben im Gründungsmodus');
  $('a-found').onclick();
  G('closeSheet')();
  console.log(`       Hauptstadt: Verteidigung ${st.def} gegen ${st.atk.map(a => a.v).join('+')} = ${stueckVorher} Stücke · ` +
    `nach +5 Macht ${punkteNach} · 1 gegen 2 = drei Stücke · Schließen, Feld, Gründungsmodus beenden die Ansicht`);
});
step('Bürgerkrieg: Armee-Knopf ist mit Nahrung + Münzen bedienbar (gemeldeter Fehler)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S), cap = G('capitalOf')(S, pi);
  // Ereignis direkt setzen (setEvent ist ein reiner Testhelfer aus test.js)
  S.ev = S.ev || { mode: 'hard' };
  S.event = { round: S.round, k: 'buergerkrieg', row: 0, col: 0 };
  if (!G('payOpts')(S, pi).foodOk) throw new Error('Bürgerkrieg ist nicht aktiv');
  const cost = G('armyCost')(S, pi);
  // Genau die gemeldete Lage: Münzen allein reichen nicht, zusammen mit Nahrung schon
  const c = Math.floor(cost / 2);
  p.res = { sci: 0, food: cost - c, coins: c };
  if (G('available')(S, pi, 'coins') >= cost)
    throw new Error('Testaufbau untauglich – die Münzen allein reichen schon');
  G('tapHex')(cap.r, cap.c);
  const knopf = [...$('sheet-body').querySelectorAll('.opt')]
    .find(b => /Armee bauen/.test(b.textContent));
  if (!knopf) throw new Error('kein Armee-Knopf im Stadtblatt');
  if (knopf.disabled)
    throw new Error('Armee-Knopf gesperrt, obwohl Nahrung + Münzen reichen');
  knopf.onclick();
  if (!G('armiesOf')(S, pi).length) throw new Error('Armee wurde nicht gebaut');
  // Macht-Blatt muss dieselbe Rechnung machen
  p.res = { sci: 0, food: G('powerPrice')(S, pi) - 1, coins: 1 };
  G('powerSheet')();
  const mk = [...$('sheet-body').querySelectorAll('[data-n]')];
  if (!mk.length) throw new Error('Macht-Blatt bietet nichts an, obwohl Nahrung mitzählt');
  G('closeSheet')();
  console.log('       ' + c + ' Münzen + ' + (cost - c) + ' Nahrung bei Kosten ' + cost + ': Knopf frei');
});
step('Nahrungsfenster geht zu Zugbeginn von selbst auf', () => {
  frischesSpiel();
  const S = G('S'), p = G('P')(S);
  p.techs.massenmedien = true;          // seit v64 die einzige Futtertechnologie
  p.res.coins = Math.max(p.res.coins, 5);
  // Ausgangslage selbst herstellen: popFood hängt am Startspieler und war in etwa
  // einem von fünfzehn Läufen 0 (dann gibt es korrekterweise nichts zu entscheiden).
  p.popFood = 3; p.popCovered = 0; p.popCoveredBy = { sci: 0, coins: 0 };
  p.popSpent = { sci: 0, coins: 0 }; p.popDefPart = 0;
  G('closeSheet')();
  if ($('sheet').classList.contains('open')) throw new Error('Blatt war schon offen');
  G('humanTurnStart')();
  if (!$('sheet').classList.contains('open'))
    throw new Error('Nahrungsfenster geht zu Zugbeginn nicht auf');
  if (!/Nahrung diese Runde/.test($('sheet-body').textContent))
    throw new Error('es ist ein anderes Blatt: ' + $('sheet-body').textContent.slice(0, 40));
  // Ist alles gedeckt, gibt es nichts zu entscheiden – dann bleibt es zu
  p.popCovered = p.popFood;
  G('closeSheet')();
  G('humanTurnStart')();
  if ($('sheet').classList.contains('open'))
    throw new Error('Fenster geht auf, obwohl nichts mehr zu entscheiden ist');
  p.popCovered = 0;
  // Ohne die Techs bleibt es ebenfalls zu
  delete p.techs.gentechnik; delete p.techs.massenmedien;
  G('closeSheet')();
  G('humanTurnStart')();
  if ($('sheet').classList.contains('open'))
    throw new Error('ohne Gentechnik/Massenmedien geht trotzdem ein Blatt auf');
  console.log('       mit Tech und offenen Kosten: geht auf · sonst: bleibt zu');
});
step('Nahrungsfenster deckt nur die echten Kosten, kein Umtausch', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S);
  p.techs.massenmedien = true;
  // Saldo +4, Bevölkerung isst 2: es gibt kein Defizit, aber etwas zu verschieben
  p.res = { sci: 0, food: 4, coins: 50 };
  p.foodRaw = 4; p.foodDeficit = 0;
  p.popFood = 2; p.popCovered = 0; p.popCoveredBy = { sci: 0, coins: 0 };
  p.popSpent = { sci: 0, coins: 0 }; p.popDefPart = 0;
  G('foodSheet')();
  const n = [...$('sheet-body').querySelectorAll('[data-k]')].map(b => +b.dataset.n);
  if (!n.length) throw new Error('nichts angeboten, obwohl Kosten offen sind');
  // Eine Münze deckt fünf, offen sind zwei – mehr als eine Münze darf nicht angeboten werden
  if (Math.max(...n) > 1)
    throw new Error('mehr Münzen angeboten als nötig: ' + n.join(','));
  [...$('sheet-body').querySelectorAll('[data-k]')]
    .sort((x, y) => +y.dataset.n - +x.dataset.n)[0].onclick();
  if (p.res.food !== 6) throw new Error('Nahrung falsch: ' + p.res.food + ' statt 6');
  if (p.res.coins !== 49) throw new Error('Münzen falsch: ' + p.res.coins);
  // Jetzt ist alles gedeckt – kein weiterer Umtausch möglich
  if ($('sheet-body').querySelectorAll('[data-k]').length)
    throw new Error('bietet weiteren Umtausch an, obwohl die Kosten gedeckt sind');
  if (G('coverPop')(S, pi, 'coins', 10) === null)
    throw new Error('coverPop lässt über die Kosten hinaus decken');
  if (p.res.food !== 6) throw new Error('doch mehr Nahrung entstanden');
  G('closeSheet')();
  console.log('       50 Münzen, Kosten 2 → genau 1 Münze einsetzbar, Nahrung 4→6');
});
step('Oxford + Singularität zeigt den Siegbildschirm (gemeldeter Fehler)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S);
  // Alle Voraussetzungen der Singularität erfüllen, dann Oxford auslösen
  G('techPool')(S).forEach(t => { if (t.k !== 'singularitaet') p.techs[t.k] = true; });
  delete p.techs.singularitaet;
  p.foodDeficit = 0;                     // auch nach einer Dürre versorgt – sonst ginge seit v120 nichts anderes (Startwert 777)
  if (!G('singularityReady')(p)) throw new Error('Voraussetzungen nicht erfüllt');
  G('applyWonderEffect')(S, pi, G('capitalOf')(S, pi),
    G('WONDERS').find(w => w.k === 'oxford'));
  G('freePickModal')();
  const btn = [...$('ov-body').querySelectorAll('[data-free]')]
    .find(b => b.dataset.free === 'singularitaet');
  if (!btn) throw new Error('Singularität steht bei Oxford nicht zur Wahl');
  btn.onclick();
  // Seit v51 endet ein Forschungssieg am Rundenende, nicht sofort: angemeldet ja,
  // beendet nein – und die Oberfläche darf trotzdem nicht hängen.
  const S2 = G('S');
  if (S2.over) throw new Error('Forschungssieg beendet das Spiel sofort');
  if (!(S2.claims || []).some(c => c.how.startsWith('Forschungssieg')))
    throw new Error('kein Sieganspruch angemeldet');
  if (S2.endRound !== S2.round) throw new Error('Rundenende nicht vorgemerkt');
  if (!/letzte Runde/.test($('hud-round').textContent))
    throw new Error('die Kopfzeile sagt nicht, dass die Runde die letzte ist');
  // Weiterspielbar: die Aktionsleiste muss bedienbar bleiben, kein Spielende-Fenster
  if ($('a-end').disabled) throw new Error('Aktionsleiste gesperrt – hängengeblieben');
  if ($('overlay').classList.contains('show') && /gewinn/.test($('ov-title').textContent))
    throw new Error('Spielende-Fenster obwohl die Runde noch läuft');
  if ($('overlay').classList.contains('show')) G('closeModal')();
  // Runde über die Oberfläche zu Ende spielen: Zug beenden, Bot-Blätter wegklicken
  let guard = 0;
  while (!G('S').over && guard++ < 60) {
    if ($('bot-next')) { $('bot-next').onclick(); continue; }
    if ($('overlay').classList.contains('show')) { G('closeModal')(); continue; }
    if ($('a-end').disabled) throw new Error('Zugende gesperrt, Runde nicht spielbar');
    zugEnde();
    if ($('ov-title') && $('ov-title').textContent === 'Zug beenden')
      $('overlay').querySelector('.btn.primary, .btn.wide').onclick();
  }
  const S3 = G('S');
  if (!S3.over) throw new Error('das Spiel endet nicht am Rundenende');
  if (S3.over.round !== S2.round) throw new Error('es endet in der falschen Runde');
  // v102: das Ergebnis ist der Titel
  if (!/gewinnt$/.test($('ov-title').textContent)) throw new Error('falsches Fenster: ' + $('ov-title').textContent);
  if (!/Forschungssieg/.test($('ov-body').textContent)) throw new Error('Siegart fehlt');
  console.log('       angemeldet in Runde ' + S2.round + ', entschieden am Rundenende');
});
step('Konfetti beim Sieg – klein und selbsträumend', () => {
  const box = window.document.getElementById('confetti');
  if (!box) throw new Error('kein Konfetti nach dem Sieg');
  const n = box.querySelectorAll('i').length;
  if (n < 10 || n > 80) throw new Error(n + ' Schnipsel – das ist nicht mehr klein');
  const css = fs.readFileSync(__dirname + '/css/style.css', 'utf8');
  if (!/#confetti\{[^}]*pointer-events:none/.test(css))
    throw new Error('Konfetti fängt Berührungen ab – „Zurück zum Menü" wäre blockiert');
  if (!/prefers-reduced-motion[^}]*\{\s*#confetti\{display:none\}/.test(css.replace(/\s+/g, ' ').replace(/ \{/g, '{')))
    console.log('       (Hinweis: reduced-motion-Regel nicht gefunden)');
  // Doppelter Aufruf darf nicht stapeln
  G('confetti')('#123456');
  if (window.document.querySelectorAll('#confetti').length !== 1)
    throw new Error('Konfetti stapelt sich');
  window.document.getElementById('confetti').remove();
  console.log('       ' + n + ' Schnipsel, ohne Berührungsfang, kein Stapeln');
});
step('Eisenbahn ohne Rad lässt sich bauen (gemeldeter Fehler)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S);
  p.techs.eisenbahn = true; delete p.techs.rad;      // genau die gemeldete Lage
  p.res.coins = 50;
  const cap = G('capitalOf')(S, pi);
  const feld = G('neighbors')(cap.r, cap.c).find(([r, c]) =>
    G('isLand')(S, r, c) && !G('cityAt')(S, r, c));
  if (!feld) throw new Error('kein freies Nachbarfeld');
  G('tapHex')(feld[0], feld[1]);
  const knopf = [...$('sheet-body').querySelectorAll('.opt')]
    .find(b => /Eisenbahn bauen|Straße bauen/.test(b.textContent));
  if (!knopf) throw new Error('kein Bau-Knopf im Blatt, obwohl Eisenbahn erforscht ist');
  if (knopf.disabled) throw new Error('Bau-Knopf gesperrt');
  if (!/Eisenbahn bauen/.test(knopf.textContent))
    throw new Error('bietet die Straße an, die ohne Rad gar nicht baubar ist');
  if (!/2🪙/.test(knopf.textContent))
    throw new Error('falscher Preis: ' + knopf.textContent.replace(/\s+/g, ' '));
  knopf.onclick();
  if (G('roadLevel')(S, feld[0], feld[1]) !== 2)
    throw new Error('keine Eisenbahn entstanden: Stufe ' + G('roadLevel')(S, feld[0], feld[1]));
  // Mit beiden Techs stehen auf einem leeren Feld beide Knöpfe – und zwei Schritte
  // im offenen Blatt kosten zusammen 2, nicht 3.
  const frei = G('neighbors')(cap.r, cap.c).find(([r, c]) =>
    G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && G('roadLevel')(S, r, c) === 0);
  if (frei) {
    p.techs.rad = true;
    p.res.coins = 10;
    G('tapHex')(frei[0], frei[1]);
    const wege = () => [...$('sheet-body').querySelectorAll('.opt')]
      .filter(b => /Straße bauen|Eisenbahn bauen/.test(b.textContent));
    if (wege().length !== 2)
      throw new Error(wege().length + ' statt 2 Knöpfe bei beiden Technologien');
    const strasse = wege().find(b => /Straße bauen/.test(b.textContent));
    const bahn = wege().find(b => /Eisenbahn bauen/.test(b.textContent));
    if (!/1🪙/.test(strasse.textContent)) throw new Error('Straße kostet nicht 1');
    if (!/2🪙/.test(bahn.textContent)) throw new Error('Eisenbahn-Direktbau kostet nicht 2');
    strasse.onclick();
    if (p.res.coins !== 9) throw new Error('Straße hat nicht 1 gekostet: ' + p.res.coins);
    // Das Blatt muss sich neu gezeichnet haben – sonst steht dort noch der alte Preis
    const bahn2 = wege().find(b => /Eisenbahn bauen/.test(b.textContent));
    if (!bahn2) throw new Error('kein Ausbau-Knopf nach dem Straßenbau');
    if (!/1🪙/.test(bahn2.textContent))
      throw new Error('der Ausbau zeigt noch den alten Preis: ' + bahn2.textContent.replace(/\s+/g, ' '));
    if (wege().some(b => /Straße bauen/.test(b.textContent)))
      throw new Error('die Straße wird weiterhin angeboten, obwohl sie liegt');
    bahn2.onclick();
    if (p.res.coins !== 8)
      throw new Error('zusammen ' + (10 - p.res.coins) + ' Münzen statt 2');
    if (G('roadLevel')(S, frei[0], frei[1]) !== 2) throw new Error('keine Eisenbahn entstanden');
  }
  // Umgekehrt: nur Rad bietet die Straße an und sperrt danach
  const feld2 = G('neighbors')(cap.r, cap.c).find(([r, c]) =>
    G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && G('roadLevel')(S, r, c) === 0);
  if (feld2) {
    delete p.techs.eisenbahn; p.techs.rad = true;
    G('tapHex')(feld2[0], feld2[1]);
    const k2 = [...$('sheet-body').querySelectorAll('.opt')]
      .find(b => /Eisenbahn bauen|Straße bauen/.test(b.textContent));
    if (!/Straße bauen/.test(k2.textContent)) throw new Error('nur Rad bietet nicht die Straße an');
    k2.onclick();
    G('tapHex')(feld2[0], feld2[1]);
    const k3 = [...$('sheet-body').querySelectorAll('.opt')]
      .find(b => /Eisenbahn bauen|Straße bauen/.test(b.textContent));
    if (!k3.disabled) throw new Error('ohne Eisenbahn ist der Ausbau trotzdem freigegeben');
  }
  // Ganz ohne die beiden Technologien gibt es keinen Knopf
  delete p.techs.rad; delete p.techs.eisenbahn;
  const feld3 = G('neighbors')(cap.r, cap.c).find(([r, c]) =>
    G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && G('roadLevel')(S, r, c) === 0);
  if (feld3) {
    G('tapHex')(feld3[0], feld3[1]);
    if ([...$('sheet-body').querySelectorAll('.opt')]
      .some(b => /Eisenbahn bauen|Straße bauen/.test(b.textContent)))
      throw new Error('Bau-Knopf ohne jede Wegetechnologie');
  }
  G('closeSheet')();
  console.log('       nur Eisenbahn → „Eisenbahn bauen" für 2🪙, Stufe 2 gesetzt');
});
step('Wachstum: Nahrung und Münzen zählen nicht doppelt (gemeldeter Fehler)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S);
  const cap = G('capitalOf')(S, pi);
  cap.pop = 1; cap.grown = 0; cap.freeUsed = 0; cap.born = -1;
  // Nahrungsgrenze und Ereignisse aus dem Weg räumen – geprüft wird allein, ob das
  // GELD reicht. Ein Ereignis aus einem früheren Test überlebte sonst gelegentlich
  // („Sturmflut: Diese Stadt kann diese Runde nicht wachsen").
  p.techs.gentechnik = true;
  S.event = null; S.ev = null; delete cap.noGrow;
  const blockiert = G('growBlockReason')(S, pi, cap);
  if (blockiert) throw new Error('Wachstum blockiert aus anderem Grund: ' + blockiert);
  const kosten = G('growPrice')(S, pi, cap);
  const kurs = G('rates')(S, pi).coinsToFood;
  // Die Schwelle selbst bestimmen, statt sie anzunehmen: sie hängt an Reich, Kurs
  // und Fähigkeiten. Erwartet wird kosten.coins + kosten.food * kurs.
  let noetig = null;
  for (let m = 0; m <= 20 && noetig === null; m++) {
    p.res = { sci: 0, food: 0, coins: m };
    if (G('canGrow')(S, pi, cap) === null) noetig = m;
  }
  const soll = kosten.coins + kosten.food * kurs;
  if (noetig !== soll)
    throw new Error(`Schwelle ${noetig} statt ${soll} (Kosten ${JSON.stringify(kosten)}, Kurs ${kurs})`);
  // Eine Münze unter der Schwelle: der Knopf muss gesperrt sein
  if (noetig > 0) {
    p.res = { sci: 0, food: 0, coins: noetig - 1 };
    G('closeSheet')(); G('tapHex')(cap.r, cap.c);
    const k = [...$('sheet-body').querySelectorAll('.opt')]
      .find(b => /Bevölkerungswachstum/.test(b.textContent));
    if (!k) throw new Error('kein Wachstumsknopf im Stadtblatt');
    if (!k.disabled)
      throw new Error(`Wachstum freigegeben mit ${noetig - 1} Münzen, nötig sind ${noetig}`);
  }
  // Genau auf der Schwelle: es geht, und alles wird verbraucht
  p.res = { sci: 0, food: 0, coins: noetig };
  G('closeSheet')(); G('tapHex')(cap.r, cap.c);
  const k2 = [...$('sheet-body').querySelectorAll('.opt')]
    .find(b => /Bevölkerungswachstum/.test(b.textContent));
  if (k2.disabled) throw new Error(`mit ${noetig} Münzen bleibt es gesperrt`);
  k2.onclick();
  if (cap.pop !== 2) throw new Error('Stadt ist nicht gewachsen');
  if (p.res.coins !== 0) throw new Error('falscher Abzug: ' + p.res.coins + ' statt 0');
  G('closeSheet')();
  console.log('       Kosten ' + JSON.stringify(kosten) + ' bei Kurs ' + kurs
    + ' → Schwelle ' + noetig + ' Münzen, darunter gesperrt');
});
step('Handelsrouten erscheinen in der Ertragsübersicht (neue Regel)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S);
  p.techs.rad = true; p.techs.eisenbahn = true;
  const cap = G('capitalOf')(S, pi);
  // Nachbarfeld als zweite Stadt, direkt an der Hauptstadt – kürzestmögliche Route
  const nb = G('neighbors')(cap.r, cap.c).find(([r, c]) =>
    G('isLand')(S, r, c) && !G('cityAt')(S, r, c));
  if (!nb) throw new Error('kein Nachbarfeld für die zweite Stadt');
  S.cities.push({ id: 900, owner: pi, r: nb[0], c: nb[1], pop: 1, cap: false, grown: 0, born: 0 });
  const zeile = () => (G('incomeBreakdown')(S, pi).extra || [])
    .find(e => e.name === 'Handelsrouten');
  if (zeile()) throw new Error('Handelsroute ohne Straße');
  S.roads[G('key')(nb[0], nb[1])] = 1;
  const z1 = zeile();
  if (!z1) throw new Error('Straße erzeugt keine Handelsroute');
  if (JSON.stringify(z1.y) !== '[1,1,1]') throw new Error('falscher Bonus: ' + JSON.stringify(z1.y));
  S.roads[G('key')(nb[0], nb[1])] = 2;
  const z2 = zeile();
  if (JSON.stringify(z2.y) !== '[4,4,4]') throw new Error('Eisenbahn gibt nicht +4 (v96): ' + JSON.stringify(z2.y));
  // Und im Forschungsbogen muss die Zeile sichtbar sein
  $('a-tech').onclick();
  if (!/Handelsrouten/.test($('ov-body').textContent))
    throw new Error('Handelsrouten fehlen in der Ertragsübersicht');
  G('closeModal')();
  /* Bürokratie verdoppelt sie (v86). Seit v88 (Anweisung des Autors) sagt die Übersicht das
     nicht mehr dazu: die Zeile heißt einfach „Handelsrouten", auch auf Englisch. */
  p.techs.buerokratie = true;
  if (JSON.stringify(zeile().y) !== '[8,8,8]') throw new Error('Bürokratie verdoppelt die Handelsroute nicht: ' + JSON.stringify(zeile().y));
  const uebersicht = () => {
    $('a-tech').onclick();
    const reihen = [...$('ov-body').querySelectorAll('.yield-panel .yrow')]
      .map(r => [r.querySelector('.yname').textContent.trim(), r.querySelector('.yvals').textContent.replace(/\s+/g, ' ').trim()]);
    G('closeModal')();
    return reihen;
  };
  const de = uebersicht(), tr = de.find(([n]) => /Handelsrouten/.test(n));
  if (!tr || tr[0] !== 'Handelsrouten') throw new Error('Zeile heißt nicht schlicht „Handelsrouten": ' + de.map(r => r[0]).join(' | '));
  if ((tr[1].match(/8/g) || []).length !== 3) throw new Error('Zeile zeigt nicht dreimal +8: ' + tr[1]);
  if (de.some(([n]) => /Bürokratie/.test(n))) throw new Error('eine Zeile nennt die Bürokratie: ' + de.map(r => r[0]).join(' | '));
  G('switchLang')('en');
  try {
    G('clearMissing')();
    const en = uebersicht();
    if (!en.some(([n]) => n === 'Trade routes')) throw new Error('englisch: ' + en.map(r => r[0]).join(' | '));
    if (en.some(([n]) => /Bureaucracy/.test(n))) throw new Error('englisch nennt die Bürokratie: ' + en.map(r => r[0]).join(' | '));
    const fehlt = G('missingStrings')();
    if (fehlt.length) throw new Error('ohne Übersetzung: ' + fehlt.slice(0, 3).join(' | '));
  } finally { G('switchLang')('de'); }
  delete p.techs.buerokratie;
  console.log('       Straße +1, Eisenbahn +4 (v96), mit Bürokratie +8 ohne Zusatz am Namen, Zeile im Forschungsbogen sichtbar (DE/EN)');
});
step('Techbogen zeigt, was andere Menschen erforschen könnten', () => {
  // Zwei Menschen aufsetzen: der Aufbau macht nur den ersten zum Menschen
  $('m-new').onclick();
  $('setup-list').children[1].querySelector('[data-kind="human"]').onclick();
  [2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
  $('setup-go').onclick();
  const S = G('S'), pi = S.cur;
  if (G('humanCount')(S) < 2) throw new Error('Testaufbau hat keine zwei Menschen');
  const andere = S.players.findIndex((p, i) => i !== pi && p.kind === 'human');
  const bot = S.players.findIndex(p => p.kind === 'bot');
  // Eine Tech, die der andere Mensch verfügbar hat, aber niemand erforscht
  const k = Object.keys(S.players[andere].avail)
    .find(x => S.players[andere].avail[x] && !S.players.some(p => p.techs[x]));
  if (!k) throw new Error('keine passende Technologie gefunden');
  const box = window.document.createElement('div');
  box.innerHTML = G('ownerMarks')(S, k, pi);
  if (!box.querySelector('.owner-mark.can'))
    throw new Error('keine „könnte erforschen"-Marke für den anderen Menschen');
  if (box.querySelectorAll('.owner-mark:not(.can)').length)
    throw new Error('gefüllte Marke, obwohl niemand die Technologie hat');
  // Hat er sie erforscht, wird daraus eine gefüllte Marke
  S.players[andere].techs[k] = true;
  box.innerHTML = G('ownerMarks')(S, k, pi);
  if (box.querySelector('.owner-mark.can'))
    throw new Error('noch als Möglichkeit markiert, obwohl er sie hat');
  if (!box.querySelectorAll('.owner-mark').length) throw new Error('gar keine Marke mehr');
  delete S.players[andere].techs[k];
  // Bots bekommen nie eine Möglichkeits-Marke – sie kennen keine Verfügbarkeiten
  if (bot >= 0) {
    S.players[bot].avail = S.players[bot].avail || {};
    S.players[bot].avail[k] = true;
    box.innerHTML = G('ownerMarks')(S, k, pi);
    const farben = [...box.querySelectorAll('.owner-mark.can')].length;
    if (farben !== 1) throw new Error(farben + ' Möglichkeits-Marken – Bots dürfen keine haben');
  }
  // Die eigene Verfügbarkeit erzeugt keine Marke (sieht man an der Kachel)
  S.players[pi].avail[k] = true;
  box.innerHTML = G('ownerMarks')(S, k, pi);
  if ([...box.querySelectorAll('.owner-mark.can')].length !== 1)
    throw new Error('das eigene Reich wurde mitmarkiert');
  console.log('       „' + k + '": eine Möglichkeits-Marke, keine für Bots oder einen selbst');
});
step('Solo gegen Bots zeigt keine Möglichkeits-Marken', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur;
  if (G('humanCount')(S) !== 1) throw new Error('Testaufbau hat nicht genau einen Menschen');
  const k = Object.keys(S.players[pi].avail).find(x => S.players[pi].avail[x]);
  const box = window.document.createElement('div');
  box.innerHTML = G('ownerMarks')(S, k, pi);
  if (box.querySelector('.owner-mark.can'))
    throw new Error('Möglichkeits-Marke im Solospiel');
  $('a-tech').onclick();
  if (/könnte/.test($('ov-body').textContent))
    throw new Error('die Legende erklärt etwas, das es hier nicht gibt');
  G('closeModal')();
});
step('Hauptmenü zeigt die Versionsnummer', () => {
  const el = $('m-version');
  if (!el) throw new Error('keine Versionszeile im Hauptmenü');
  const txt = el.textContent.trim();
  if (!/^v\d+$/.test(txt)) throw new Error('falsches Format (v102: nur die Nummer): „' + txt + '"');
  if (!txt.includes(G('APP_VERSION'))) throw new Error('zeigt nicht APP_VERSION');
  // Sie darf die Menüknöpfe nicht verdrängen
  if (!$('screen-menu').querySelector('#m-new')) throw new Error('Menüknöpfe fehlen');
  console.log('       ' + txt);
});
// v108: Solange kein Service Worker die Seite hält (erster Einbau läuft oder scheiterte), sagt das Menü es
step('Menü: „nur online", bis die App offline bereitliegt', () => {
  const h = {}, sw = { controller: null, addEventListener: (a, f) => { h[a] = f; }, register: () => Promise.resolve({ active: null }) };
  Object.defineProperty(window.navigator, 'serviceWorker', { configurable: true, value: sw });
  G('swStart')();
  const ver = G('APP_VERSION'), txt = () => $('m-version').textContent;
  if (txt() !== ver + ' · nur online') throw new Error('vor dem Einbau: „' + txt() + '"');
  sw.controller = {};           // Einbau fertig, der Service Worker übernimmt
  h.controllerchange();
  if (txt() !== ver) throw new Error('nach dem Einbau: „' + txt() + '"');
  delete window.navigator.serviceWorker;
  SET('swOffline', null);
});
step('Zugende ist mit Armee in der Stadt gesperrt (nicht nur bestätigungspflichtig)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S);
  const cap = G('capitalOf')(S, pi);
  p.res.coins = 50;
  const e = G('buildArmy')(S, pi, cap);
  if (e) throw new Error('Armee ließ sich nicht bauen: ' + e);
  G('redraw')();
  const runde = S.round, dran = S.cur;
  if (!G('blockingIssues')(S, pi).length) throw new Error('keine Sperre gemeldet');
  // Zweimal versuchen – früher ließ der zweite Versuch durch
  $('a-end').onclick();
  $('a-end').onclick();
  if (G('S').round !== runde || G('S').cur !== dran)
    throw new Error('der Zug wurde trotzdem beendet');
  // Nach dem Herausziehen geht es
  const arm = G('armiesOf')(S, pi).find(a => a.r === cap.r && a.c === cap.c);
  const ziel = G('neighbors')(cap.r, cap.c).find(([r, c]) =>
    G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c));
  arm.mp = G('moveAllowance')(S, pi);
  G('moveArmy')(S, arm, ziel[0], ziel[1]);
  if (G('blockingIssues')(S, pi).length) throw new Error('Sperre bleibt trotz freiem Stadtfeld');
  zugEnde();
  if (G('S').round === runde && G('S').cur === dran)
    throw new Error('der Zug ließ sich danach immer noch nicht beenden');
  console.log('       zweimal blockiert, nach dem Herausziehen frei');
});
step('Hauptmenü ohne Fußzeile (Punkt 3 der Nachbesserung)', () => {
  if ($('screen-menu').querySelector('.foot')) throw new Error('Fußzeile steht noch da');
  if (/Home-Bildschirm/.test($('screen-menu').textContent))
    throw new Error('Hinweis auf den Home-Bildschirm steht noch da');
});
step('Technologiebogen unterscheidet bezahlbar von zu teuer (Punkt 4)', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S);
  // Ausgangslage selbst herstellen statt auf die ausgewürfelte Verfügbarkeit zu hoffen:
  // zwei Technologien mit unterschiedlichen Kosten freischalten und die Wissenschaft
  // exakt auf die billigere setzen. Münzen auf 0, sonst zählen sie 2:1 mit.
  const alle = Object.values(G('TECH_BY_KEY'))
    .filter(t => !p.techs[t.k])
    .sort((a, b) => G('techCost')(S, pi, a) - G('techCost')(S, pi, b));
  const billig = alle[0], teuer = alle[alle.length - 1];
  if (G('techCost')(S, pi, billig) >= G('techCost')(S, pi, teuer))
    throw new Error('keine zwei Technologien mit unterschiedlichen Kosten');
  p.avail[billig.k] = true; p.avail[teuer.k] = true;
  p.res.sci = G('techCost')(S, pi, billig);
  p.res.coins = 0; p.res.food = 0;
  G('techModal')();
  const afford = $('ov-body').querySelectorAll('.tech.avail.afford');
  const costly = $('ov-body').querySelectorAll('.tech.avail.costly');
  if (!afford.length) throw new Error('keine bezahlbare Kachel markiert');
  if (!costly.length) throw new Error('keine zu teure Kachel markiert');
  // Die Einteilung muss der Rechnung folgen, nicht dem Zufall
  const falsch = [...afford].filter(b => b.disabled).length
    + [...costly].filter(b => !b.disabled).length;
  if (falsch) throw new Error(falsch + ' Kacheln sind falsch einsortiert');
  // Keine Kachel ist beides, und nicht verfügbare bleiben außen vor
  if ($('ov-body').querySelectorAll('.tech.afford.costly').length) throw new Error('beides zugleich');
  if ($('ov-body').querySelectorAll('.tech.locked.afford, .tech.locked.costly').length)
    throw new Error('nicht verfügbare Kachel als bezahlbar/zu teuer markiert');
  // Kein zusätzlicher Text – der Unterschied ist rein grafisch
  const woerter = [...afford, ...costly].map(b => b.textContent);
  if (woerter.some(t => /zu teuer|bezahlbar|reicht nicht|leistbar/i.test(t)))
    throw new Error('die Kacheln tragen zusätzlichen Text');
  G('closeModal')();
  // Die drei Stufen müssen sich auch wirklich unterscheiden. jsdom rechnet kein CSS,
  // deshalb wird das Regelwerk selbst geprüft – und zwar genau die Eigenschaft, an der
  // v31 scheiterte: „zu teuer" darf nicht verblassen, sonst sieht es aus wie
  // „nicht verfügbar" (der rote Rand verliert mit der Deckkraft seine Aussage).
  const css = fs.readFileSync(__dirname + '/css/style.css', 'utf8');
  const regel = sel => {
    const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}').exec(css);
    if (!m) throw new Error('Regel fehlt: ' + sel);
    return m[1];
  };
  const opac = sel => { const m = /opacity:([\d.]+)/.exec(regel(sel)); return m ? +m[1] : 1; };
  if (opac('.tech.avail.costly') !== 1)
    throw new Error('zu teure Kacheln sind gedämpft – dann verblasst auch der rote Rand');
  if (opac('.tech.locked') > 0.4)
    throw new Error('nicht verfügbare Kacheln heben sich zu wenig ab');
  if (!/dashed/.test(regel('.tech.avail.costly')))
    throw new Error('zu teure Kacheln sind nicht gestrichelt');
  if (!/var\(--red\)/.test(regel('.tech.avail')))
    throw new Error('verfügbare Kacheln haben keinen roten Rand');
  if (/border-color/.test(regel('.tech.locked')))
    throw new Error('nicht verfügbare Kacheln färben den Rand um – dann fällt der Unterschied weg');
  console.log('       ' + afford.length + ' bezahlbar, ' + costly.length + ' zu teuer, ohne Zusatztext'
    + ' · zu teuer voll deckend, nicht verfügbar bei ' + opac('.tech.locked'));
});
step('Protokoll: Würfe hängen eingeklappt an der Aktionszeile (Punkt 6)', () => {
  const log = [
    { c: 'head', m: 'Runde 1 — England (Bot)' },
    { c: 'roll', m: '🎲 5 — Wachstum (4+)' },
    { c: 'act', m: 'England: Stadt wächst auf 2.' },
    { c: 'roll', m: '🎲 2 — Siedeln (4+)' },
    { c: 'roll', m: '🎲 6 — Siedeln (4+)' },
    { c: 'act', m: 'England: Siedler gründet Stadt.' },
    { c: 'roll', m: '🎲 1 — Armee bauen (4+)' },
  ];
  const h = G('logHtml')(log);
  const box = window.document.createElement('div'); box.innerHTML = h;
  const det = box.querySelectorAll('details.rolls');
  if (det.length !== 3) throw new Error(det.length + ' statt 3 Würfelblöcke');
  if ([...det].some(d => d.hasAttribute('open'))) throw new Error('Block ist aufgeklappt');
  // Eingeklappt sichtbar: die Aktionszeilen, nicht die Würfe
  const summaries = [...det].map(d => d.querySelector('summary').textContent.trim());
  if (!summaries[0].startsWith('England: Stadt wächst auf 2.'))
    throw new Error('erste Zusammenfassung ist nicht die Aktion: ' + summaries[0]);
  if (!summaries[1].startsWith('England: Siedler gründet Stadt.'))
    throw new Error('zwei Würfe hängen nicht an ihrer Aktion: ' + summaries[1]);
  // Der letzte Wurf hat keine Aktion – dann steht der Grund da
  if (!/Armee bauen/.test(summaries[2])) throw new Error('Fehlwurf ohne Grund: ' + summaries[2]);
  // Die Rundenüberschrift bekommt keine Würfe angehängt
  if (box.querySelector('details.rolls summary').textContent.includes('Runde 1'))
    throw new Error('Überschrift eingeklappt');
  // Ausklappen zeigt die Würfe
  if (det[1].querySelectorAll('.logline.roll').length !== 2)
    throw new Error('Würfe fehlen im aufgeklappten Block');
  if (/🎲 5/.test(summaries[0])) throw new Error('Wurf steht schon in der Zusammenfassung');
  // Und im echten Protokoll läuft es genauso
  G('logModal')();
  if (!$('ov-body').querySelector('details.rolls')) throw new Error('Protokoll klappt nichts ein');
  G('closeModal')();
  console.log('       3 Blöcke, eingeklappt sichtbar: „' + summaries[0] + '"');
});
step('Layoutklassen richten sich nach der effektiven Größe, auch gedreht', () => {
  const html = window.document.documentElement;
  const w = window.innerWidth, h = window.innerHeight;
  html.classList.remove('turn');
  G('syncLayout')();
  const quer = html.classList.contains('w-side');
  // Gedreht sind Breite und Höhe vertauscht – die Klassen müssen umschlagen
  html.classList.add('turn');
  Object.defineProperty(window, 'innerWidth', { value: 500, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
  G('syncLayout')();
  if (!html.classList.contains('w-side'))
    throw new Error('gedreht wird die Querlage nicht erkannt (1000 × 500)');
  if (!html.classList.contains('w-wide'))
    throw new Error('gedreht wird die Breite nicht erkannt');
  html.classList.remove('turn');
  G('syncLayout')();
  if (html.classList.contains('w-side'))
    throw new Error('ohne Drehung gilt 500 × 1000 als quer');
  Object.defineProperty(window, 'innerWidth', { value: w, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: h, configurable: true });
  G('applyTurn')();
  console.log('       500 × 1000 gedreht = quer und breit, ungedreht = hochkant'
    + (quer ? '' : ''));
});
step('Querformat wird nur im Spiel erzwungen, nicht im Menü oder Aufbau – seit v102 immer, ohne Schalter', () => {
  const html = window.document.documentElement;
  G('store')('hochciv.noturn', true);   // eine alte Wahl „aus" (bis v101) zählt nicht mehr
  const dreht = id => { G('show')(id); return html.classList.contains('turn'); };
  if (dreht('screen-menu')) throw new Error('Hauptmenü wird gedreht');
  if (dreht('screen-setup')) throw new Error('Aufbaubildschirm wird gedreht');
  if (dreht('screen-editor')) throw new Error('Editor wird gedreht');
  if (!dreht('screen-game')) throw new Error('Spielbildschirm wird nicht gedreht');
  if (G('typeof setTurn') !== 'undefined' || G('typeof turnWanted') !== 'undefined') throw new Error('Schalter gibt es noch');
  G('store')('hochciv.noturn', null);
  console.log('       gedreht: nur screen-game, immer');
});
step('Blatt endet über der Aktionsleiste (Punkt 3, gemessen)', () => {
  frischesSpiel(); G('setBarHeight')();
  const v = window.document.documentElement.style.getPropertyValue('--bar-h');
  if (!v) throw new Error('--bar-h wurde nicht gesetzt');
  if (!/^\d+px$/.test(v)) throw new Error('--bar-h ist kein Pixelmaß: ' + v);
  console.log('       --bar-h = ' + v);
});
/* Gedreht (v87, beim Prüfen gefunden) und vergrößert (v103): --bar-h und --hud-h sind die Höhen der
   Leisten im CSS. Bis v86 stand dort gedreht ihre Breite (in Chromium 1180px), und jedes Blatt lag
   außerhalb des Bildschirms, auch das eines KI-Zugs mit seinem „Weiter". Seit v103 misst
   setBarHeight die Layouthöhe (offsetHeight), die weder Drehung noch Zoom kennt. jsdom kennt kein
   Layout: die Höhen werden vorgegeben (Leiste 53, Kopf 61), das Rechteck dagegen so, wie der Browser
   es gedreht oder gezoomt zeigte – würde es wieder gemessen, fiele es auf. */
step('Gedreht und vergrößert: --bar-h und --hud-h messen die Leisten, nicht ihr Bild (v87, v103)', () => {
  const html = window.document.documentElement, st = html.style;
  const bar = window.document.querySelector('#screen-game .actionbar');
  const hud = window.document.querySelector('#screen-game .hud');
  const w = window.innerWidth, h = window.innerHeight;
  Object.defineProperty(bar, 'offsetHeight', { value: 53, configurable: true });
  Object.defineProperty(hud, 'offsetHeight', { value: 61, configurable: true });
  const masse = (iw, ih, rechteck) => {
    Object.defineProperty(window, 'innerWidth', { value: iw, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: ih, configurable: true });
    bar.getBoundingClientRect = () => rechteck(53); hud.getBoundingClientRect = () => rechteck(61);
    G('syncLayout')();
    return ['--bar-h', '--hud-h', '--ui'].map(v => st.getPropertyValue(v)).join(' ');
  };
  try {
    G('show')('screen-game');
    if (!html.classList.contains('turn')) throw new Error('Spielbildschirm nicht gedreht');
    const hochkant = masse(820, 1180, x => ({ width: x, height: 1180 }));          // iPad hochkant, App dreht sich
    const quer = masse(1180, 820, x => ({ width: 1180, height: x }));              // iPad quer
    const gross = masse(1920, 1080, x => ({ width: 1920, height: x * 1.41 }));     // 1080p, vergrößert
    if (hochkant !== '53px 61px 1') throw new Error('gedreht: ' + hochkant + ' statt 53px 61px 1');
    if (quer !== '53px 61px 1') throw new Error('quer: ' + quer + ' statt 53px 61px 1');
    if (gross !== '53px 61px 1.41') throw new Error('1920 × 1080: ' + gross + ' statt 53px 61px 1.41');
    console.log('       hochkant gedreht ' + hochkant + ' · quer ' + quer + ' · 1080p ' + gross);
  } finally {
    delete bar.getBoundingClientRect; delete hud.getBoundingClientRect;
    delete bar.offsetHeight; delete hud.offsetHeight;
    Object.defineProperty(window, 'innerWidth', { value: w, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: h, configurable: true });
    G('syncLayout')();
  }
});
/* Große Bildschirme (v103, Anweisung des Autors: Symbole auf 1080p und größer zu klein): die ganze
   Oberfläche wächst mit dem Fenster, ein Faktor (--ui). Jedes iPad bleibt bei 1, gedreht auch. */
step('v103: Maßstab großer Bildschirme – iPads 1, darüber nach der knapperen Seite', () => {
  const k = G('uiScale');
  const faelle = [[1180, 820], [1194, 834], [1366, 1024], [1024, 768], [1920, 960], [1920, 1080], [2560, 1300], [3840, 2000]];
  const ist = faelle.map(([w, h]) => k(w, h)).concat([k(1080, 1920, true)]);
  const soll = [1, 1, 1, 1, 1.33, 1.41, 1.81, 2.78, 1];
  if (ist.join() !== soll.join()) throw new Error('Maßstab: ' + ist.join(' · ') + ' statt ' + soll.join(' · '));
  // die Layoutklassen nach der vergrößerten Seite: 1920 × 960 ÷ 1,33 ist weiter breit und quer
  const html = window.document.documentElement, w = window.innerWidth, h = window.innerHeight;
  try {
    Object.defineProperty(window, 'innerWidth', { value: 1920, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 960, configurable: true });
    G('show')('screen-menu');
    const klassen = ['w-wide', 'w-side', 'w-narrow'].filter(c => html.classList.contains(c)).join(' ');
    if (html.style.getPropertyValue('--ui') !== '1.33' || klassen !== 'w-wide w-side') throw new Error('Menü 1920 × 960: --ui ' +
      html.style.getPropertyValue('--ui') + ', Klassen ' + klassen);
  } finally {
    Object.defineProperty(window, 'innerWidth', { value: w, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: h, configurable: true });
    G('syncLayout')();
  }
  console.log('       ' + faelle.map(([w, hh], i) => `${w}×${hh} ${ist[i]}`).join(' · ') + ' · gedreht 1');
});

/* ============================================ Plättchenkarte: Startdreiecke legen */
// Was in der Legephase zu sehen war – nach dem Spielstart wird es gegengeprüft
let merkAvail = null, merkSlot = 0;
const legeHelfer = {
  rcs: () => G('slotRC')(G('placeState').plan, G('placeSeatNow')().slot),
  frei: () => G('placeOptions')(G('placeState').plan, G('placeSeatNow')(), G('placeState').o),
};
// Duell mit zwei Menschen auf der Plättchenkarte
step('Plättchenkarte: Legephase startet statt des Spiels', () => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=duell]').onclick();
  // beide Plätze auf Mensch
  [...$('setup-list').children].forEach(x => x.querySelector('[data-kind="human"]').onclick());
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  const vorher = G('S');
  $('setup-go').onclick();
  if (!$('screen-place').classList.contains('show')) throw new Error('Legebildschirm kommt nicht');
  if (G('S') !== vorher) throw new Error('das Spiel startet schon vor dem Legen');
  const st = G('placeState');
  if (st.queue.length !== 2) throw new Error('nicht beide Menschen in der Warteschlange');
  console.log('       ' + st.plan.name + ', Warteschlange ' + st.queue.length);
});
step('Verdeckt: sichtbar sind nur die offenen Plättchen und das eigene', () => {
  if (!$('overlay').classList.contains('show')) throw new Error('keine Übergabe-Aufforderung');
  $('pl-gate').onclick();
  const felder = $('pl-map').querySelectorAll('[data-r]').length;
  // Zu zweit (v111): 8 Dreiecke, 120 Felder (Mitte bleibt leer) – 6 offene und das eigene zu sehen,
  // das fremde Startdreieck nicht (bis v110 das Sechseck allein: 75 von 90)
  if (felder !== 105) throw new Error('sichtbar sind ' + felder + ' Felder statt 105');
  const hl = $('pl-map').querySelectorAll('[stroke-dasharray="5 4"]').length;
  const erlaubt = legeHelfer.frei().filter(Boolean).length;
  if (hl !== erlaubt) throw new Error(`${hl} Markierungen, aber ${erlaubt} erlaubte Felder`);
  if (erlaubt < 5) throw new Error('kaum ein Feld erlaubt: ' + erlaubt);
  console.log('       ' + felder + ' Felder sichtbar, ' + hl + ' erlaubte Hauptstadtfelder');
});
/* Erst würfeln, dann legen (v66): Der Technologiebogen steht schon in der Legephase
   offen, und was dort steht, muss später im Spiel genauso dastehen. */
step('Legephase: Forschungsseite ist schon zu sehen', () => {
  const st = G('placeState'), seat = G('placeSeatNow')();
  if (!st.setup || !st.setup.avail) throw new Error('nichts vorab ausgewürfelt');
  const meine = st.setup.avail[seat.idx];
  const anzahl = G('TECHS').filter(t => meine[t.k]).length;
  if (!anzahl) throw new Error('kein einziges Feld verfügbar – das kann nicht sein');
  $('pl-tech').onclick();
  if (!$('overlay').classList.contains('show')) throw new Error('Forschungsseite geht nicht auf');
  const kacheln = $('ov-body').querySelectorAll('.tech.avail');
  const wunder = st.cfg.wonders ? $('ov-body').querySelectorAll('.tech.avail').length - anzahl : 0;
  if (kacheln.length - wunder !== anzahl)
    throw new Error(kacheln.length - wunder + ' verfügbare Kacheln statt ' + anzahl);
  if ($('ov-body').querySelector('[data-tech]'))
    throw new Error('in der Legephase lässt sich geforscht werden');
  G('closeModal')();
  // merken, um es nach dem Spielstart gegenzuprüfen
  merkAvail = meine; merkSlot = seat.idx;
  console.log('       ' + anzahl + ' verfügbare Technologien vor dem Legen'
    + (st.cfg.wonders ? ', dazu die Wunderstapel' : ''));
});
step('Legephase: kein Plättchenname, dafür Fähigkeit und Ertragsübersicht', () => {
  const seat = G('placeSeatNow')();
  const note = $('pl-note');
  // 1) kein Plättchenname mehr
  const namen = G('TILE_POOL').map(t => t.n);
  const drin = namen.filter(n => note.textContent.includes(n));
  if (drin.length) throw new Error('Plättchenname in der Zeile: ' + drin.join(','));
  // 2) die Fähigkeit steht da – auch wenn sie ausgelost wurde
  const chip = note.querySelector('.pl-abil');
  const a = G('seatAbil')(seat);
  if (!a) throw new Error('keine Fähigkeit ermittelt');
  if (!chip) throw new Error('Fähigkeit fehlt in der Legephase');
  if (chip.textContent !== a.n) throw new Error('falsche Fähigkeit: ' + chip.textContent);
  if (!chip.getAttribute('title')) throw new Error('kein Wirkungstext als Titel');
  // 3) vor dem Setzen keine Ertragszeile, danach schon
  if (note.querySelector('.pl-yield')) throw new Error('Ertrag schon vor dem Setzen');
  const rcs = legeHelfer.rcs(), frei = legeHelfer.frei();
  const mitte = G('TRI_MIDDLE').find(i => frei[i]);
  G('plTap')(rcs[mitte][0], rcs[mitte][1]);
  const y = $('pl-note').querySelector('.pl-yield');
  if (!y) throw new Error('keine Ertragsübersicht nach dem Setzen');
  if (!/🔬/.test(y.textContent) || !/🌾/.test(y.textContent) || !/🪙/.test(y.textContent))
    throw new Error('Ertragsübersicht ohne die drei Erträge: ' + y.textContent);
  // Mitte-Feld: alle sechs Nachbarn liegen auf dem eigenen Plättchen, also kein Hinweis
  if (/verdeckte/.test(y.textContent))
    throw new Error('Hinweis auf Verdecktes, obwohl das Feld mittig liegt');
  console.log('       ' + chip.textContent + ' · ' + y.textContent.replace(/\s+/g, ' '));
  // Wahl zurücknehmen: die folgenden Schritte prüfen den Zustand vor dem Setzen
  G('placeState').cell = null;
  G('drawPlace')();
  if ($('pl-note').querySelector('.pl-yield')) throw new Error('Ertragszeile bleibt stehen');
});
/* v73: Startfelder, bei denen ein anderes erlaubtes Feld (in irgendeiner Lage) von einem
   Ertrag mehr und von keinem weniger bringt, tragen einen rötlichen Rand. Geprüft wird
   Feld für Feld gegen dominatedCells, in allen drei Lagen, samt Legende und Ertragszeile. */
step('Legephase: dominierte Startfelder sind rötlich umrandet', () => {
  const st = G('placeState'), seat = G('placeSeatNow')();
  const rcs = legeHelfer.rcs(), HEX = G('HEX');
  const tab = G('placeYieldTable')(st.plan, seat, st.cfg.players[seat.idx]);
  const dom = G('dominatedCells')(tab);
  const ort = ([r, c]) => { const [x, y] = G('hexCenter')(r, c, HEX); return `translate(${x},${y})`; };
  let rotGesamt = 0, gewaehlt = false;
  for (let k = 0; k < 3; k++) {
    const o = st.o;
    const ist = [...$('pl-map').querySelectorAll('polygon[stroke="#d0402c"]')]
      .map(p => p.getAttribute('transform')).sort();
    const soll = rcs.filter((_, i) => dom[o][i]).map(ort).sort();
    if (ist.join('|') !== soll.join('|'))
      throw new Error(`Lage ${o + 1}: ${ist.length} rote Ränder, aber ${soll.length} dominierte Felder`);
    // markiert heißt nicht gesperrt: auch unter jedem roten Rand liegt die „erlaubt"-Markierung
    const erlaubt = new Set([...$('pl-map').querySelectorAll('[stroke-dasharray="5 4"]')]
      .map(p => p.getAttribute('transform')));
    if (soll.some(t => !erlaubt.has(t))) throw new Error('ein rot umrandetes Feld ist nicht erlaubt');
    const leg = $('pl-note').querySelector('.pl-dom');
    if (!!leg !== soll.length > 0) throw new Error(`Lage ${o + 1}: Legende passt nicht zu den Rändern`);
    // Ein rotes Feld lässt sich wählen; die Ertragszeile nennt genau die Zahl aus der Tabelle
    const i = dom[o].indexOf(true);
    if (i >= 0 && !gewaehlt) {
      G('plTap')(rcs[i][0], rcs[i][1]);
      if (st.cell !== i) throw new Error('rot umrandetes Feld lässt sich nicht wählen');
      const zeile = $('pl-note').querySelector('.pl-yield').textContent.replace(/\s+/g, ' ');
      if (!zeile.includes(alsText(G('fmtGain')(tab[o][i])))) throw new Error('Ertragszeile ≠ Tabelle: ' + zeile);
      if (/verdeckt/.test(zeile)) throw new Error('alter Hinweis auf verdeckte Nachbarfelder');
      st.cell = null; G('drawPlace')(); gewaehlt = true;
    }
    rotGesamt += soll.length;
    G('placeRotate')();
  }
  if (st.o !== 0) throw new Error('nach drei Drehungen nicht wieder Lage 1');
  const frei = tab.flat().filter(Boolean).length;
  console.log(`       ${rotGesamt} von ${frei} erlaubten Wahlmöglichkeiten (3 Lagen) rot umrandet`);
});
step('Drehen zeigt dasselbe Plättchen in einer anderen Lage', () => {
  const karte = () => G('tileMap')(G('placeState').plan, {
    show: [G('placeSeatNow')().slot], seat: G('placeSeatNow')(), o: G('placeState').o,
  }).rows.join('');
  const a = karte();
  G('placeRotate')();
  if (G('placeState').o !== 1) throw new Error('Lage nicht weitergeschaltet');
  const b = karte();
  if (a === b) throw new Error('Drehen ändert die Karte nicht');
  G('placeRotate')(); G('placeRotate')();
  if (G('placeState').o !== 0) throw new Error('nach drei Mal nicht wieder Lage 1');
  if (karte() !== a) throw new Error('drei Drehungen ergeben nicht die Ausgangslage');
  console.log('       drei Lagen, danach wieder die erste');
});
step('Hauptstadt nur auf erlaubten Feldern des eigenen Plättchens', () => {
  const rcs = legeHelfer.rcs(), frei = legeHelfer.frei();
  // fremdes Feld: der Zustand darf sich nicht ändern (0/0 kann selbst zum eigenen Plättchen gehören)
  G('plTap')(...[[0, 0], [99, 0]].find(([r, c]) => !rcs.some(x => x[0] === r && x[1] === c)));
  if (G('placeState').cell != null) throw new Error('Feld außerhalb des Plättchens angenommen');
  const gesperrt = frei.indexOf(false);
  if (gesperrt >= 0) {
    G('plTap')(rcs[gesperrt][0], rcs[gesperrt][1]);
    if (G('placeState').cell != null) throw new Error('gesperrtes Feld angenommen');
  }
  const gut = frei.indexOf(true);
  G('plTap')(rcs[gut][0], rcs[gut][1]);
  if (G('placeState').cell !== gut) throw new Error('erlaubtes Feld nicht übernommen');
  console.log('       gesperrte Felder: ' + frei.filter(x => !x).length + ' von 15');
});
step('Bestätigen gibt an die zweite Person weiter', () => {
  G('placeConfirm')();
  const st = G('placeState');
  if (st.at !== 1) throw new Error('nicht weitergerückt');
  if (st.done) throw new Error('zu früh aufgedeckt');
  if (!$('overlay').classList.contains('show')) throw new Error('keine zweite Übergabe');
  $('pl-gate').onclick();
  if (st.plan.seats[0].cell == null) throw new Error('erste Wahl nicht gespeichert');
  const felder = $('pl-map').querySelectorAll('[data-r]').length;
  if (felder !== 105) throw new Error('das fremde Plättchen ist zu sehen (' + felder + ')');
});
step('Nach dem letzten Plättchen beginnt gleich das Spiel (v99: ohne Schritt „Spiel beginnen“)', () => {
  const rcs = legeHelfer.rcs(), frei = legeHelfer.frei();
  const gut = frei.indexOf(true);
  G('plTap')(rcs[gut][0], rcs[gut][1]);
  const st = G('placeState');
  G('placeConfirm')();
  if (!st.done || !st.plan.revealed) throw new Error('nicht aufgedeckt');
  if (G('placeState') !== null) throw new Error('die Legephase steht noch – erst ein weiterer Knopf?');
  const S = G('S');
  if (!$('screen-game').classList.contains('show')) throw new Error('Spiel startet nicht');
  if (!S.duel) throw new Error('Duellregeln nicht übernommen');
  /* Die Partie muss genau die Verfügbarkeiten tragen, die in der Legephase zu sehen
     waren. Achtung zur Aussagekraft: Vorabwurf und Partie laufen auf DEMSELBEN Seed,
     also käme heute auch ohne die Übergabe (cfg.avail) dasselbe heraus – diese Probe
     schlägt erst an, wenn sich die Würfelreihenfolge vor Aufbau 3 ändert. Dass die
     Übergabe wirklich greift, prüft test.js mit einer Vorgabe, die kein Würfel ergäbe. */
  const gesehen = merkAvail;
  if (gesehen) {
    const p0 = S.players.find(p => p.slot === merkSlot);
    const jetzt = G('TECHS').filter(t => p0.avail[t.k]).map(t => t.k).sort().join(',');
    const vorher = G('TECHS').filter(t => gesehen[t.k]).map(t => t.k).sort().join(',');
    if (jetzt !== vorher)
      throw new Error('im Spiel steht etwas anderes als beim Legen:\n  ' + vorher + '\n  ' + jetzt);
  }
  if (S.cities.length !== 2) throw new Error('nicht zwei Hauptstädte');
  const [a, b] = S.cities;
  // Seit v73 eine Reihe näher erlaubt: an der Mitte bis auf 2, gemeinsam ist dann nur das
  // Loch. Ein echtes Umlandfeld teilen sich zwei Hauptstädte nie.
  const u0 = G('controlledTiles')(S, a.owner), u1 = G('controlledTiles')(S, b.owner);
  const geteilt = [...u0].filter(k => u1.has(k));
  if (geteilt.length) throw new Error('Hauptstädte teilen sich Umland: ' + geteilt.join(' '));
  if (G('hexDistance')(a.r, a.c, b.r, b.c) < 2) throw new Error('Hauptstädte zu nah beieinander');
  if ($('map').querySelectorAll('[data-r]').length !== 120)
    throw new Error('die Spielkarte zeigt nicht 120 Felder (8 Dreiecke, v111)');
  // Das Loch in der Mitte ist wirklich keines: unpassierbar, nicht antippbar
  const mitte = S.map.rows.findIndex(r => r.includes('X') && /[^X]X[^X]/.test(r));
  if (mitte < 0) throw new Error('kein Loch in der Mitte des Sechsecks');
  console.log('       ' + S.map.name + ', Hauptstadtabstand ' +
    G('hexDistance')(a.r, a.c, b.r, b.c));
});
/* Die gezeichnete Grenze eines Reichs (reichsGrenze, seit v122 ein Band auf der eigenen Seite): je Kante ein
   Trapez, seine vier Ecken – die ersten zwei liegen auf der Feldkante. `lage` 0 ist die volle Farbe, die übrigen
   das Verblassen dahinter, die letzte die tiefste. */
const grenzLagen = pi => [...$('map').querySelectorAll(`[data-reich="${pi}"]`)].reverse();
const grenzStuecke = (pi, lage = 0) => {
  const el = grenzLagen(pi)[lage];
  return el ? el.getAttribute('d').split('Z').filter(Boolean).map(t => t.slice(1).split('L').map(p => p.split(',').map(Number))) : [];
};
/* v73: Eine Stadt am Rand der Plättchenkarte oder am Loch zog ihre Reichsgrenze um die
   leeren Sechsecke dahinter. Geprüft wird die gezeichnete Grenze selbst: jedes Stück muss
   eine Kante zwischen dem Reich (Stadt + echte Nachbarfelder) und dem Rest sein – und
   jede solche Kante muss gezeichnet sein. */
step('Reichsgrenze am Kartenrand und am Loch: nur um echte Felder', () => {
  const S = G('S'), HEX = G('HEX');
  const echt = (r, c) => { const t = G('terrainAt')(S, r, c); return !!t && !G('isOff')(t); };
  const K = (r, c) => r + ',' + c;
  const nb = (r, c) => G('neighbors')(r, c);
  let amRand = null, amLoch = null;
  S.map.rows.forEach((row, r) => [...row].forEach((_, c) => {
    if (!echt(r, c)) return;
    const leer = nb(r, c).filter(([x, y]) => !echt(x, y));
    if (!leer.length) return;
    // am Loch: ein leerer Nachbar, der selbst ringsum echte Felder hat
    if (leer.some(([x, y]) => nb(x, y).every(([u, v]) => echt(u, v)))) amLoch = amLoch || [r, c];
    else amRand = amRand || [r, c];
  }));
  if (!amRand || !amLoch) throw new Error('kein Randfeld bzw. kein Feld am Loch gefunden');
  // Für die Probe steht nur diese eine Stadt auf der Karte – keine fremde Grenze, keine
  // Nachbarstadt, die das Umland verkleinert. Gezeichnet wird trotzdem die echte Karte.
  const pi = S.cur, alt = S.cities, pts = G('hexPoints')(HEX), rund = v => Math.round(v);
  for (const [wo, [r, c]] of [['Rand', amRand], ['Loch', amLoch]]) {
    S.cities = [{ id: 9990, owner: pi, r, c, pop: 1, cap: true, grown: 0, born: 0 }];
    G('redraw')();
    const reich = new Set([K(r, c), ...nb(r, c).filter(([x, y]) => echt(x, y)).map(([x, y]) => K(x, y))]);
    const soll = [];
    for (const k of reich) {
      const [x, y] = k.split(',').map(Number), [cx, cy] = G('hexCenter')(x, y, HEX);
      for (let d = 0; d < 6; d++) {
        const [nx, ny] = G('neighbor')(x, y, d);
        if (reich.has(K(nx, ny))) continue;
        const p1 = pts[(d + 1) % 6], p2 = pts[(d + 2) % 6];
        soll.push(rund(cx + (p1[0] + p2[0]) / 2) + '/' + rund(cy + (p1[1] + p2[1]) / 2));
      }
    }
    const ist = grenzStuecke(pi).map(([a, b]) => rund((a[0] + b[0]) / 2) + '/' + rund((a[1] + b[1]) / 2)).sort();
    if (ist.join() !== soll.sort().join())
      throw new Error(`${wo} ${r}/${c}: ${ist.length} Grenzstücke gezeichnet, ${soll.length} erwartet`);
    console.log(`       Stadt am ${wo} (${r}/${c}): ${reich.size - 1} echte Nachbarn, ${ist.length} Grenzstücke`);
  }
  S.cities = alt; G('redraw')();
});
step('Spielende: Punktetafel und Mensch vor Bot', () => {
  // Vier Reiche, Originalkarte: Platz 1 Mensch, Plätze 2–4 Bots. Die Schritte davor
  // haben Modus und Kartenwahl verstellt, beides wird hier bewusst zurückgesetzt.
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  [1, 2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
  $('setup-go').onclick();
  const S = G('S');
  if (!S || S.over) throw new Error('kein frisches Spiel');
  S.cities.forEach(c => { c.pop = 2; });
  S.players.forEach(p => { p.techs = { rad: true, schrift: true }; });
  const mensch = S.players.findIndex(p => p.kind !== 'bot');
  const bot = S.players.findIndex(p => p.kind === 'bot');
  G('claimVictory')(S, bot, 'Forschungssieg (Singularität)');
  G('claimVictory')(S, mensch, 'Wirtschaftssieg (Test)');
  if (!/letzte Runde/.test(($('hud-round').textContent, G('redraw')(), $('hud-round').textContent)))
    throw new Error('die Kopfzeile nennt die letzte Runde nicht');
  let guard = 0;
  while (!G('S').over && guard++ < 8) G('endTurn')(S);
  if (!S.over) throw new Error('das Spiel endet nicht am Rundenende');
  if (S.over.winner !== mensch) throw new Error('der Mensch gewinnt nicht');
  G('gameOver')();
  const txt = $('ov-body').textContent;
  if (!/Punkte/.test(txt)) throw new Error('keine Punktetafel im Spielende');
  if (!/Mensch/.test(txt)) throw new Error('die Menschenregel wird nicht erklärt');
  const zeilen = $('ov-body').querySelectorAll('table tr').length;
  if (zeilen !== 3) throw new Error('Punktetafel hat ' + zeilen + ' Zeilen statt 3 (Kopf + 2)');
  console.log('       Punktetafel mit 2 Ansprüchen, Sieg an den Menschen');
  G('closeModal')();
});
step('Spielende zeigt immer einen Tipp aus der Sammlung', () => {
  G('gameOver')();
  const tip = $('ov-body').querySelector('.tip');
  if (!tip) throw new Error('kein Tipp am Spielende');
  const TIPS = G('TIPS');
  const text = tip.textContent.replace(/^\s*Tipp\s*/, '').trim();
  if (!TIPS.includes(text)) throw new Error('der Tipp stammt nicht aus TIPS: ' + text.slice(0, 50));
  // Ein Tipp je Partie, nicht je Aufruf: gameOver() kommt aus mehreren Wegen
  const nochmal = (G('gameOver')(), $('ov-body').querySelector('.tip').textContent);
  if (nochmal !== tip.textContent) throw new Error('der Tipp wechselt bei jedem Aufruf');
  console.log('       „' + text.slice(0, 52) + '…“ · bleibt über mehrere Aufrufe gleich');
  G('closeModal')();
});
step('Solo: „Nochmal spielen" startet dieselbe Aufstellung mit ausgelostem Reich', () => {
  // Ein Mensch, drei Bots, Originalkarte – wie im Schritt davor aufgesetzt
  const alt = G('S');
  const menschAlt = alt.players.find(p => p.kind === 'human');
  if (G('humanSeats')(alt).length !== 1) throw new Error('kein Solospiel');
  if (!alt.recipe) throw new Error('kein Rezept im Spielstand');
  G('gameOver')();
  if (!$('go-again')) throw new Error('kein „Nochmal spielen“-Knopf');
  if (!$('go-again').classList.contains('primary'))
    throw new Error('der Knopf ist nicht hervorgehoben');
  if (!$('go-menu')) throw new Error('kein Weg zurück ins Menü');
  // Reihenfolge: erst nochmal spielen, dann das Menü
  const knoepfe = [...$('ov-body').querySelectorAll('button')].map(b => b.id);
  if (knoepfe.indexOf('go-again') > knoepfe.indexOf('go-menu'))
    throw new Error('der Menüknopf steht vor dem Wiederholen');
  $('go-again').onclick();
  const neu = G('S');
  if (neu === alt || neu.over) throw new Error('kein frisches Spiel');
  if (!window.document.getElementById('screen-game').classList.contains('show'))
    throw new Error('das neue Spiel wird nicht gezeigt');
  const menschNeu = neu.players.find(p => p.kind === 'human');
  if (!menschNeu) throw new Error('kein Mensch im neuen Spiel');
  // Ein echtes Reich mit einer Fähigkeit, die dazu gehört
  if (menschNeu.ability === 'zufall') throw new Error('Fähigkeit nicht aufgelöst');
  if (!G('CIV_BY_KEY')[menschNeu.civ].abilities.some(a => a.k === menschNeu.ability))
    throw new Error('Fähigkeit passt nicht zum Reich: ' + menschNeu.civ + '/' + menschNeu.ability);
  if (neu.players.length !== alt.players.length) throw new Error('andere Spielerzahl');
  if (neu.map.name !== alt.map.name) throw new Error('andere Karte: ' + neu.map.name);
  if (!!neu.ev !== !!alt.ev || !!neu.wo !== !!alt.wo) throw new Error('andere Erweiterungen');
  if ($('confetti')) throw new Error('die Schnipsel des alten Spiels liegen noch');
  console.log('       ' + menschAlt.civ + ' → ' + menschNeu.civ +
    ' (' + menschNeu.ability + '), ' + neu.players.length + ' Reiche, ' + neu.map.name);
});
step('Wiederholtes „Nochmal spielen" verteilt die Reiche wirklich', () => {
  /* Der Stolperstein: auf den festen Karten sitzt jede Zivilisation genau einmal. Ein
     einfaches „Zufall" zieht deshalb nur aus dem, was frei ist – bei vier Reichen genau
     das eigene alte, man bekäme jedes Mal dasselbe. Getestet wird also nicht die Absicht,
     sondern das Ergebnis über viele Läufe. */
  const gezogen = new Set();
  for (let i = 0; i < 16; i++) {
    G('rematch')(false);
    const S = G('S');
    gezogen.add(S.players.find(p => p.kind === 'human').civ);
    const civs = S.players.map(p => p.civ);
    if (new Set(civs).size !== civs.length)
      throw new Error('zwei Reiche auf einem Startstern: ' + civs.join(','));
  }
  if (gezogen.size < 3)
    throw new Error('kaum Abwechslung, nur: ' + [...gezogen].join(' · '));
  console.log('       16 Läufe, Reiche des Menschen: ' + [...gezogen].sort().join(' · '));
});
step('Nach einem Sieg eine Stufe schwerer, nach einer Niederlage gleich', () => {
  const S = G('S');
  const mensch = S.players.findIndex(p => p.kind === 'human');
  const bot = S.players.findIndex(p => p.kind === 'bot');
  const gradVor = S.players[bot].diff;
  // Sieg des Menschen
  G('claimVictory')(S, mensch, 'Wirtschaftssieg (Test)');
  let guard = 0;
  while (!G('S').over && guard++ < 8) G('endTurn')(S);
  if (!S.over) throw new Error('das Spiel endet nicht');
  G('gameOver')();
  // v102: die Stufe der nächsten Partie steht im Knopf
  if (!$('go-again').textContent.endsWith(G('diffName')(G('nextDiff')(gradVor))))
    throw new Error('der Sieg kündigt keine höhere Schwierigkeit an: ' + $('go-again').textContent);
  $('go-again').onclick();
  const nachSieg = G('S').players.find(p => p.kind === 'bot').diff;
  if (nachSieg !== G('nextDiff')(gradVor))
    throw new Error(`nach dem Sieg ${nachSieg} statt ${G('nextDiff')(gradVor)}`);
  // Niederlage: derselbe Grad
  const T2 = G('S');
  const botIdx = T2.players.findIndex(p => p.kind === 'bot');
  G('claimVictory')(T2, botIdx, 'Forschungssieg (Test)');
  guard = 0;
  while (!G('S').over && guard++ < 8) G('endTurn')(T2);
  G('gameOver')();
  if (!$('go-again').textContent.endsWith(G('diffName')(nachSieg)))
    throw new Error('auch die Niederlage ändert die Schwierigkeit: ' + $('go-again').textContent);
  $('go-again').onclick();
  const nachNiederlage = G('S').players.find(p => p.kind === 'bot').diff;
  if (nachNiederlage !== nachSieg)
    throw new Error(`nach der Niederlage ${nachNiederlage} statt ${nachSieg}`);
  console.log(`       ${gradVor} → Sieg → ${nachSieg} → Niederlage → ${nachNiederlage}`);
});
step('Am höchsten Grad erhöht auch ein Sieg nicht weiter', () => {
  const S = G('S');
  S.players.forEach(p => { p.diff = 'david'; });
  S.recipe.players.forEach(p => { p.diff = 'david'; });
  const mensch = S.players.findIndex(p => p.kind === 'human');
  S.over = { winner: mensch, winners: [mensch], how: 'Probe', shared: false };
  G('gameOver')();
  const hinweis = $('go-again').textContent;
  if (!hinweis.endsWith(G('diffName')('david'))) throw new Error('nicht der höchste Grad im Knopf: ' + hinweis);
  $('go-again').onclick();
  const jetzt = G('S').players.find(p => p.kind === 'bot').diff;
  if (jetzt !== 'david') throw new Error('über David hinaus erhöht: ' + jetzt);
  console.log('       ' + hinweis);
});
step('Ein Spielstand ohne Rezept zeigt nur den Weg ins Menü', () => {
  // Spielstände aus Fassungen vor „Nochmal spielen" tragen kein Rezept – dort darf der
  // Knopf nicht erscheinen, aber der Tipp schon.
  const S = G('S');
  delete S.recipe;
  const mensch = S.players.findIndex(p => p.kind === 'human');
  S.over = { winner: mensch, winners: [mensch], how: 'Probe', shared: false };
  G('gameOver')();
  if ($('go-again')) throw new Error('Knopf ohne Rezept – womit sollte er neu starten?');
  if (!$('go-menu')) throw new Error('auch der Menüweg fehlt');
  if (!$('ov-body').querySelector('.tip')) throw new Error('der Tipp fehlt');
  console.log('       kein Wiederholen, Menü und Tipp da');
  G('closeModal')();
});
step('Zu mehreren gibt es kein „Nochmal spielen"', () => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  [...$('setup-list').children].slice(0, 2).forEach(x => x.querySelector('[data-kind="human"]').onclick());
  [...$('setup-list').children].slice(2).forEach(x => x.querySelector('[data-kind="bot"]').onclick());
  $('setup-go').onclick();
  const S = G('S');
  if (G('humanSeats')(S).length !== 2) throw new Error('kein Spiel mit zwei Menschen');
  G('claimVictory')(S, S.players.findIndex(p => p.kind === 'human'), 'Wirtschaftssieg (Test)');
  let guard = 0;
  while (!G('S').over && guard++ < 8) G('endTurn')(S);
  G('gameOver')();
  if ($('go-again')) throw new Error('bei zwei Menschen wird ein Reich ausgelost');
  if (!$('ov-body').querySelector('.tip')) throw new Error('aber der Tipp fehlt');
  console.log('       zwei Menschen: nur Menü, Tipp trotzdem da');
  G('closeModal')();
});
step('Plättchenkarte: dieselbe Zivilisation mehrfach wählbar', () => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  const slots = [...$('setup-list').children];
  const picks = slots.map(x => x.querySelector('[data-civpick]'));
  if (picks.some(p => !p)) throw new Error('bei vier Reichen fehlt die Zivilisationswahl');
  // Alle vier Plätze fest setzen: zweimal Russland, das darf hier stehenbleiben
  const setze = (i, k) => {
    const sel = [...$('setup-list').children][i].querySelector('[data-civpick]');
    sel.value = k; sel.onchange();
  };
  ['russland', 'russland', 'england', 'wikinger'].forEach((k, i) => setze(i, k));
  const civs = [...$('setup-list').children].map(x => x.dataset.civ);
  if (civs.join() !== 'russland,russland,england,wikinger')
    throw new Error('die Doppelung wurde aufgelöst: ' + civs.join(','));
  // verschiedene Fähigkeiten für die beiden
  const abil = [...$('setup-list').children].map(x => x.querySelector('[data-abil]'));
  abil[0].value = 'siedler'; abil[0].onchange();
  const cfg = G('startPlayers')();
  if (cfg[0].name !== 'Russland I' || cfg[1].name !== 'Russland II')
    throw new Error('keine Ziffern für die Doppelgänger: ' + cfg.map(p => p.name).join(','));
  if (cfg[0].color === cfg[1].color) throw new Error('beide Russlands in derselben Farbe');
  if (cfg[0].ability === cfg[1].ability) throw new Error('Fähigkeit nicht übernommen');
  // Startspielerliste: erst „Zufällig", dann die Plätze (dort steht die Zivilisation,
  // die Ziffern fallen erst beim Start – die Wahl soll ja nicht vorwegnehmen, wer wer ist)
  const startOpts = [...$('setup-start').options].map(o => o.text);
  if (startOpts[0] !== 'Zufällig') throw new Error('kein Zufall als Startspieler: ' + startOpts[0]);
  if (startOpts.length !== 5) throw new Error('Startspielerliste hat ' + startOpts.length + ' Einträge');
  console.log('       ' + cfg.map(p => (p.name || p.civ) + '/' + p.ability).join(' · '));
});
step('Feste Karte lässt keine zwei gleichen Reiche zu', () => {
  $('setup-map').value = '0'; $('setup-map').onchange();
  const civs = [...$('setup-list').children].map(x => x.dataset.civ);
  if (new Set(civs).size !== 4) throw new Error('doppelte Zivilisation auf fester Karte: ' + civs.join(','));
  const pick = [...$('setup-list').children][1].querySelector('[data-civpick]');
  if (pick) {
    pick.value = civs[0]; pick.onchange();
    const jetzt = [...$('setup-list').children].map(x => x.dataset.civ);
    if (new Set(jetzt).size !== 4) throw new Error('Kollision nicht aufgelöst: ' + jetzt.join(','));
  }
  const cfg = G('startPlayers')();
  if (cfg.some(p => p.name)) throw new Error('ohne Doppelung darf es keine Ziffern geben');
  if (cfg.some(p => p.color)) throw new Error('ohne Doppelung bleibt die eigene Farbe');
  console.log('       ' + [...$('setup-list').children].map(x => x.dataset.civ).join(' · '));
});
step('Zwei gleiche Reiche spielen auf der Plättchenkarte', () => {
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  const setze = (i, k) => {
    const sel = [...$('setup-list').children][i].querySelector('[data-civpick]');
    sel.value = k; sel.onchange();
  };
  ['wikinger', 'wikinger', 'england', 'griechenland'].forEach((k, i) => setze(i, k));
  [...$('setup-list').children].slice(1).forEach(x => x.querySelector('[data-kind="bot"]').onclick());
  $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
  $('setup-go').onclick();
  // ein Mensch: legt selbst, danach wird aufgedeckt und gestartet
  const rcs = legeHelfer.rcs(), frei = legeHelfer.frei();
  G('plTap')(rcs[frei.indexOf(true)][0], rcs[frei.indexOf(true)][1]);
  G('placeConfirm')();            // legt – seit v99 beginnt danach gleich das Spiel
  const S = G('S');
  const wik = S.players.filter(p => p.civ === 'wikinger');
  if (wik.length !== 2) throw new Error('nicht zwei Wikingerreiche im Spiel');
  if (S.cities.length !== 4) throw new Error('nicht vier Hauptstädte');
  if (new Set(S.cities.map(c => c.r + ',' + c.c)).size !== 4)
    throw new Error('zwei Hauptstädte auf demselben Feld');
  const namen = wik.map(p => G('civOf')(p).n);
  if (namen[0] === namen[1]) throw new Error('beide heißen gleich: ' + namen.join(','));
  if (G('civOf')(wik[0]).color === G('civOf')(wik[1]).color)
    throw new Error('beide in derselben Farbe');
  if ($('map').querySelectorAll('[data-r]').length !== 210)
    throw new Error('die Karte hat nicht 210 Felder (14 Dreiecke, seit v111 zu viert)');
  console.log('       ' + S.players.map(p => G('civOf')(p).n).join(' · '));
});
step('Zufall als Zivilisation, Fähigkeit und Startspieler', () => {
  G('__set')('startWanted', null);      // ohne bewusste Wahl gilt die Vorgabe
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  const setze = (i, sel, wert) => {
    const el = [...$('setup-list').children][i].querySelector(sel);
    el.value = wert; el.onchange();
  };
  setze(0, '[data-civpick]', 'zufall');
  setze(1, '[data-civpick]', 'zufall');
  // Bei ausgelostem Reich gibt es nur noch den Zufall – „Grundfähigkeit" ist weg
  const abil0 = [...$('setup-list').children][0].querySelector('[data-abil]');
  if ([...abil0.options].map(o => o.value).join() !== 'zufall')
    throw new Error('Fähigkeitsliste bei Zufall: ' + [...abil0.options].map(o => o.value).join());
  if (!abil0.disabled) throw new Error('Fähigkeitsmenü bei Zufall nicht stillgelegt');
  setze(2, '[data-abil]', 'zufall');            // bekannte Zivilisation, Fähigkeit gelost
  // zwei Menschen ⇒ Startspieler steht auf Zufällig
  [...$('setup-list').children].slice(0, 2).forEach(x => x.querySelector('[data-kind="human"]').onclick());
  [...$('setup-list').children].slice(2).forEach(x => x.querySelector('[data-kind="bot"]').onclick());
  if ($('setup-start').value !== 'zufall')
    throw new Error('bei zwei Menschen ist Zufall nicht vorausgewählt: ' + $('setup-start').value);
  // auflösen: echte Zivilisationen und echte Fähigkeiten
  const alle = CIVS_TEST().map(c => c.k);
  for (let versuch = 0; versuch < 20; versuch++) {
    const cfg = G('startPlayers')();
    if (cfg.some(p => p.civ === 'zufall')) throw new Error('Zufall nicht aufgelöst');
    if (cfg.some(p => !alle.includes(p.civ))) throw new Error('unbekannte Zivilisation');
    if (cfg.some(p => p.ability === 'zufall')) throw new Error('Fähigkeit nicht aufgelöst');
    cfg.forEach(p => {
      if (!G('CIV_BY_KEY')[p.civ].abilities.some(a => a.k === p.ability))
        throw new Error('Fähigkeit passt nicht zur Zivilisation: ' + p.civ + '/' + p.ability);
    });
    if (new Set(cfg.map(p => G('civOf')(p).color)).size !== 4)
      throw new Error('nicht vier verschiedene Farben: ' + cfg.map(p => G('civOf')(p).color).join(','));
  }
  console.log('       aufgelöst, vier verschiedene Farben, Startspieler zufällig');
});
step('Auch bei einem Menschen steht „Zufällig“ als Startspieler (v99)', () => {
  /* Bis v98 war mit nur einem Menschen dieser vorausgewählt; seit v99 (Anweisung des Autors)
     steht immer „Zufällig“, bis jemand etwas anderes wählt – dann bleibt diese Wahl stehen. */
  [...$('setup-list').children].slice(1).forEach(x => x.querySelector('[data-kind="bot"]').onclick());
  $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
  if ($('setup-start').value !== 'zufall')
    throw new Error('mit einem Menschen nicht „Zufällig“: ' + $('setup-start').value);
  $('setup-start').value = '0'; $('setup-start').onchange();
  $('setup-list').children[1].querySelector('[data-kind="ki"]').onclick();
  if ($('setup-start').value !== '0') throw new Error('die bewusste Wahl blieb nicht stehen: ' + $('setup-start').value);
  G('__set')('startWanted', null); G('refreshStart')();
  $('setup-list').children[1].querySelector('[data-kind="bot"]').onclick();
});
step('Doppelte Zivilisation bekommt eine andere Zivilisationsfarbe, keine Schattierung', () => {
  const setze = (i, k) => {
    const el = [...$('setup-list').children][i].querySelector('[data-civpick]');
    el.value = k; el.onchange();
  };
  ['griechenland', 'griechenland', 'england', 'wikinger'].forEach((k, i) => setze(i, k));
  const cfg = G('startPlayers')();
  const farben = cfg.map(p => G('civOf')(p).color);
  const civFarben = CIVS_TEST().map(c => c.color);
  if (new Set(farben).size !== 4) throw new Error('Farben nicht eindeutig: ' + farben.join(','));
  if (!farben.every(f => civFarben.includes(f)))
    throw new Error('keine Zivilisationsfarbe: ' + farben.join(','));
  if (farben[0] !== CIV_BY_KEY_TEST('griechenland').color)
    throw new Error('das erste Griechenland behält sein Blau nicht');
  console.log('       ' + cfg.map(p => (p.name || p.civ) + ' ' + G('civOf')(p).color).join(' · '));
});
step('Technologiebogen: „hat sie" und „könnte sie" sind zu unterscheiden', () => {
  frischesSpiel();
  const S = G('S');
  // Ein zweiter Mensch, damit die Möglichkeit-Marken überhaupt gezeigt werden – und zwar
  // einer, der noch Bot ist (die Reihenfolge im Spiel folgt der Zugfolge, nicht dem Aufbau)
  const zweiter = S.players.findIndex(p => p.kind === 'bot');
  if (zweiter < 0) throw new Error('kein Bot zum Umstellen');
  S.players[zweiter].kind = 'human';
  S.players[zweiter].techs.rad = true;
  S.players[zweiter].avail.schrift = true;
  if (G('humanCount')(S) !== 2) throw new Error('nicht zwei Menschen im Spiel');
  G('techModal')();
  const hat = $('ov-body').querySelectorAll('.owner-mark.has');
  const kann = $('ov-body').querySelectorAll('.owner-mark.can');
  if (!hat.length) throw new Error('keine „hat sie"-Marke');
  if (!kann.length) throw new Error('keine „könnte sie"-Marke');
  // gefüllt gegen leer: die Füllfarbe unterscheidet sich
  const gefuellt = [...hat].every(m => /background:#/.test(m.getAttribute('style')));
  const leer = [...kann].every(m => !/background:#/.test(m.getAttribute('style')));
  if (!gefuellt) throw new Error('„hat sie" ist nicht ausgefüllt');
  if (!leer) throw new Error('„könnte sie" ist ausgefüllt');
  if (![...kann].every(m => m.querySelector('i'))) throw new Error('kein Fragezeichen an der Möglichkeit');
  // seit v122 ohne Legende darüber – was eine Marke heißt, sagt sie beim Zeigen
  if ($('ov-body').querySelector('.owner-legend') || !/ hat sie erforscht$/.test(hat[0].title) || !/ könnte sie erforschen$/.test(kann[0].title))
    throw new Error('Legende oder Hinweis: ' + hat[0].title + ' / ' + kann[0].title);
  console.log(`       ${hat.length} × hat, ${kann.length} × könnte`);
  G('closeModal')();
});
step('Sprachwechsel im Menü: zwei Flaggen, Deutsch als Vorgabe', () => {
  G('show')('screen-menu');
  const flaggen = [...$('m-lang').querySelectorAll('[data-lang]')];
  if (flaggen.length !== 2) throw new Error(flaggen.length + ' Flaggen statt zwei');
  if (flaggen[0].dataset.lang !== 'de' || !flaggen[0].classList.contains('on'))
    throw new Error('Deutsch ist nicht die Vorgabe');
  const deutsch = $('m-new').textContent;
  flaggen[1].onclick();                       // auf Englisch
  if (G('LANG') !== 'en') throw new Error('Sprache nicht gewechselt');
  if ($('m-new').textContent === deutsch) throw new Error('Menütext unverändert');
  if ($('m-new').textContent !== 'New game') throw new Error('Menü: ' + $('m-new').textContent);
  if (window.document.documentElement.lang !== 'en') throw new Error('lang-Attribut nicht gesetzt');
  if (!$('m-lang').querySelector('[data-lang=en]').classList.contains('on'))
    throw new Error('die englische Flagge ist nicht hervorgehoben');
  // Spielobjekte tragen jetzt englische Namen
  if (G('TECH_BY_KEY').schrift.n !== 'Writing') throw new Error('Technologien nicht übersetzt');
  if (G('TERRAIN').G.name !== 'Grassland') throw new Error('Gelände nicht übersetzt');
  console.log('       ' + [...$('#screen-menu') ? [] : []].concat(
    [...window.document.querySelectorAll('#screen-menu .menu-actions button')]
      .map(b => b.textContent.trim())).join(' · '));
});
step('Englischer Aufbau und englische Partie', () => {
  $('m-new').onclick();
  const texte = [...window.document.querySelectorAll('#screen-setup label span')].map(e => e.textContent.trim());
  if (!texte.includes('Map')) throw new Error('Aufbau nicht übersetzt: ' + texte.join(','));
  if (![...$('setup-list').children[0].querySelectorAll('[data-kind]')].some(b => b.textContent === 'Human'))
    throw new Error('Mensch/Bot nicht übersetzt');
  $('setup-map').value = '0'; $('setup-map').onchange();
  [1, 2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
  $('setup-go').onclick();
  const S = G('S');
  if (!S || S.over) throw new Error('kein englisches Spiel gestartet');
  if (!/^Round 1/.test($('hud-round').textContent))
    throw new Error('Kopfzeile: ' + $('hud-round').textContent);
  G('techModal')();
  const kacheln = [...$('ov-body').querySelectorAll('.tech b')].map(b => b.textContent);
  if (!kacheln.includes('Writing')) throw new Error('Technologiebogen nicht übersetzt');
  const theo = [...$('ov-body').querySelectorAll('.tech')].find(b => /Theology/.test(b.textContent));
  if (theo && !/of the population/.test(theo.textContent))
    throw new Error('Wirkungstext nicht übersetzt: ' + theo.textContent);
  G('closeModal')();
  console.log('       ' + kacheln.slice(0, 6).join(' · '));
});
step('Protokoll schreibt neue Zeilen auf Englisch', () => {
  const S = G('S');
  const vorher = S.log.length;
  // seit v115 mit dem Namen der Stadt
  G('log')(S, 'act', G('T')('%s: %s wächst auf %s.', 'Test', 'Testburg', 3));
  const zeile = S.log[S.log.length - 1].m;
  if (!/Testburg grows to/.test(zeile)) throw new Error('Protokollzeile nicht englisch: ' + zeile);
  S.log.length = vorher;
  console.log('       ' + zeile);
});
/* Kein deutsches Wort im englischen Spiel (v122, gemeldet vom Autor: „Protokoll" als Titel, „Neues Spiel —" im
   Protokoll …). Bis v121 suchte der Schritt nach Umlauten und einer Handvoll Wörtern, ließ zwei Funde durchgehen und
   das Protokoll aus. Jetzt zählt jedes Wort, das in deutschen Texten des Spiels vorkommt und in keinem englischen –
   auch in title und aria-label, in den Fragen des Karteneditors und in den Namen exportierter Dateien. */
const deutscheWoerter = (() => {
  let de = null, en = null;
  const worte = t => String(t).replace(/<[^>]*>/g, ' ').toLowerCase().match(/[a-zäöüß]{3,}/g) || [];
  const lerne = (x, ziel) => { if (typeof x === 'string') worte(x).forEach(w => ziel.add(w)); else if (x && typeof x === 'object') Object.values(x).forEach(v => lerne(v, ziel)); };
  return t => {
    if (!de) {
      de = new Set(); en = new Set(['deutsch']);        // der Name der Sprache an ihrer Flagge
      lerne(G('DATA_DE'), de); lerne(Object.keys(G('UI_EN')), de); lerne(G('DATA_EN'), en); lerne(Object.values(G('UI_EN')), en); lerne(G('CITY_NAMES'), en);
    }
    return worte(t).filter(w => /[äöüß]/.test(w) && !en.has(w) || de.has(w) && !en.has(w));
  };
})();
step('Kein deutsches Wort im englischen Spiel – Bildschirme, Fenster, Protokoll, Hinweise beim Zeigen, Editor, Dateinamen', () => {
  if (deutscheWoerter('Protokoll').length !== 1 || deutscheWoerter('Zeilen').length !== 1 || deutscheWoerter('Research').length) throw new Error('der Wortschatz unterscheidet nicht');
  const rest = new Set(), pruefe = (t, wo) => { if (deutscheWoerter(t).length) rest.add(wo + ': ' + t.trim().replace(/\s+/g, ' ').slice(0, 60)); };
  let n = 0;
  // Nur, was zu sehen ist: versteckte Teile und ein geschlossenes Blatt tragen noch den Text, mit dem sie zuletzt
  // gezeichnet wurden – der wird beim nächsten Öffnen ohnehin neu erzeugt.
  const sammle = wo => {
    for (const ort of window.document.querySelectorAll('.screen.show, #overlay.show')) {
      const w = window.document.createTreeWalker(ort, 4);
      for (let k = w.nextNode(); k; k = w.nextNode()) if (!k.parentElement.closest('[hidden], #sheet:not(.open)')) { n++; pruefe(k.nodeValue || '', wo); }
      for (const el of [ort, ...ort.querySelectorAll('*')]) for (const a of ['title', 'aria-label', 'placeholder'])
        if (el.hasAttribute(a) && !el.closest('[hidden], #sheet:not(.open)')) { n++; pruefe(el.getAttribute(a), wo + ' (' + a + ')'); }
    }
  };
  frischesSpiel(); G('closeSheet')();
  const S = G('S'), cap = G('capitalOf')(S, S.cur);
  sammle('Spiel');
  G('techModal')(); sammle('Bogen'); G('closeModal')();
  $('hud-civ').onclick(); sammle('Welt'); G('closeModal')();
  G('logModal')(); sammle('Protokoll'); G('closeModal')();
  $('g-menu').onclick(); sammle('Spielmenü'); G('closeModal')();
  G('rulesModal')(); sammle('Regeln'); G('closeModal')();
  G('tapHex')(cap.r, cap.c); sammle('Stadt'); G('powerSheet')(); sammle('Macht'); G('abilSheet')(true); sammle('Fähigkeiten'); G('foodSheet')(); sammle('Nahrung'); G('closeSheet')();
  zugEnde(); sammle('Blatt eines Bots'); if ($('bot-next')) $('bot-next').onclick();
  G('show')('screen-menu'); sammle('Menü'); $('m-first').onclick(); sammle('Erstes Spiel'); G('closeModal')();
  $('m-new').onclick(); sammle('Aufbau'); $('m-editor').onclick(); sammle('Editor');
  regelnImMenue(() => sammle('Regeln im Menü'));
  // die Fragen nach der Größe der Karte und die Namen der Dateien
  const gefragt = [], geladen = [], echt = [window.prompt, window.document.createElement];
  window.prompt = t => { gefragt.push(t); return null; };
  window.document.createElement = function (t) { const e = echt[1].call(window.document, t); if (t === 'a') e.click = () => geladen.push(e.download); return e; };
  try { G('show')('screen-editor'); G('editorScreen')(); $('ed-size').onclick(); $('ed-export').onclick(); $('g-menu').onclick(); $('mm-export').onclick(); G('closeModal')(); }
  finally { [window.prompt, window.document.createElement] = echt; }
  if (gefragt.join() !== 'Rows,Columns' || geladen.join() !== 'hochzeiv-map.json,hochzeiv-save.json') throw new Error('Editor/Export: ' + gefragt.join() + ' · ' + geladen.join());
  if (rest.size) throw new Error(`${rest.size} deutsche Textstellen: ` + [...rest].slice(0, 6).join(' | '));
  G('show')('screen-menu');
  console.log(`       ${n} Textstellen, kein deutsches Wort`);
  // zurück auf Deutsch für die folgenden Schritte
  G('switchLang')('de');
  if (G('LANG') !== 'de') throw new Error('Rückschalten fehlgeschlagen');
  if ($('m-new').textContent !== 'Neues Spiel') throw new Error('Menü nicht wieder deutsch');
});
step('Ausgeloste Fähigkeit ist im Spiel ablesbar', () => {
  // Wer Zivilisation oder Fähigkeit auslosen lässt, muss im Spiel nachsehen können,
  // was dabei herausgekommen ist – vorher stand das nirgends.
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  const sel = $('setup-list').children[0].querySelector('[data-abil]');
  sel.value = 'zufall'; sel.onchange();
  [1, 2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
  $('setup-go').onclick();
  const S = G('S');
  const ich = S.players.findIndex(p => p.kind !== 'bot');
  const a = G('abilInfo')(S.players[ich]);
  if (!a) throw new Error('keine Fähigkeit ermittelt');
  if (a.k === 'zufall') throw new Error('Zufall nicht aufgelöst');
  // v102: nicht mehr in der Kopfzeile, sondern im Blatt „Fähigkeiten" (Name und Wirkung)
  if ($('hud-name').querySelector('.hud-abil')) throw new Error('Fähigkeit steht noch in der Kopfzeile');
  $('a-abil').onclick();
  const karte = $('sheet-body').querySelector('.abil-card');
  if (!karte || karte.querySelector('b').textContent !== a.n) throw new Error('Blatt zeigt ' + (karte && karte.textContent));
  if (!karte.querySelector('small').textContent) throw new Error('kein Wirkungstext');
  G('closeSheet')();
  // Weltblatt: alle Reiche mit Fähigkeit
  G('worldModal')();
  const rows = [...$('ov-body').querySelectorAll('.civ-row')];
  if (rows.length !== S.players.filter(p => p.kind !== 'barbar').length)
    throw new Error(rows.length + ' Zeilen im Weltblatt');
  const meine = rows.find(r => r.classList.contains('self'));
  if (!meine) throw new Error('das eigene Reich ist nicht hervorgehoben');
  if (!meine.textContent.includes(a.n)) throw new Error('Fähigkeit fehlt im Weltblatt');
  // seit v122 steht bei Bots dort nichts
  const bots = rows.filter(r => !r.querySelector('.civ-a').textContent);
  if (bots.length !== S.players.filter(p => p.kind === 'bot').length) throw new Error(bots.length + ' Reiche ohne Eintrag');
  G('closeModal')();
  // und auf Englisch. Achtung: a ist das Objekt aus CIVS, dessen n beim Sprachwechsel
  // mitwandert – der deutsche Name muss vorher als Zeichenkette festgehalten werden.
  const de = String(a.n);
  G('switchLang')('en'); G('redraw')(); $('a-abil').onclick();
  const en = $('sheet-body').querySelector('.abil-card b').textContent;
  G('closeSheet')();
  if (en === de) { G('switchLang')('de'); throw new Error('Fähigkeitsname wechselt die Sprache nicht: ' + en); }
  G('switchLang')('de'); G('redraw')();
  console.log(`       ausgelost: ${de} · englisch: ${en}`);
});
step('Drei Reiche im Aufbau: nur die Plättchenkarte, Doppelte erlaubt (v99)', () => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=drei]').onclick();
  const slots = [...$('setup-list').children];
  if (slots.length !== 3) throw new Error('nicht drei Plätze, sondern ' + slots.length);
  // Seit v99 (Anweisung des Autors) spielen drei Reiche immer auf der Plättchenkarte: keine
  // Kartenwahl, wie im Duell. Bis v98 standen dort auch die festen Karten.
  const karten = [...$('setup-map').options];
  if (karten.map(o => o.value).join() !== 'plaettchen')
    throw new Error('Kartenauswahl bei drei Reichen: ' + karten.map(o => o.value).join(','));
  if (karten[0].text !== 'Plättchenkarte' || G('TILE_SHAPES')[3].key !== 'tri9') throw new Error('keine 9er-Plättchenkarte: ' + karten[0].text);
  if (!$('setup-map-row').hidden) throw new Error('Kartenzeile bei drei Reichen sichtbar');
  // Plättchenkarte: jeder Platz wählt frei, auch dieselbe Zivilisation zweimal
  const setze = (i, k) => { const el = $('setup-list').children[i].querySelector('[data-civpick]'); el.value = k; el.onchange(); };
  ['griechenland', 'wikinger', 'russland'].forEach((k, i) => setze(i, k));
  setze(0, 'wikinger');
  const jetzt = [...$('setup-list').children].map(x => x.dataset.civ);
  if (jetzt.join() !== 'wikinger,wikinger,russland') throw new Error('Doppelte nicht erlaubt: ' + jetzt.join(','));
  // zurück auf drei verschiedene – die folgenden Schritte rechnen damit
  setze(0, 'griechenland');
  if (new Set([...$('setup-list').children].map(x => x.dataset.civ)).size !== 3) throw new Error('Rückstellung misslang');
  console.log('       ' + jetzt.join(' · ') + ' erlaubt | ' + karten[0].text);
});
step('Drei Reiche spielen auf der Plättchenkarte', () => {
  [...$('setup-list').children].slice(1).forEach(x => x.querySelector('[data-kind="bot"]').onclick());
  $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  $('setup-go').onclick();
  const st = G('placeState');
  if (st.queue.length !== 1) throw new Error('nicht genau ein Mensch in der Warteschlange');
  if (st.plan.seats.filter(x => x.cell != null).length !== 2)
    throw new Error('die Bots haben nicht schon gelegt');
  const rcs = legeHelfer.rcs(), frei = legeHelfer.frei();
  const gut = frei.indexOf(true);
  G('plTap')(rcs[gut][0], rcs[gut][1]);
  G('placeConfirm')();          // legt, deckt auf und beginnt (v99: ohne eigenen Schritt)
  const S = G('S');
  if (S.players.length !== 3) throw new Error('nicht drei Reiche im Spiel');
  if (S.cities.length !== 3) throw new Error('nicht drei Hauptstädte');
  if (S.duel) throw new Error('Duellregeln bei drei Reichen');
  if ($('map').querySelectorAll('[data-r]').length !== 135)
    throw new Error('das große Dreieck hat nicht 135 Felder');
  console.log('       ' + S.map.name + ' · ' + S.map.rows.length + ' × ' + S.map.rows[0].length);
});
/* ============================================ Techtree (v82)
   Der frühere „alternative Techtree" ist der einzige: Mathematik 1 … Schrift 4,
   Bewässerung (seit v119 Bergbau) 1 … Landwirtschaft 5, Chemie 11, Biologie 12, Wiss. Methode 15. Keine Zeile
   mehr im Aufbau. Der alte (bis v81 Standard) lebt nur in Partien weiter, die vor v82 mit
   ihm begonnen wurden. */
// Spalten des Bogens: je Zeitalter vier (Forschung, Produktion, Militär, Spezial), von oben nach unten – seit
// v120 Karten in EINEM Raster, Zeile und Spalte stehen an der Karte (grid-area)
const platzVon = el => el.style.gridArea ? el.style.gridArea.split('/').map(Number) : el.getAttribute('style').match(/grid-area:(\d+)\/(\d+)/).slice(1).map(Number);
const bogenSpalte = i => [...$('ov-body').querySelectorAll('.techgrid .tk')]
  .filter(el => { const t = G('TECH_BY_KEY')[el.dataset.tk]; return t && t.age * 4 + t.f === i; })
  .sort((a, b) => platzVon(a)[0] - platzVon(b)[0])
  .map(b => [b.querySelector('b').textContent, b.querySelector('.c').textContent]);
const techNamen = keys => keys.map(k => G('TECH_BY_KEY')[k].n).join(', ');
// Wirkungstext der Kachel einer Technologie im offenen Bogen
const kachelText = k => {
  const n = G('TECH_BY_KEY')[k].n;
  const kachel = [...$('ov-body').querySelectorAll('.techgrid .tech')].find(b => b.querySelector('b').textContent === n);
  return kachel ? kachel.querySelector('.eff').textContent : null;
};
/* Herrenlose Felder über das Aktionsblatt beanspruchen (v103: kostenlos, COLONY_CLAIMS je Runde;
   bis v102 kaufen für 3 Münzen). Der Mensch ist am Zug und hat Kolonialismus; `n` Felder werden
   der Reihe nach angetippt. Zurück kommt je Feld, was der Knopf zeigte (Punkte offen/alle,
   gesperrt, Unterzeile), dazu die Münzen danach und wie viele Felder dem Reich gehören; danach ist
   die Ausgangslage wiederhergestellt. */
const felderBeanspruchen = n => {
  const S = G('S'), pi = S.players.findIndex(q => q.kind === 'human'), p = S.players[pi];
  S.cur = pi;                                   // der Mensch handelt, nicht ein Bot
  const cap = G('capitalOf')(S, pi);
  p.techs.kolonialismus = true; p.res.coins = 10;
  const frei = G('within')(cap.r, cap.c, 6).filter(([r, c]) => G('terrainAt')(S, r, c) && !G('isOff')(G('terrainAt')(S, r, c)) &&
    !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c) && !S.players.some((_, i) => G('controlledTiles')(S, i).has(G('key')(r, c))));
  if (frei.length < n) throw new Error('zu wenige herrenlose Felder: ' + frei.length);
  const knoepfe = frei.slice(0, n).map(([r, c]) => {
    G('closeSheet')(); G('tapHex')(r, c);
    const knopf = $('sheet-body').querySelector('.opt[data-label="Feld beanspruchen"]');
    if (!knopf) throw new Error('kein Knopf „Feld beanspruchen" im Aktionsblatt');
    const pp = knopf.querySelector('.cost .pips'), sub = knopf.querySelector('small');
    const k = { offen: pp ? pp.querySelectorAll('i.on').length : -1, alle: pp ? pp.querySelectorAll('i').length : -1,
      aus: knopf.disabled, sub: sub ? sub.textContent : '' };
    if (!knopf.disabled) knopf.onclick();
    return k;
  });
  const muenzen = p.res.coins;
  const gehoert = frei.slice(0, n).filter(([r, c]) => (S.bought[pi] || []).includes(G('key')(r, c))).length;
  G('closeSheet')();
  delete p.techs.kolonialismus; S.bought[pi] = []; delete p.claimRound; delete p.claimCount;
  return { knoepfe, muenzen, gehoert };
};
const NEU_FO = ['mathematik', 'astronomie', 'philosophie', 'schrift'];
const NEU_PR = ['bergbau', 'fischerei', 'rad', 'keramik', 'landwirtschaft'];
// Forschung/Industrialisierung – Spalte 8 im Bogen (Zeitalter 2 × 4 Felder + Forschung)
const NEU_FO2 = ['chemie', 'biologie', 'elektrizitaet', 'wiss_methode'];
const ALT_FO = ['schrift', 'mathematik', 'astronomie', 'philosophie'];
const ALT_PR = ['landwirtschaft', 'fischerei', 'rad', 'keramik', 'bergbau'];
const ALT_FO2 = ['wiss_methode', 'chemie', 'elektrizitaet', 'biologie'];
const vierReiche = () => {
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
  [1, 2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
};
// Bogen öffnen, ohne dass Münzen für Wissenschaft einspringen: dann steht auf jeder Kachel
// genau der Preis (v82 zeigt sonst, was tatsächlich abgeht – das prüft ein eigener Schritt).
const bogenMitWissenschaft = () => {
  const S = G('S'), p = S.players[S.cur], merk = Object.assign({}, p.res);
  p.res.sci = 999; $('a-tech').onclick(); p.res = merk;
};
step('Techtree (v82): keine Zeile mehr im Aufbau', () => {
  $('m-new').onclick();
  vierReiche();
  if ($('setup-alttree-row') || $('setup-alttree')) throw new Error('die Zeile „Alternativer Techtree" steht noch im Aufbau');
  if (/Techtree/i.test($('screen-setup').textContent)) throw new Error('der Aufbau nennt noch einen Techtree');
});
step('Techtree: der Bogen zeigt die Leitern nach den Kosten des (einzigen) Techtrees', () => {
  $('setup-go').onclick();
  const S = G('S');
  if (S.oldTree !== false || 'altTree' in S) throw new Error('neue Partie: oldTree ' + S.oldTree + ', altTree ' + S.altTree);
  bogenMitWissenschaft();
  const fo = bogenSpalte(0), pr = bogenSpalte(1);
  if (fo.map(x => x[0]).join(', ') !== techNamen(NEU_FO)) throw new Error('Forschung/Antike: ' + fo.map(x => x.join(' ')).join(', '));
  if (pr.map(x => x[0]).join(', ') !== techNamen(NEU_PR)) throw new Error('Produktion/Antike: ' + pr.map(x => x.join(' ')).join(', '));
  // Auf der Kachel steht, was die Regelmaschine verlangt – und es steigt die Leiter hinauf
  const pi = S.cur;
  const soll = G('techsIn')(0, 0, S).map(t => String(G('techCost')(S, pi, t))).join();
  if (fo.map(x => x[1]).join() !== soll) throw new Error('Kachelkosten ' + fo.map(x => x[1]) + ' ≠ Rechnung ' + soll);
  const fo2 = bogenSpalte(8);
  if (fo2.map(x => x[0]).join(', ') !== techNamen(NEU_FO2))
    throw new Error('Forschung/Industrialisierung: ' + fo2.map(x => x.join(' ')).join(', '));
  const soll2 = NEU_FO2.map(k => String(G('techCost')(S, pi, G('TECH_BY_KEY')[k]))).join();
  if (fo2.map(x => x[1]).join() !== soll2) throw new Error('Kachelkosten ' + fo2.map(x => x[1]) + ' ≠ Rechnung ' + soll2);
  for (let s = 0; s < 16; s++) {
    const k = bogenSpalte(s).map(x => +x[1]).filter(n => !isNaN(n));
    if (k.some((n, i) => i && n < k[i - 1])) throw new Error('Spalte ' + s + ' fällt: ' + k.join(','));
  }
  const ko = kachelText('kolonialismus'), ku = kachelText('kundschafterei');
  if (ko !== '3× pro Runde: ein herrenloses Feld beanspruchen; dort auch ohne Weg gründen') throw new Error('Kolonialismus-Kachel: ' + ko);
  if (ku !== '1 Tech/Runde kopieren (2× Kosten in Münzen)') throw new Error('Kundschafterei-Kachel: ' + ku);
  G('closeModal')();
  console.log('       Forschung: ' + fo.map(x => x.join(' ')).join(', '));
  console.log('       Produktion: ' + pr.map(x => x.join(' ')).join(', '));
  console.log('       Forschung/Industrialisierung: ' + fo2.map(x => x.join(' ')).join(', '));
});
step('Kolonialismus (v103): drei Felder je Runde beanspruchen, kostenlos – die Punkte am Knopf zählen mit', () => {
  const n = G('COLONY_CLAIMS');
  const { knoepfe, muenzen, gehoert } = felderBeanspruchen(n + 1);
  const punkte = knoepfe.map(k => `${k.offen}/${k.alle}${k.aus ? ' aus' : ''}`).join(' ');
  if (punkte !== '3/3 2/3 1/3 0/3 aus') throw new Error('Punkte am Knopf: ' + punkte);
  if (knoepfe.some(k => k.sub)) throw new Error('Unterzeile am Knopf: ' + knoepfe.map(k => k.sub).join(' | '));
  if (muenzen !== 10 || gehoert !== n) throw new Error(`Münzen ${muenzen} (soll 10), dem Reich gehören ${gehoert} von ${n}`);
  console.log('       Punkte ' + punkte + ' · Münzen unverändert · ' + gehoert + ' Felder');
});
/* v104 (gemeldet vom Autor): neben einem fremden beanspruchten Feld wird nicht gegründet – die Karte
   im Gründungsmodus blendet den Platz ab, das Gründungsblatt sagt warum. */
step('v104: Gründungsmodus – kein Platz neben einem fremden Anspruch', () => {
  const S = G('S'), pi = S.players.findIndex(q => q.kind === 'human'), p = S.players[pi];
  S.cur = pi;
  const andere = S.players.findIndex((q, i) => i !== pi && !q.dead);
  const merkRes = Object.assign({}, p.res); p.res = { sci: 0, food: 99, coins: 0 };
  const cap = G('capitalOf')(S, pi), key = G('key');
  // ein freier Platz und daneben ein herrenloses Feld, das der andere beansprucht
  const plaetze = G('within')(cap.r, cap.c, 7).filter(([r, c]) => !G('foundSiteError')(S, pi, r, c));
  let platz = null, feld = null;
  for (const [r, c] of plaetze) {
    feld = G('neighbors')(r, c).find(([a, b]) => { const t = G('terrainAt')(S, a, b);
      return t && !G('isOff')(t) && !G('cityAt')(S, a, b) && !S.players.some((_, i) => G('controlledTiles')(S, i).has(key(a, b))); });
    if (feld) { platz = [r, c]; break; }
  }
  if (!platz) throw new Error('kein Platz mit herrenlosem Nachbarfeld');
  const merkB = S.bought[andere];
  S.bought[andere] = (merkB || []).concat([key(feld[0], feld[1])]);
  try {
    $('a-found').onclick();
    const mark = $('map').querySelector(`[data-rc="${platz[0]}/${platz[1]}"][data-found]`);
    if (!mark || mark.getAttribute('data-found') !== 'nein') throw new Error('Karte: ' + (mark && mark.getAttribute('data-found')) + ' statt nein');
    G('tapHex')(platz[0], platz[1]);
    const knopf = $('sheet-body').querySelector('[data-label="Stadt gründen"]'), grund = $('sheet-body').querySelector('p.sub');
    if (!knopf || !knopf.disabled || !grund || !/Nicht auf oder direkt neben gegnerischem Gebiet/.test(grund.textContent))
      throw new Error('Gründungsblatt: ' + $('sheet-body').textContent);
    console.log(`       Platz ${platz.join('/')} neben dem Anspruch ${feld.join('/')}: abgeblendet, „${grund.textContent}"`);
  } finally {
    G('closeSheet')(); if (G('ui').mode === 'found') $('a-found').onclick();
    S.bought[andere] = merkB || []; p.res = merkRes;
  }
});
step('Techtree: Regelbogen mit den Kosten – im Menü, im Spiel steht die Liste nicht (v122); kein Hinweis auf einen anderen Techtree', () => {
  const zeilen = regelnImMenue(() => {
    if (/Techtree/.test($('ov-body').textContent)) throw new Error('Regelbogen nennt einen Techtree');
    return [...$('ov-body').querySelectorAll('.rule-tech')].map(d => [d.querySelector('b').textContent, d.querySelector('.c').textContent]);
  });
  if (zeilen.length !== G('TECHS').filter(t => !t.wo).length + 1) throw new Error('Regelbogen: ' + zeilen.length + ' Technologien');
  const K = G('TECH_BY_KEY'), reihe = zeilen.map(z => z[0]);
  const kosten = ['schrift', 'mathematik', 'landwirtschaft', 'bergbau']
    .map(k => (zeilen.find(z => z[0] === K[k].n) || [])[1]).join();
  if (kosten !== '4,1,5,1') throw new Error('Regelbogen zeigt ' + kosten);
  if (reihe.indexOf(K.mathematik.n) > reihe.indexOf(K.schrift.n)) throw new Error('Regelbogen: Schrift vor Mathematik');
  if (reihe.indexOf(K.bergbau.n) > reihe.indexOf(K.landwirtschaft.n)) throw new Error('Regelbogen: Landwirtschaft vor Bergbau');
  const kosten2 = ['wiss_methode', 'chemie', 'biologie']
    .map(k => (zeilen.find(z => z[0] === K[k].n) || [])[1]).join();
  if (kosten2 !== '15,11,12') throw new Error('Regelbogen zeigt für Wiss. Methode/Chemie/Biologie ' + kosten2);
  const pos = NEU_FO2.map(k => reihe.indexOf(K[k].n));
  if (pos.some((x, i) => x < 0 || (i && x < pos[i - 1]))) throw new Error('Regelbogen: Industrialisierung nicht nach Kosten');
  G('rulesModal')();
  if ($('ov-body').querySelector('.rule-tech') || /Alle Technologien|Techtree/.test($('ov-body').textContent)) throw new Error('im Spiel steht die Liste noch da');
  if (!/Kontrollzone/.test($('ov-body').textContent)) throw new Error('im Spiel fehlen die übrigen Regeln');
  G('closeModal')();
  $('hud-civ').onclick();
  if (/Techtree/.test($('ov-body').textContent)) throw new Error('Weltblatt nennt einen Techtree');
  G('closeModal')();
  if (/Techtree/.test(G('S').log[0].m)) throw new Error('Protokollkopf: ' + G('S').log[0].m);
  console.log('       Regelbogen Schrift/Mathematik/Landwirtschaft/Bergbau: ' + kosten +
    ' · Wiss. Methode/Chemie/Biologie: ' + kosten2);
});
step('Techtree: „Nochmal spielen" – auch ein Rezept aus v70–v81 mit altTree gibt den heutigen', () => {
  const rec = G('S').recipe;
  if (!rec || 'altTree' in rec) throw new Error('das Rezept trägt noch einen Schalter');
  G('startFromRecipe')(rec);
  if (G('S').oldTree !== false) throw new Error('die neue Partie läuft im alten Techtree');
  for (const schalter of [false, true]) {
    const alt = JSON.parse(JSON.stringify(rec)); alt.altTree = schalter;       // Rezept aus v70–v81
    G('startFromRecipe')(alt);
    if (G('S').oldTree !== false) throw new Error('Rezept mit altTree ' + schalter + ': alter Techtree');
  }
});
step('Techtree: auch der Bogen in der Legephase – und die Partie danach (v101: mit den Siegschwellen des Duells)', () => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=duell]').onclick();       // Duell: immer Plättchen
  $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
  $('setup-list').children[1].querySelector('[data-kind="bot"]').onclick();
  $('setup-go').onclick();
  if (!$('screen-place').classList.contains('show')) throw new Error('keine Legephase');
  $('pl-tech').onclick();
  const fo = bogenSpalte(0).map(x => x[0]).join(', ');
  if (fo !== techNamen(NEU_FO)) throw new Error('Legephase: ' + fo);
  // v101: die Siegschwellen des Duells – bis v100 zeigte die Legephase hier 3/5 und 1/2
  const bogen2 = $('ov-body').textContent;
  const LD = G('victoryLabels')('duell');
  if (!bogen2.includes(`>${LD.theologie} der Bevölkerung zum Sieg`) || !bogen2.includes(`>${LD.un} der Bevölkerung zum Sieg`))
    throw new Error(`Legephase im Duell: Theologie/UN nicht ${LD.theologie} und ${LD.un}`);
  const fo2 = bogenSpalte(8).map(x => x[0]).join(', ');
  if (fo2 !== techNamen(NEU_FO2)) throw new Error('Legephase, Industrialisierung: ' + fo2);
  G('closeModal')();
  const rcs = legeHelfer.rcs(), frei = legeHelfer.frei();
  const gut = frei.indexOf(true);
  G('plTap')(rcs[gut][0], rcs[gut][1]);
  G('placeConfirm')();            // legt – seit v99 beginnt danach gleich das Spiel
  if (!$('screen-game').classList.contains('show')) throw new Error('das Spiel beginnt nicht');
  if (G('S').oldTree !== false) throw new Error('nach dem Legen läuft die Partie im alten Techtree');
  console.log('       Legephase: ' + fo);
});
step('Alter Techtree: eine Partie von v81 läuft mit ihm weiter – Bogen und Weltblatt sagen es', () => {
  $('m-new').onclick();
  vierReiche();
  $('setup-go').onclick();
  // Spielstand wie aus v81 im damaligen Standard: kein oldTree, altTree false
  const v81 = JSON.parse(JSON.stringify(G('S')));
  delete v81.oldTree; v81.altTree = false;
  G('store')('hochciv.save', v81);
  G('show')('screen-menu');
  $('m-continue').onclick();
  const S = G('S');
  if (S.oldTree !== true || 'altTree' in S) throw new Error('geladen: oldTree ' + S.oldTree + ', altTree ' + S.altTree);
  bogenMitWissenschaft();
  const fo = bogenSpalte(0).map(x => x[0]).join(', '), pr = bogenSpalte(1).map(x => x[0]).join(', ');
  const fo2 = bogenSpalte(8).map(x => x[0]).join(', ');
  G('closeModal')();
  if (fo !== techNamen(ALT_FO) || pr !== techNamen(ALT_PR) || fo2 !== techNamen(ALT_FO2))
    throw new Error('Bogen: ' + [fo, pr, fo2].join(' | '));
  $('hud-civ').onclick();
  const welt = $('ov-body').textContent;
  G('closeModal')();
  if (!/Alter Techtree · Schrift 1, Mathematik 2/.test(welt)) throw new Error('Weltblatt nennt ihn nicht');
  // auf Englisch ebenso
  G('switchLang')('en');
  $('hud-civ').onclick();
  const weltEn = $('ov-body').textContent;
  G('closeModal')();
  G('switchLang')('de');
  if (!/Old tech tree · /.test(weltEn)) throw new Error('englisches Weltblatt: ' + weltEn.slice(0, 120));
  console.log('       Forschung: ' + fo);
});

/* ============================================ Kosten am Knopf (v82)
   Ab Werk zeigen die Knöpfe, was tatsächlich abgeht: Gründen für 10 Nahrung mit 8 im
   Vorrat zeigt „8🌾 4🪙". In den Einstellungen („Kosten ohne Umtausch anzeigen") wieder
   nur der Preis. Reicht es nicht oder wird nichts umgetauscht, steht der Preis da. */
step('Kosten (v82): das Beispiel des Autors – 10 Nahrung mit 8 im Vorrat zeigt 8🌾 4🪙', () => {
  // Ohne Ereignisse (v87): Die Häkchen aus den Modulschritten stehen hier noch, und eine
  // Hungersnot der ersten Runde macht Nahrung doppelt so teuer (4 Münzen statt 2) – dann
  // schlugen dieser und der nächste Schritt grundlos an (gesehen beim Prüfen von v87,
  // „8🌾 8🪙" statt „8🌾 4🪙"; vorbestehend, die Ereignisse sind Zufall).
  $('m-new').onclick(); vierReiche();
  const mitEreignis = $('setup-events').checked;
  $('setup-events').checked = false; $('setup-events').onchange();
  $('setup-go').onclick();
  $('setup-events').checked = mitEreignis; $('setup-events').onchange();
  const S = G('S'), p = S.players[S.cur], kt = (...a) => alsText(G('costText')(...a));
  if ('listPrice' in G('prefs')) throw new Error('v102: den Schalter „Kosten ohne Umtausch" gibt es nicht mehr');
  p.res = { sci: 0, food: 8, coins: 10 };
  const fall = [
    [kt({ food: 10 }, '10🌾'), '8🌾 4🪙', 'Beispiel des Autors'],
    [kt({ food: 8 }, '8🌾'), '8🌾', 'genug Nahrung: der Preis'],
    [kt({ food: 13 }, '13🌾'), '8🌾 10🪙', 'alle Münzen'],
    [kt({ food: 14 }, '14🌾'), '14🌾', 'reicht nicht: der Preis'],
    [kt({ food: 2, coins: 3 }, '2🌾 3🪙'), '2🌾 3🪙', 'Wachstum ohne Umtausch'],
  ];
  p.res = { sci: 0, food: 1, coins: 10 };
  fall.push([kt({ food: 2, coins: 3 }, '2🌾 3🪙'), '1🌾 5🪙', 'Wachstum: fehlende Nahrung in Münzen, dazu die Münzkosten']);
  p.res = { sci: 1, food: 0, coins: 10 };
  fall.push([kt({ sci: 3 }, '3'), '1🔬 4🪙', 'Forschung: fehlende Wissenschaft in Münzen']);
  const falsch = fall.filter(([ist, soll]) => ist !== soll);
  if (falsch.length) throw new Error(falsch.map(([ist, soll, was]) => `${was}: „${ist}" statt „${soll}"`).join(' · '));
  // Die Anzeige ist dieselbe Rechnung wie das Bezahlen – und lässt den Vorrat in Ruhe
  p.res = { sci: 0, food: 8, coins: 10 };
  const bez = G('costPaid')(S, S.cur, { food: 10 });
  if (JSON.stringify(p.res) !== JSON.stringify({ sci: 0, food: 8, coins: 10 })) throw new Error('die Vorschau hat bezahlt');
  G('pay')(S, S.cur, 'food', 10);
  if (p.res.food !== 8 - bez.food || p.res.coins !== 10 - bez.coins) throw new Error('Bezahlen weicht von der Anzeige ab');
  console.log('       ' + fall.map(([ist, , was]) => was.split(':')[0] + ' ' + ist).join(' · '));
});
step('Kosten: Gründungsblatt, Karte, Bogen und Stadtblatt zeigen, was abgeht', () => {
  const S = G('S'), pi = S.cur, p = S.players[pi], cap = G('capitalOf')(S, pi);
  // Ein Platz, der mehr Nahrung kostet als da ist, aber mit Münzen bezahlbar bleibt
  p.res = { sci: 0, food: 2, coins: 60 };
  const plaetze = G('within')(cap.r, cap.c, 7).filter(([r, c]) => !G('foundSiteError')(S, pi, r, c));
  const ziel = plaetze.find(([r, c]) => G('foundCost')(S, pi, r, c) > 2);
  if (!ziel) throw new Error('kein Platz, der mehr als 2 Nahrung kostet');
  const kosten = G('foundCost')(S, pi, ziel[0], ziel[1]);
  const soll = `2🌾 ${(kosten - 2) * 2}🪙`;
  $('a-found').onclick();
  // Die Karte bleibt beim Preis – sie dient dem Vergleich der Plätze
  const mark = $('map').querySelector(`[data-rc="${ziel[0]}/${ziel[1]}"][data-found]`);
  if (mark.getAttribute('data-found') !== 'ja' || mark.nextSibling.textContent !== String(kosten))
    throw new Error('Karte: ' + mark.getAttribute('data-found') + ' ' + mark.nextSibling.textContent + ' statt ja ' + kosten);
  G('tapHex')(ziel[0], ziel[1]);
  const knopf = $('sheet-body').querySelector('[data-label="Stadt gründen"]');
  if (knopf.querySelector('.cost').textContent !== soll) throw new Error('Gründungsblatt: ' + knopf.querySelector('.cost').textContent + ' statt ' + soll);
  G('closeSheet')(); $('a-found').onclick();
  // Bogen: eine verfügbare Technologie, die mehr kostet als die Wissenschaft im Vorrat
  p.res = { sci: 1, food: 0, coins: 60 };
  const t = G('researchable')(S, pi).find(x => x.k !== 'singularitaet' && G('techCost')(S, pi, x) > 1);
  if (!t) throw new Error('keine passende Technologie verfügbar');
  const tk = G('techCost')(S, pi, t);
  $('a-tech').onclick();
  const kachel = [...$('ov-body').querySelectorAll('.techgrid .tech')].find(b => b.querySelector('b').textContent === t.n);
  const tsoll = `1🔬 ${(tk - 1) * 2}🪙`;
  if (kachel.querySelector('.c').textContent !== tsoll) throw new Error('Bogen: ' + kachel.querySelector('.c').textContent + ' statt ' + tsoll);
  // nicht verfügbare Kacheln behalten den Preis – dort wäre die Rechnung hypothetisch
  const gesperrt = [...$('ov-body').querySelectorAll('.techgrid .tech.locked .c')].map(x => x.textContent);
  if (!gesperrt.length || gesperrt.some(x => !/^\d+$/.test(x))) throw new Error('gesperrte Kacheln: ' + gesperrt.slice(0, 5).join(', '));
  G('closeModal')();
  // Stadtblatt: Wachstum mit zu wenig Nahrung
  p.res = { sci: 0, food: 0, coins: 60 };
  const preis = G('growPrice')(S, pi, cap);
  G('tapHex')(cap.r, cap.c);
  const wachsen = $('sheet-body').querySelector('[data-label="Bevölkerungswachstum"] .cost').textContent;
  const wsoll = preis.food ? `${preis.food * 2 + preis.coins}🪙` : `${preis.coins}🪙`;
  G('closeSheet')();
  if (!wachsen.endsWith(wsoll) || /🌾/.test(wachsen)) throw new Error('Wachsen: ' + wachsen + ' statt ' + wsoll);
  console.log(`       Gründen ${kosten}🌾 → ${soll} · ${t.n} ${tk} → ${tsoll} · Wachsen ${preis.food}🌾 ${preis.coins}🪙 → ${wachsen}`);
});

step('Karteneditor zeigt Felder außerhalb der Karte', () => {
  G('__set')('customMap', null);
  $('m-editor').onclick();
  const felder = $('ed-map').querySelectorAll('[data-r]').length;
  const zeilen = G('__get')('editMap').rows;
  if (felder !== zeilen.length * zeilen[0].length)
    throw new Error('im Editor fehlen Felder: ' + felder);
  // ein Feld auf X setzen und wieder zurücknehmen
  G('__set')('edTool', 'X');
  G('edTap')(0, 0);
  if (G('__get')('editMap').rows[0][0] !== 'X') throw new Error('X lässt sich nicht setzen');
  if (!$('ed-map').querySelector('[data-r="0"][data-c="0"]'))
    throw new Error('ein X-Feld ist im Editor nicht mehr antippbar');
  G('__set')('edTool', 'G');
  G('edTap')(0, 0);
  if (G('__get')('editMap').rows[0][0] !== 'G') throw new Error('X lässt sich nicht zurücknehmen');
  G('show')('screen-menu');
});

/* ================================================ KI (js/ki.js, v77)
   Dritte Sitzart neben Mensch und Bot. Die KI spielt nach den Regeln für Menschen; hier
   wird die Oberfläche geprüft: Aufbau, Züge mit „Weiter", Legephase, Englisch und
   „Nochmal spielen" mit KI-Stufen. */
const kiAufbau = (mode, kinds, map) => {
  $('m-new').onclick();
  $('setup-mode').querySelector(`[data-mode=${mode}]`).onclick();
  if (map != null) { $('setup-map').value = map; $('setup-map').onchange(); }
  kinds.forEach((k, i) => $('setup-list').children[i].querySelector(`[data-kind="${k}"]`).onclick());
};
step('KI: Aufbau bietet Mensch, KI und Bot – Gegner sind ab Werk die KI', () => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  // frisch zeichnen, damit keine Wahl aus früheren Schritten stehen bleibt
  $('setup-list').innerHTML = ''; G('renderSlots')();
  const plaetze = [...$('setup-list').children];
  const arten = plaetze.map(x => [...x.querySelectorAll('[data-kind]')].map(b => b.dataset.kind).join('/'));
  if (!arten.every(a => a === 'human/ki/bot')) throw new Error('Sitzarten: ' + arten.join(' | '));
  const an = plaetze.map(x => x.querySelector('[data-kind].on').dataset.kind);
  if (an.join(',') !== 'human,ki,ki,ki') throw new Error('Vorgabe ist ' + an.join(','));
  if ($('setup-kilevel-row').hidden) throw new Error('KI-Stufe fehlt, obwohl KI am Tisch sitzt');
  if (!$('setup-diff-row').hidden) throw new Error('Bot-Schwierigkeit steht da, ohne dass ein Bot mitspielt');
  if ($('setup-kilevel').value !== G('KI_DEFAULT_LEVEL')) throw new Error('KI-Stufe ist nicht die Vorgabe');
  if (plaetze[1].querySelector('[data-abil]').disabled) throw new Error('die KI darf keine Fähigkeit wählen');
  plaetze[3].querySelector('[data-kind="bot"]').onclick();
  if ($('setup-diff-row').hidden) throw new Error('mit Bot am Tisch fehlt seine Schwierigkeit');
  if (!plaetze[3].querySelector('[data-abil]').disabled) throw new Error('Bots bekommen eine Fähigkeit');
  plaetze.slice(1).forEach(x => x.querySelector('[data-kind="human"]').onclick());
  if (!$('setup-kilevel-row').hidden || !$('setup-diff-row').hidden)
    throw new Error('ohne KI und Bots stehen ihre Zeilen noch da');
  const opt = [...$('setup-start').options].map(o => o.textContent);
  plaetze[1].querySelector('[data-kind="ki"]').onclick();
  if (![...$('setup-start').options].some(o => /\(KI\)/.test(o.textContent)))
    throw new Error('Startspieler-Liste nennt die KI nicht: ' + opt.join(','));
});
step('KI: Züge laufen über das Blatt mit „Weiter", dann ist wieder der Mensch dran', () => {
  kiAufbau('vier', ['human', 'ki', 'ki', 'ki'], '0');
  $('setup-start').value = '0'; $('setup-start').onchange();
  // Ohne Ereignisse (v83): Die Häkchen aus den Modulschritten stehen hier noch, und ein
  // Ereignis der ersten Runde lässt eine KI zu Recht untätig (gemessen: 23 von 600 ersten
  // KI-Zügen, in v82 mit denselben Startwerten genauso) – unten wird aber geprüft, dass jede
  // gehandelt hat. Der Schritt prüft den Ablauf mit „Weiter", nicht die Ereignisse.
  const mitEreignis = $('setup-events').checked;
  $('setup-events').checked = false; $('setup-events').onchange();
  $('setup-go').onclick();
  $('setup-events').checked = mitEreignis; $('setup-events').onchange();
  const S = G('S');
  if (AUTO(G('P')(S))) throw new Error('das Spiel beginnt nicht beim Menschen');
  zugEnde();
  let n = 0, titel = '';
  while (G('P')(G('S')).kind === 'ki' && !G('S').over && n++ < 6) {
    titel = $('sheet-body').querySelector('h3').textContent;
    if (!/\(KI\)/.test(titel)) throw new Error('Blatt nennt die KI nicht: ' + titel);
    if (!G('ui').botLock) throw new Error('Blatt während des KI-Zugs nicht gesperrt');
    if (!$('bot-next')) throw new Error('kein „Weiter"');
    // wie beim Bot-Zug: kein Gründungsmodus, „Fähigkeiten" zu und ohne Zahl (v87 – die
    // Erträge der KI zeigte der Umschalter bis v86 aus Sicht des Menschen; er ist weg)
    if (!$('a-abil').disabled || !$('a-abil-n').hidden) throw new Error('„Fähigkeiten" ist im KI-Zug frei');
    if (!$('a-found').disabled) throw new Error('„Stadt gründen" ist im KI-Zug frei');
    $('a-found').onclick();
    if (G('ui').mode === 'found') throw new Error('Gründungsmodus im KI-Zug');
    $('bot-next').onclick();
  }
  if (!G('S').over && G('P')(G('S')).kind !== 'human') throw new Error('nach den KI-Zügen ist nicht der Mensch dran');
  // Jede KI hat in ihrem Zug gehandelt: geforscht, ist gewachsen oder hat gegründet. (Bis v77
  // stand hier „hat geforscht" – seit die Stufe Mittel Möglichkeiten übersieht (v78), lässt
  // sie im ersten Zug auch einmal die Forschung aus. Die Partie startet mit Zufallswert.)
  const kis = S.players.map((p, i) => i).filter(i => S.players[i].kind === 'ki');
  const tat = i => Object.keys(S.players[i].techs).length + G('citiesOf')(S, i).length - 1 + G('popOf')(S, i) - G('citiesOf')(S, i).length;
  if (!kis.every(i => tat(i) > 0)) throw new Error('eine KI hat in ihrem Zug nichts getan');
  if (S.armies.some(a => S.players[a.owner].kind === 'ki' && G('cityAt')(S, a.r, a.c)))
    throw new Error('eine KI-Armee steht noch in einer Stadt');
  console.log(`       ${n} KI-Züge · ` + kis.map(i => `${G('civOf')(S.players[i]).n}: ${Object.keys(S.players[i].techs).length} Techs, ${G('citiesOf')(S, i).length} Städte, ${G('popOf')(S, i)} Bev.`).join(', '));
});
/* Gesperrter Bildschirm (v80, gemeldet): der Mensch war am Zug, das Blatt eines KI-Zugs
   aber noch gesperrt – „Weiter" ohne Wirkung, Sheet nicht zu schließen. Auslöser nicht
   nachgestellt; geprüft wird, dass keiner der Wege dorthin mehr hängen bleibt. */
const kiTisch = () => {
  kiAufbau('vier', ['human', 'ki', 'ki', 'ki'], '0');
  $('setup-start').value = '0'; $('setup-start').onchange();
  $('setup-go').onclick();
  return G('S');
};
step('Sperre: „Zug beenden" wirkt nicht, solange das Blatt eines KI-Zugs offen ist', () => {
  const S = kiTisch();
  zugEnde();                               // Mensch beendet, erste KI zieht
  if (!G('ui').botLock || !$('bot-next')) throw new Error('kein gesperrtes KI-Blatt');
  const cur = S.cur, laenge = S.log.length;
  G('endHumanTurn')();                                // käme es doch durch: zweiter Kampf, Zug übersprungen
  if (S.cur !== cur || S.log.length !== laenge) throw new Error('Zug beenden lief während des KI-Blatts');
  while (AUTO(G('P')(S)) && !S.over && $('bot-next')) $('bot-next').onclick();
});
step('Sperre: beginnt der Zug des Menschen, ist ein übrig gebliebenes KI-Blatt weg', () => {
  const S = kiTisch();
  zugEnde();
  // der gemeldete Zustand: Mensch am Zug, KI-Blatt noch gesperrt
  let g = 0;
  while (AUTO(G('P')(S)) && g++ < 8) G('advanceTurn')(S);
  if (!G('ui').botLock || !$('sheet').classList.contains('locked')) throw new Error('Ausgangslage nicht hergestellt');
  G('humanTurnStart')();
  if (G('ui').botLock || $('sheet').classList.contains('locked') || $('sheet').classList.contains('open'))
    throw new Error('die Sperre steht noch');
  if ($('a-end').disabled) throw new Error('„Zug beenden" bleibt gesperrt');
});
step('Sperre: dieselbe KI zieht nicht zweimal (Neuladen mitten im KI-Blatt)', () => {
  const S = kiTisch();
  zugEnde();
  const ki = S.cur;
  const vorher = JSON.stringify(S.players[ki]) + S.armies.length + S.log.length;
  const zeilen = $('sheet-body').querySelectorAll('.logline, details').length;
  // wie nach einem Neuladen: derselbe Spielstand, runBots noch einmal
  G('runBots')();
  if (G('S').cur !== ki) throw new Error('der Zug ist weitergesprungen');
  if (JSON.stringify(S.players[ki]) + S.armies.length + S.log.length !== vorher) throw new Error('die KI hat ein zweites Mal gezogen');
  if ($('sheet-body').querySelectorAll('.logline, details').length !== zeilen) throw new Error('das Blatt zeigt nicht mehr, was sie getan hat');
  while (AUTO(G('P')(S)) && !S.over && $('bot-next')) $('bot-next').onclick();
});
step('Sperre: ein Fehler im KI-Zug hält das Spiel nicht an – er steht im Protokoll', () => {
  const S = kiTisch();
  const echt = G('kiTurn');
  window.__set('kiTurn', () => { throw new Error('Testfehler'); });
  const ce = console.error; console.error = () => { };   // der absichtliche Fehler muss nicht in die Ausgabe
  try { zugEnde(); }
  finally { window.__set('kiTurn', echt); console.error = ce; }
  if (!G('ui').botLock || !$('bot-next')) throw new Error('kein KI-Blatt nach dem Fehler');
  if (!/Interner Fehler.*Testfehler/.test($('sheet-body').textContent)) throw new Error('der Fehler steht nicht im Blatt');
  const fehler = G('UI_ERRORS').splice(0);
  if (fehler.length !== 1) throw new Error('UI_ERRORS: ' + fehler.join(' | '));
  while (AUTO(G('P')(S)) && !S.over && $('bot-next')) $('bot-next').onclick();
  if (!S.over && AUTO(G('P')(S))) throw new Error('danach geht es nicht weiter');
});
step('KI: in der Legephase legt die KI selbst, gefragt wird nur der Mensch', () => {
  kiAufbau('duell', ['human', 'ki']);
  $('setup-go').onclick();
  const st = G('placeState');
  if (!st) throw new Error('keine Legephase');
  if (st.queue.length !== 1) throw new Error(`${st.queue.length} Plätze warten statt einem`);
  const ki = st.plan.seats.find(seat => st.cfg.players[seat.idx].kind === 'ki');
  if (!ki || ki.cell == null) throw new Error('die KI hat nicht gelegt');
  if (!G('placeOptions')(st.plan, ki, ki.o)[ki.cell]) throw new Error('die KI liegt auf einem verbotenen Feld');
  const seat = G('placeSeatNow')();
  const rcs = G('slotRC')(st.plan, seat.slot), ok = G('placeOptions')(st.plan, seat, st.o);
  const i = ok.indexOf(true);
  G('plTap')(rcs[i][0], rcs[i][1]);
  G('placeConfirm')();            // aufdecken und beginnen (v99: ohne eigenen Schritt)
  const S = G('S');
  if (!S || S.cities.length !== 2) throw new Error('das Spiel beginnt nicht mit zwei Hauptstädten');
  let n = 0;
  while (AUTO(G('P')(G('S'))) && !G('S').over && n++ < 3 && $('bot-next')) $('bot-next').onclick();
});
step('KI: auf Englisch heißen Sitzart, Stufe und Blatt „AI"', () => {
  G('switchLang')('en');
  G('clearMissing')();
  kiAufbau('vier', ['human', 'ki', 'ki', 'bot'], '0');
  const knoepfe = [...$('setup-list').children[1].querySelectorAll('[data-kind]')].map(b => b.textContent);
  if (!knoepfe.includes('AI')) throw new Error('Knopf nicht übersetzt: ' + knoepfe.join('/'));
  const stufen = [...$('setup-kilevel').options].map(o => o.textContent);
  if (stufen.join(',') !== 'Easy,Medium,Hard') throw new Error('Stufen: ' + stufen.join(','));
  const zeile = $('setup-kilevel-row').querySelector('span').textContent.trim();
  if (zeile !== 'AI') { G('switchLang')('de'); throw new Error('Zeile: ' + zeile); }
  $('setup-start').value = '0'; $('setup-start').onchange();
  $('setup-go').onclick();
  zugEnde();
  let n = 0, titel = '';
  while (AUTO(G('P')(G('S'))) && !G('S').over && n++ < 6) {
    const h = $('sheet-body').querySelector('h3').textContent;
    if (G('P')(G('S')).kind === 'ki') titel = h;
    $('bot-next').onclick();
  }
  if (!/\(AI\)/.test(titel)) throw new Error('Blatt der KI: ' + titel);
  const fehlt = G('missingStrings')().filter(k => /KI|forscht|greift|verteidigt|flankiert|kauft|baut|gründet|opfert|kopiert|wächst|Rückschau|gratis/.test(k));
  if (fehlt.length) throw new Error('unübersetzt: ' + fehlt.join(' | '));
  G('switchLang')('de');
});
step('KI: „Nochmal spielen" nach einem Sieg eine KI-Stufe schwerer', () => {
  kiAufbau('vier', ['human', 'ki', 'ki', 'ki'], '0');
  $('setup-kilevel').value = 'leicht';
  $('setup-go').onclick();
  const S = G('S');
  const mensch = S.players.findIndex(p => p.kind === 'human');
  if (S.players.find(p => p.kind === 'ki').kiLevel !== 'leicht') throw new Error('Stufe aus dem Aufbau fehlt');
  G('claimVictory')(S, mensch, 'Wirtschaftssieg (Test)');
  let guard = 0;
  while (!G('S').over && guard++ < 8) G('endTurn')(S);
  G('gameOver')();
  const text = $('go-again').textContent;
  if (!text.endsWith(G('kiLevelName')('mittel'))) throw new Error('kein Hinweis auf die nächste KI-Stufe: ' + text);
  $('go-again').onclick();
  const nachher = G('S').players.filter(p => p.kind === 'ki').map(p => p.kiLevel);
  if (!nachher.every(k => k === 'mittel')) throw new Error('nach dem Sieg: ' + nachher.join(','));
  console.log('       leicht → Sieg → ' + nachher[0]);
});

/* CIV_KEYS ist eine gemeinsame Liste, kein frisches Array je Aufruf. Der Aufbau
   schreibt an mehreren Stellen in Schlüssellisten (Doppelungen auflösen, Auslosung) –
   wer dort die gemeinsame Liste nimmt statt einer Kopie, verbiegt sie für die ganze
   Sitzung. Dieser Schritt kommt zuletzt, nachdem der Aufbau vielfach gelaufen ist. */
step('CIV_KEYS ist nach dem ganzen Durchlauf unverändert', () => {
  const ist = G('CIV_KEYS'), soll = G('CIVS').map(c => c.k);
  if (ist.join(',') !== soll.join(','))
    throw new Error('CIV_KEYS wurde verändert: ' + ist.join(',') + ' statt ' + soll.join(','));
});

/* Abgefangene Fehler im Zugablauf (sicher, v80) zählen hier mit: das Spiel läuft dann zwar
   weiter, aber ein Fehler bleibt ein Fehler. */
step('Kontrollzone: wer hineinzieht, hält an – Meldung, und das Blatt sagt warum (v80)', () => {
  const S = kiTisch(), pi = S.cur, feind = (pi + 1) % S.players.length;
  const nb = G('neighbors'), dist = G('hexDistance'), frei = (who, [r, c]) =>
    G('canStop')(S, who, r, c) && G('TERRAIN')[G('terrainAt')(S, r, c)].land;
  S.players[feind].techs.schiesspulver = true;
  // Wache W, Ziel B daneben, Start A zwei Felder von W entfernt – alles freies Land
  let lage = null;
  for (let r = 0; r < 40 && !lage; r++) for (let c = 0; c < 40 && !lage; c++) {
    if (!G('terrainAt')(S, r, c) || !frei(feind, [r, c])) continue;
    for (const B of nb(r, c)) {
      if (lage || !frei(pi, B)) continue;
      const A = nb(...B).find(x => dist(x[0], x[1], r, c) === 2 && frei(pi, x));
      if (A) lage = { W: [r, c], B, A };
    }
  }
  if (!lage) throw new Error('keine passende Lage auf der Karte');
  const a = { id: S.nextId++, owner: pi, r: lage.A[0], c: lage.A[1], mp: 3, born: 0 };
  S.armies.push(a, { id: S.nextId++, owner: feind, r: lage.W[0], c: lage.W[1], mp: 0, born: 0 });
  G('redraw')();
  G('tapHex')(...lage.A);
  const b = [...$('sheet-body').querySelectorAll('.opt')].find(x => /Armee bewegen/.test(x.textContent));
  if (!b || b.disabled) throw new Error('Armee nicht anwählbar');
  b.onclick();
  G('tapHex')(...lage.B);
  if (a.r !== lage.B[0] || a.c !== lage.B[1]) throw new Error('Armee ist nicht ins Zielfeld gezogen');
  if (!a.halted || a.mp !== 0) throw new Error('Armee hält in der Kontrollzone nicht an');
  if (!/Kontrollzone/.test($('toast').textContent)) throw new Error('keine Meldung: ' + $('toast').textContent);
  G('tapHex')(...lage.B);
  const b2 = [...$('sheet-body').querySelectorAll('.opt')].find(x => /Armee bewegen/.test(x.textContent));
  if (!b2 || !b2.disabled || !/Kontrollzone/.test(b2.textContent)) throw new Error('Blatt: ' + (b2 ? b2.textContent : 'kein Knopf'));
  G('closeSheet')();
  console.log('       Wache ' + lage.W + ', Start ' + lage.A + ', angehalten auf ' + lage.B + ' · „' + $('toast').textContent + '"');
});
step('Regelbogen: Bewegung, Straßen, Eisenbahn und Kontrollzone (v81), auch auf Englisch', () => {
  G('rulesModal')();
  const de = $('ov-body').textContent.replace(/\s+/g, ' ');
  for (const t of ['Bewegung, Straßen und Eisenbahn', 'Kontrollzone (Schießpulver)',
    'Eisenbahn 2 Münzen, auf einer Straße 1', 'Die Luftwaffe ignoriert Kontrollzonen',
    'nur eine fremde Stadt unterbricht ihn. Mit Bürokratie zählt das doppelt.'])
    if (!de.includes(t)) throw new Error('fehlt: ' + t);
  // nach dem Absatz zur Nahrung, vor den Geländeerträgen; die Handelsrouten genau einmal
  const pos = ['Die Nahrungsproduktion', 'Bewegung, Straßen und Eisenbahn', 'Handelsrouten: jede eigene Stadt',
    'Kontrollzone (Schießpulver)', 'Geländeerträge je Feld'].map(t => de.indexOf(t));
  if (pos.some((x, i) => x < 0 || (i && x < pos[i - 1]))) throw new Error('Reihenfolge: ' + pos.join(','));
  if (de.split('Handelsrouten: jede eigene Stadt').length !== 2) throw new Error('Handelsrouten nicht genau einmal');
  G('closeModal')();
  G('switchLang')('en');
  try {
    G('clearMissing')();
    G('rulesModal')();
    const en = $('ov-body').textContent.replace(/\s+/g, ' ');
    for (const t of ['Movement, roads and railways', 'Zone of control (Gunpowder)', 'The Air force ignores zones of control',
      'only a foreign city breaks it. With Bureaucracy this counts double.'])
      if (!en.includes(t)) throw new Error('fehlt auf Englisch: ' + t);
    const fehlt = G('missingStrings')();
    if (fehlt.length) throw new Error('ohne Übersetzung: ' + fehlt.slice(0, 3).join(' | '));
    G('closeModal')();
  } finally { G('switchLang')('de'); }
  console.log('       zwei Abschnitte nach der Nahrung, deutsch und englisch vollständig');
});
/* ============================================ Marathon (v83)
   Aufbau → Zufallskarte → Draft mit Karte und Starttechnologien → Spiel. */
const marathonAufbau = kinds => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=marathon]').onclick();
  [...$('setup-list').children].forEach((x, i) => x.querySelector(`[data-kind="${kinds[i]}"]`).onclick());
  $('setup-start').value = '0'; $('setup-start').onchange();
};
step('Marathon (v83): im Aufbau vier Reiche, keine Karten- und Fähigkeitswahl (v102: die Regeln erklären ihn)', () => {
  marathonAufbau(['human', 'ki', 'bot', 'ki']);
  if ($('setup-list').children.length !== 4) throw new Error($('setup-list').children.length + ' Plätze');
  if (!$('setup-map-row').hidden) throw new Error('Kartenwahl sichtbar');
  const civs = [...$('setup-list').children].map(x => x.dataset.civ);
  if (new Set(civs).size !== 4) throw new Error('Zivilisationen doppelt: ' + civs);
  if ([...$('setup-list').querySelectorAll('[data-abilpick]')].some(x => !x.hidden)) throw new Error('Fähigkeitswahl sichtbar');
  G('rulesModal')();
  if (!/Marathon/.test($('ov-body').textContent) || !/draften alle ihre Fähigkeiten/.test($('ov-body').textContent)) throw new Error('die Regeln erklären den Marathon nicht');
  G('closeModal')();
  // zurück zu „Vier Reiche": alles wieder da
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  if ($('setup-list').querySelector('[data-abilpick]').hidden) throw new Error('Vier Reiche: Rest vom Marathon');
});
step('Marathon: Draft – Karte, Starttechnologien, Vorrat 2n + 1, Schlange, die KI wählt selbst', () => {
  marathonAufbau(['human', 'ki', 'bot', 'ki']);
  $('setup-go').onclick();
  if (!$('screen-draft').classList.contains('show')) throw new Error('kein Draft');
  const st = G('draftState'), V = st.V, D = st.D;
  if (!V.marathon || V.map.rows.length !== 24 || V.map.rows[0].length !== 36) throw new Error('keine Marathonkarte');
  if ($('dr-map').querySelectorAll('[data-r]').length !== 24 * 36) throw new Error('Karte nicht gezeichnet');
  if ((D.pool.length + D.at) !== 7) throw new Error('Vorrat ' + (D.pool.length + D.at) + ' statt 7 (drei draftende Reiche)');
  // die Liste nennt jedes Reich mit Starttechnologien
  const reiche = $('dr-players').querySelectorAll('.dr-pl');
  if (reiche.length !== 4) throw new Error(reiche.length + ' Reiche in der Liste');
  V.players.forEach((p, i) => {
    const t = G('TECHS').find(x => p.avail[x.k]);
    if (t && !$('dr-players').textContent.includes(t.n)) throw new Error('Starttechnologie fehlt: ' + t.n);
  });
  // bis der Mensch dran ist, haben die KI gewählt; der Mensch tippt
  let guard = 0;
  while (!G('draftDone')(D) && guard++ < 20) {
    const cur = G('draftCurrent')(D);
    if (V.players[cur].kind !== 'human') throw new Error('eine KI wartet auf Eingabe');
    const b = [...$('dr-pool').querySelectorAll('[data-ab]')].find(x => !x.disabled);
    b.onclick();
  }
  if (!G('draftDone')(D)) throw new Error('Draft endet nicht');
  if ($('dr-go').hidden) throw new Error('kein „Spiel beginnen"');
  const bot = V.players.findIndex(p => p.kind === 'bot');
  if (D.picks[bot].length) throw new Error('der Bot hat gewählt');
  const gewaehlt = V.players.map((p, i) => D.picks[i].length);
  if (gewaehlt.filter(n => n === 2).length !== 3) throw new Error('Wahlen: ' + gewaehlt);
  // Der Bogen jedes Reichs zeigt die Marathonkosten – ohne Rabatt einer Fähigkeit, denn
  // während des Drafts hat noch niemand eine (auch Griechenland nicht seine Grundfähigkeit).
  const papier = G('TECH_BY_KEY').papier;
  const soll = G('techBase')(V, papier);
  if (soll !== papier.c * G('MARATHON_TECH_FACTOR')[papier.age]) throw new Error('Marathonkosten falsch berechnet');
  for (const b of $('dr-players').querySelectorAll('[data-bogen]')) {
    b.onclick();
    const k = [...$('ov-body').querySelectorAll('.tech')].find(x => x.querySelector('b').textContent === papier.n);
    const ist = k && k.querySelector('.c').textContent.trim();
    G('closeModal')();
    if (ist !== String(soll)) throw new Error(`Bogen ${G('civOf')(V.players[+b.dataset.bogen]).n}: Papier ${ist} statt ${soll}`);
  }
  // auf der Draftkarte steht noch keine Armee (Wikinger-Grundfähigkeit ist noch nicht vergeben)
  if (V.armies.length) throw new Error('Armee auf der Draftkarte');
  console.log('       ' + V.players.map((p, i) => G('civOf')(p).n + ': ' + D.picks[i].map(id => G('abilById')(id).n).join('+')).join(' · '));
});
step('Marathon: das Spiel beginnt mit genau dieser Karte und den gedrafteten Fähigkeiten', () => {
  const st = G('draftState'), V = st.V, D = st.D;
  $('dr-go').onclick();
  const S = G('S');
  if (!$('screen-game').classList.contains('show')) throw new Error('kein Spiel');
  if (!S.marathon || JSON.stringify(S.map.rows) !== JSON.stringify(V.map.rows)) throw new Error('andere Karte');
  const falsch = S.players.filter((p, i) => JSON.stringify(G('abilitiesOf')(p)) !== JSON.stringify(D.picks[i]));
  if (falsch.length) throw new Error('Fähigkeiten weichen ab');
  // Das Blatt „Fähigkeiten" des Menschen nennt beide (v102: nicht mehr die Kopfzeile)
  while (AUTO(G('P')(S)) && !S.over && $('bot-next')) $('bot-next').onclick();
  const ich = S.cur;
  const namen = G('abilInfos')(S.players[ich]).map(a => a.n);
  $('a-abil').onclick();
  const karten = [...$('sheet-body').querySelectorAll('.abil-card b')].map(b => b.textContent);
  G('closeSheet')();
  if (namen.length !== 2 || !namen.every(n => karten.includes(n))) throw new Error('Fähigkeiten: ' + karten.join(', '));
  // Regeln: was im Marathon anders ist; die umgerechneten Kosten zeigt der Bogen (v122: nicht mehr die Regeln im Spiel)
  G('rulesModal')();
  const regeln = $('ov-body').textContent;
  G('closeModal')();
  if (!/Marathon · Vier Reiche/.test(regeln) || !regeln.includes('die Singularität ' + G('techBase')(S, G('SINGULARITY')))) throw new Error('Regelbogen ohne Marathon');
  if (!/Marathon/.test(S.log[0].m) || !S.log.some(l => /Fähigkeiten/.test(l.m))) throw new Error('Protokoll nennt Marathon oder Draft nicht');
  // Speichern und Fortsetzen behält alles
  G('saveGame')();
  G('show')('screen-menu'); $('m-continue').onclick();
  const L = G('S');
  if (!L.marathon || JSON.stringify(G('abilitiesOf')(L.players[ich])) !== JSON.stringify(D.picks[ich])) throw new Error('nach dem Fortsetzen anders');
  console.log('       ' + $('hud-name').textContent + ' · ' + S.map.name);
});
step('Marathon (v100): Gründen ohne Grenze je Zug, eroberte Hauptstädte im Weltblatt', () => {
  const S = G('S');
  if (!S.marathon) throw new Error('kein Marathon');
  while (AUTO(G('P')(S)) && !S.over && $('bot-next')) $('bot-next').onclick();
  const ich = S.cur, p = S.players[ich];
  // v84–v99 sperrte „Stadt gründen" nach fünf Gründungen in einem Zug; seit v100 gibt es keine
  // Grenze, auch nicht mit dem Zähler eines alten Spielstands
  p.foundRound = S.round; p.foundCount = 5;
  G('endFoundMode')();
  $('a-found').onclick();
  if (G('ui').mode !== 'found') throw new Error('kein Gründungsmodus');
  if (/je Zug/.test(String(G('canFound')(S, ich, 0, 0)))) throw new Error('Regel nennt eine Grenze');
  G('endFoundMode')();
  delete p.foundRound; delete p.foundCount;
  G('rulesModal')();
  if (/je Zug/.test(window.document.getElementById('ov-body').textContent.match(/Marathon ·[^.]*\./) || '')) throw new Error('die Regeln nennen noch eine Grenze');
  G('closeModal')();
  // Weltblatt: wer wie viele Hauptstädte erobert hat, wer keine mehr hat (ohne echte Eroberung
  // nachgestellt – die Regel selbst prüft test.js)
  const andere = S.players.findIndex((x, i) => i !== ich && x.kind !== 'bot');
  const kap = G('capitalOf')(S, andere);
  p.capTaken = [andere]; kap.cap = false;
  try {
    $('hud-civ').onclick();
    const txt = $('ov-body').textContent;
    G('closeModal')();
    if (!/1 von 2 Hauptstädten erobert/.test(txt)) throw new Error('Weltblatt ohne Stand: ' + txt.slice(0, 200));
    if (!/ohne Hauptstadt/.test(txt)) throw new Error('Weltblatt nennt das Reich ohne Hauptstadt nicht');
  } finally { delete p.capTaken; kap.cap = true; }
  G('redraw')();
});
step('Marathon (v85, v97, v100, v101): Regelbogen und Bogen mit doppeltem Rabatt, Freie Forschung wie sonst, Startausgleich, ohne Gründungsgrenze, Siegschwellen zu viert', () => {
  const S = G('S');
  if (!S.marathon) throw new Error('kein Marathon');
  const L4 = G('victoryLabels')('vier');      // die Schwellen zu viert, aus der Tabelle (v102)
  const soll = {
    de: ['Techs 2/2/4/4/10 günstiger (je Zeitalter, im Marathon doppelt)',
      '2× pro Partie, höchstens 1× pro Runde: eine erforschbare Technologie beliebigen Zeitalters umsonst erforschen, auch die Singularität',
      `mehr als ${L4.base} der Weltbevölkerung (UN ${L4.un}, Theologie ${L4.theologie};`,
      'Startausgleich: Im allerersten Zug bekommen der Zweite, Dritte und Vierte',
      'geprüft am Ende jeder Runde, wenn alle gleich oft gezogen haben',
      'Griechenlands Rabatt und die Wissenschaftliche Methode zählen 2-fach. Der Militärsieg verlangt 2 eroberte Hauptstädte; eine eroberte ist danach eine gewöhnliche Stadt, ihr altes Reich spielt ohne Hauptstadt weiter.',
      'Städte gründen kostet nur die Hälfte (aufgerundet). Bevölkerungswachstum kostet doppelt'],
    en: ['Techs 2/2/4/4/10 cheaper (by age, doubled in marathon)',
      'Twice per game, at most once per round: research one researchable technology of any age for free, the Singularity included',
      `more than ${L4.base} of the world population (UN ${L4.un}, Theology ${L4.theologie};`,
      'Starting compensation: on their very first turn',
      'checked at the end of every round, when everyone has had the same number of turns',
      'the Scientific Method count 2 times. A military victory needs 2 conquered capitals; a conquered one becomes an ordinary city, and its old empire plays on without a capital.',
      'Founding cities costs only half (rounded up). Population growth costs double'],
  };
  const lesen = () => { G('rulesModal')(); const t = $('ov-body').textContent.replace(/\s+/g, ' '); G('closeModal')(); return t; };
  const methode = () => { G('techModal')(); const t = $('ov-body').querySelector('[data-tk="wiss_methode"] .eff').textContent; G('closeModal')(); return t; };
  if (methode() !== 'Techkosten −4/−6/−8/−10/−20 (je Zeitalter, im Marathon doppelt)') throw new Error('Bogen: ' + methode());
  const de = lesen();
  for (const t of soll.de) if (!de.includes(t)) throw new Error('fehlt: ' + t);
  if (/oder früher umsonst|reicht nur bis ins Mittelalter|2\/4\/6\/8\/10 günstiger|−4\/−8\/−12|neue Städte je Zug|günstigere der beiden|1× pro Runde eine erforschbare|mehr als 2\/3 der Weltbevölkerung|>3\/5 der Bevölkerung/.test(de)) throw new Error('alter Text im Regelbogen');
  G('switchLang')('en');
  try {
    G('clearMissing')();
    const en = lesen();
    for (const t of soll.en) if (!en.includes(t)) throw new Error('fehlt auf Englisch: ' + t);
    if (/new cities per turn|whichever of the two/.test(en)) throw new Error('alter Text im Regelbogen (englisch)');
    if (methode() !== 'Tech costs −4/−6/−8/−10/−20 (by age, doubled in marathon)') throw new Error('Bogen englisch: ' + methode());
    const fehlt = G('missingStrings')();
    if (fehlt.length) throw new Error('ohne Übersetzung: ' + fehlt.slice(0, 3).join(' | '));
  } finally { G('switchLang')('de'); }
  G('redraw')();
});
step('Marathon: „Nochmal spielen" führt wieder in den Draft, mit neuer Karte', () => {
  const S = G('S'), alt = JSON.stringify(S.map.rows);
  G('startFromRecipe')(S.recipe);
  if (!$('screen-draft').classList.contains('show')) throw new Error('kein Draft');
  if (JSON.stringify(G('draftState').V.map.rows) === alt) throw new Error('dieselbe Karte');
});
/* Der Draft ohne Beschriftungen (v122, Anweisung des Autors): oben nur, wer wählt, darunter Fähigkeiten und Reiche –
   nummeriert in Zugfolge, mit Startertrag und Starttechnologien, ohne Worte davor; auf Deutsch wie auf Englisch. */
step('Marathon: Draft ohne Beschriftungen, Reiche nummeriert – auch auf Englisch', () => {
  const V = G('draftState').V, D = G('draftState').D, reihe = V.players.map((_, k) => (V.startIdx + k) % V.players.length);
  const pruefen = (oben, worte) => {
    G('drawDraft')();
    if ($('dr-note').textContent !== oben) throw new Error('oben: ' + $('dr-note').textContent);
    const txt = $('dr-pool').textContent + $('dr-players').textContent, kopf = [...$('dr-players').querySelectorAll('h4')].map(h => h.textContent.trim().slice(0, 3));
    if (kopf.join('|') !== reihe.map((_, n) => `${n + 1}. `).join('|')) throw new Error('nicht nummeriert: ' + kopf.join('|'));
    if ($('dr-pool').querySelector('.sub') || $('dr-players').querySelector('.sub') || worte.test(txt)) throw new Error('Beschriftung: ' + txt.match(worte));
    [...$('dr-players').querySelectorAll('.dr-pl')].forEach((el, n) => {
      const p = V.players[reihe[n]], y = G('income')(V, reihe[n]), zeilen = [...el.querySelectorAll('p')].map(x => x.textContent);
      const techs = G('TECHS').filter(t => p.avail[t.k] && G('techActive')(V, t)).map(t => t.n).join(', ');
      if (zeilen.slice(-2).join('|') !== [alsText(G('fmtY')([y.sci, y.food, y.coins])), techs].join('|')) throw new Error('Zeilen: ' + zeilen.join('|'));
      if (zeilen.length !== ((D.picks[reihe[n]] || []).length ? 3 : 2)) throw new Error('ohne Wahl steht doch etwas da: ' + zeilen.join('|'));
    });
  };
  const wer = () => { const i = G('draftCurrent')(D), c = G('civOf')(V.players[i]); return [G('SYM')[c.sym] + ' ' + c.n, D.picks[i].length + 1]; };
  pruefen(`${wer()[0]} wählt Fähigkeit ${wer()[1]} von 2.`, /Zur Wahl|Zugfolge|Schlangen|ohne Fähigkeit|noch keine|Hauptstadt im|Starttechnologien/);
  G('switchLang')('en');
  try { pruefen(`${wer()[0]} chooses ability ${wer()[1]} of 2.`, /Available|turn order|snake|no abilit|Capital in|Starting technologies|wählt|von 2/); }
  finally { G('switchLang')('de'); }
  G('show')('screen-menu');
});

step('Städte zeigen ihre Bevölkerung als Zahl in der Farbe ihres Reichs, ohne Striche (v84)', () => {
  frischesSpiel();
  const S = G('S');
  S.cities[0].pop = 12;
  G('redraw')();
  const texte = [...$('map').querySelectorAll('text[data-pop]')];
  const ist = texte.map(t => t.textContent + '|' + t.getAttribute('fill')).sort();
  const soll = S.cities.map(ct => ct.pop + '|' + G('civOf')(S.players[ct.owner]).color).sort();
  if (JSON.stringify(ist) !== JSON.stringify(soll)) throw new Error('Zahlen: ' + ist.join(', ') + ' statt ' + soll.join(', '));
  const zwoelf = texte.find(t => t.textContent === '12');
  if (!zwoelf || +zwoelf.getAttribute('font-size') >= 20) throw new Error('zweistellige Zahl nicht verkleinert');
  // Reichssymbole gibt es auf der Karte nur noch bei Armeen (je zwei Texte: Umriss und Fläche)
  const syms = Object.values(G('SYM'));
  const mitSym = [...$('map').querySelectorAll('text')].filter(t => syms.includes(t.textContent)).length;
  if (mitSym !== 2 * S.armies.length) throw new Error(mitSym + ' Symbole bei ' + S.armies.length + ' Armeen');
  // die Bevölkerungsstriche (Linien der Breite 2) sind weg
  if ($('map').querySelectorAll('line[stroke-width="2"]').length) throw new Error('noch Bevölkerungsstriche');
  console.log('       ' + ist.join(' · '));
});

step('Normales Spiel (v85): Griechenland und Methode wie bisher, Startausgleich im Protokoll', () => {
  kiAufbau('vier', ['human', 'ki', 'bot', 'ki'], '0');
  $('setup-start').value = '0'; $('setup-start').onchange();
  $('setup-go').onclick();
  const S = G('S');
  if (S.marathon || AUTO(G('P')(S))) throw new Error('kein normales Spiel beim Menschen');
  G('rulesModal')();
  const txt = $('ov-body').textContent.replace(/\s+/g, ' ');
  G('closeModal')();
  regelnImMenue(() => { if (!$('ov-body').textContent.includes('Techkosten −2/−3/−4/−5/−10 (je Zeitalter)')) throw new Error('fehlt: die Wissenschaftliche Methode'); });
  for (const t of ['Techs 1/1/2/2/5 günstiger', '2× pro Partie, höchstens 1× pro Runde: eine erforschbare Technologie beliebigen Zeitalters umsonst erforschen',
    'Startausgleich: Im allerersten Zug bekommen der Zweite, Dritte und Vierte in der Zugfolge 2, 4 bzw. 6 Münzen dazu – zu zweit bekommt der Zweite 4.',
    'Bevölkerungswachstum kostet keine Nahrung; 1× zusätzliches Wachstum pro Stadt',
    'wachsen zum Preis einer um 1 kleineren Stadt', 'Jede eigene Armee gibt +1 Macht'])
    if (!txt.includes(t)) throw new Error('fehlt: ' + t);
  if (/im Marathon doppelt|des Mittelalters oder früher/.test(txt)) throw new Error('Marathontext im normalen Spiel');
  // der Mensch beginnt; nach einer Runde stehen die beiden KI mit ihrem Platz im Protokoll,
  // der Bot nicht
  zugEnde();
  let n = 0;
  while (AUTO(G('P')(G('S'))) && !G('S').over && n++ < 6 && $('bot-next')) $('bot-next').onclick();
  const platz = i => G('turnPosition')(S, i);
  const soll = S.players.map((p, i) => i).filter(i => S.players[i].kind === 'ki').sort((a, b) => platz(a) - platz(b))
    .map(i => G('START_BONUS_COINS')[platz(i)] === 1 ? `Startausgleich: +1 Münze (${platz(i) + 1}. in der Zugfolge).`
      : `Startausgleich: +${G('START_BONUS_COINS')[platz(i)]} Münzen (${platz(i) + 1}. in der Zugfolge).`);
  const zeilen = G('S').log.filter(l => /^Startausgleich/.test(l.m)).map(l => l.m);
  if (soll.length !== 2 || JSON.stringify(zeilen) !== JSON.stringify(soll)) throw new Error('Protokoll: ' + zeilen.join(' | ') + ' statt ' + soll.join(' | '));
  console.log('       ' + zeilen.join(' · ') + ' (Bot auf Platz ' + (platz(S.players.findIndex(p => p.kind === 'bot')) + 1) + ')');
});

/* ------------------------------------------------------------------ v87
   Wunsch des Autors: „Weiter" oben und unten im Blatt eines Bot- oder KI-Zugs; „Fähigkeiten"
   an der Stelle von „Erträge" – Zivilisationsfähigkeiten (Freie Forschung, Rückschau),
   alle Städte wachsen (kostenlos und bezahlt), in allen Städten opfern, Kopieren, und an der
   Leiste die Zahl der Arten kostenloser Aktionen. */
// Frische Partie auf der Originalkarte, Griechenland (Platz 1) als Mensch mit `abil`, drei Bots,
// ohne Ereignisse (ein Dunkles Zeitalter sperrte sonst zufällig die Freie Forschung)
const griechenSpiel = abil => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
  [1, 2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
  const sel = $('setup-list').children[0].querySelector('[data-abil]');
  sel.value = abil; sel.onchange();
  $('setup-start').value = '0'; $('setup-start').onchange();
  const mitEreignis = $('setup-events').checked;
  $('setup-events').checked = false; $('setup-events').onchange();
  $('setup-go').onclick();
  $('setup-events').checked = mitEreignis; $('setup-events').onchange();
  const S = G('S'), p = G('P')(S);
  if (p.civ !== 'griechenland' || p.ability !== abil || p.kind !== 'human')
    throw new Error(`am Zug: ${p.civ}/${p.ability}/${p.kind} statt Griechenland/${abil}`);
  return S;
};
const zahlAbil = () => $('a-abil-n').hidden ? 0 : +$('a-abil-n').textContent;
step('Bot- und KI-Blatt: „Weiter" oben und unten, beide führen weiter (v87)', () => {
  const S = griechenSpiel('basis');
  zugEnde();
  if (!AUTO(G('P')(S))) throw new Error('kein Bot am Zug');
  const oben = $('bot-next-top'), unten = $('bot-next');
  if (!oben || !unten) throw new Error('nicht beide Knöpfe da');
  if (oben.textContent !== unten.textContent) throw new Error('verschiedene Beschriftung: ' + oben.textContent + ' / ' + unten.textContent);
  // oben = vor dem Protokoll (neben dem Titel), unten = danach
  const alles = [...$('sheet-body').querySelectorAll('*')];
  const zeilen = [...$('sheet-body').querySelectorAll('.logline, details')];
  if (!zeilen.length) throw new Error('kein Protokoll im Blatt');
  if (!(alles.indexOf(oben) < alles.indexOf(zeilen[0]) && alles.indexOf(zeilen[zeilen.length - 1]) < alles.indexOf(unten)))
    throw new Error('die Knöpfe stehen nicht oben und unten');
  if (!$('sheet-body').querySelector('.bot-head h3') || !$('sheet-body').querySelector('.bot-head #bot-next-top'))
    throw new Error('oberer Knopf nicht neben dem Titel');
  // Im Zug des Bots ist „Fähigkeiten" zu – und zeigt keine Zahl, auch wenn ER etwas gratis
  // offen hätte (Internet mit etwas zum Kopieren)
  const bot = G('P')(S), mensch = S.players.find(q => q.kind === 'human');
  bot.techs.internet = true; mensch.techs.stadtmauern = true; delete bot.techs.stadtmauern;
  G('redraw')();
  if (!G('freeActions')(S, S.cur).length) throw new Error('Ausgangslage: der Bot hat nichts gratis offen');
  if (!$('a-abil').disabled || !$('a-abil-n').hidden) throw new Error('„Fähigkeiten" im Bot-Zug frei oder mit Zahl');
  // der obere führt weiter wie der untere – alle Bots über ihn, dann der Mensch ohne Sperre
  const vorher = S.cur;
  oben.onclick();
  if (S.cur === vorher) throw new Error('der obere Knopf führt nicht weiter');
  let n = 1;
  while (AUTO(G('P')(S)) && !S.over && n++ < 8) $('bot-next-top').onclick();
  if (!S.over && (AUTO(G('P')(S)) || G('ui').botLock || $('sheet').classList.contains('locked')))
    throw new Error('nach den Bots hängt es');
  if ($('sheet').classList.contains('open') && ($('bot-next-top') || $('bot-next')))
    throw new Error('das Blatt eines Bot-Zugs steht noch');
  console.log(`       „${unten.textContent}" oben und unten · ${n} Bot-Züge allein über den oberen Knopf`);
});
step('Fähigkeiten: in der Leiste an der Stelle von „Erträge", Zahl der Arten kostenloser Aktionen (v87)', () => {
  const ids = [...$('screen-game').querySelectorAll('.actionbar button')].map(b => b.id);
  if (ids.join() !== 'a-tech,a-found,a-power,a-abil,a-end') throw new Error('Leiste: ' + ids.join());
  const S = griechenSpiel('gratistech'), pi = S.cur, p = G('P')(S);
  if ($('a-abil').disabled) throw new Error('„Fähigkeiten" im eigenen Zug gesperrt');
  if (zahlAbil() !== 1) throw new Error('Freie Forschung offen, Zahl ' + zahlAbil());
  // Dampfmaschine (kostenloses Wachstum, in jeder Stadt – eine Art) und Internet mit etwas zum Kopieren
  p.techs.dampfmaschine = true; p.techs.internet = true;
  const o = (pi + 1) % S.players.length;
  S.players[o].techs.stadtmauern = true; delete p.techs.stadtmauern;
  G('redraw')();
  if (zahlAbil() !== 3) throw new Error('drei Arten offen, Zahl ' + zahlAbil() + ' (' + G('freeActions')(S, pi) + ')');
  p.techs.spionage = true; G('redraw')();
  if (zahlAbil() !== 3) throw new Error('bezahltes Kopieren zählt mit: ' + zahlAbil());
  // im Blatt sind genau diese drei Arten hervorgehoben
  $('a-abil').onclick();
  const arten = new Set([...$('sheet-body').querySelectorAll('button.free')].map(b => b.dataset.act.split(':')[0]));
  if ([...arten].sort().join() !== 'forschung,kopie,wachsen') throw new Error('hervorgehoben: ' + [...arten].join(','));
  if ($('sheet-body').querySelector('button.free[disabled]')) throw new Error('ein gesperrter Knopf ist als kostenlos hervorgehoben');
  // Nutzen senkt die Zahl
  $('sheet-body').querySelector('[data-act="wachsen:gratis"]').onclick();
  if (zahlAbil() !== 2) throw new Error('nach dem kostenlosen Wachsen Zahl ' + zahlAbil());
  G('closeSheet')();
  console.log('       Zahl 1 → 3 (Freie Forschung, Wachstum, Internet), Spionage zählt nicht, nach dem Wachsen 2');
});
step('Fähigkeiten: Freie Forschung und Rückschau leben hier, nicht mehr im Technologiebogen (v87)', () => {
  const S = griechenSpiel('gratistech'), pi = S.cur, p = G('P')(S);
  $('a-tech').onclick();
  if ($('ov-body').querySelector('[data-freetech], [data-backtech]') || /Freie Forschung/.test($('ov-body').textContent))
    throw new Error('der Technologiebogen bietet noch die Freie Forschung an');
  G('closeModal')();
  $('a-abil').onclick();
  const karte = $('sheet-body').querySelector('.abil-card');
  if (!karte || !/Freie Forschung/.test(karte.textContent) || !/umsonst erforschen/.test(karte.textContent))
    throw new Error('die eigene Fähigkeit steht nicht mit Wirkung da');
  const soll = G('freeTechOptions')(S, pi).map(t => t.k);
  const ist = [...$('sheet-body').querySelectorAll('[data-act^="forschung:"]')].map(b => b.dataset.act.slice(10));
  if (!soll.length || ist.join() !== soll.join()) throw new Error('zur Wahl ' + ist + ' statt ' + soll);
  // v102: der Stand als Punkte auf der Karte der Fähigkeit – gefüllt = noch offen
  const punkte = () => { const pp = $('sheet-body').querySelector('.abil-card .pips'); return pp ? [pp.querySelectorAll('i.on').length, pp.querySelectorAll('i').length] : null; };
  if (JSON.stringify(punkte()) !== '[2,2]') throw new Error('kein „2 von 2“ als Punkte: ' + JSON.stringify(punkte()));
  // seit v101 zweimal je Partie, höchstens einmal je Runde: nach der Nutzung nichts mehr in dieser
  // Runde, die Zahl fällt; in der nächsten Runde die zweite, danach keine mehr
  $('sheet-body').querySelector(`[data-act="forschung:${ist[0]}"]`).onclick();
  if (!p.techs[ist[0]]) throw new Error('nicht erforscht');
  if ($('sheet-body').querySelector('[data-act^="forschung:"]')) throw new Error('eine zweite Freie Forschung in derselben Runde');
  if (!/Diese Runde schon genutzt/.test($('sheet-body').textContent)) throw new Error('kein Hinweis „diese Runde schon genutzt“');
  if (JSON.stringify(punkte()) !== '[1,2]') throw new Error('kein „1 von 2“ als Punkte: ' + JSON.stringify(punkte()));
  if (zahlAbil()) throw new Error('Zahl bleibt nach der Freien Forschung dieser Runde');
  G('closeSheet')();
  S.round++; G('redraw')();                                // nächste Runde (nur die Zahl, kein Zugwechsel)
  if (zahlAbil() !== 1) throw new Error('in der nächsten Runde keine Zahl: ' + zahlAbil());
  $('a-abil').onclick();
  const zweite = $('sheet-body').querySelector('[data-act^="forschung:"]');
  if (!zweite) throw new Error('keine zweite Freie Forschung in der nächsten Runde');
  zweite.onclick();
  if ($('sheet-body').querySelector('[data-act^="forschung:"]') || JSON.stringify(punkte()) !== '[0,2]')
    throw new Error('nach der zweiten nicht verbraucht: ' + JSON.stringify(punkte()));
  G('closeSheet')();
  S.round++; G('redraw')();
  if (zahlAbil()) throw new Error('nach beiden Freien Forschungen noch eine Zahl');
  S.round -= 2;
  // englisch: beide Sätze übersetzt
  G('switchLang')('en');
  try {
    G('clearMissing')();
    $('a-abil').onclick();
    const lbl = $('sheet-body').querySelector('.abil-card .pips').getAttribute('aria-label');
    if (lbl !== '0 of 2 left') throw new Error('englisch: ' + lbl);
    G('closeSheet')();
    if (G('missingStrings')().length) throw new Error('ohne Übersetzung: ' + G('missingStrings')().join(' | '));
  } finally { G('switchLang')('de'); }
  // Rückschau: eine Technologie des Mittelalters erforschen – die Wahl steht unter „Fähigkeiten"
  const S2 = griechenSpiel('rueckschau'), p2 = G('P')(S2);
  if (zahlAbil()) throw new Error('Rückschau ohne Anlass gezählt');
  const mittel = G('techPool')(S2).find(t => t.age === 1);
  p2.avail[mittel.k] = true; p2.res.sci = 99;
  $('a-tech').onclick();
  $('ov-body').querySelector(`[data-tech="${mittel.k}"]`).onclick();
  if (/Rückschau/.test($('ov-body').textContent)) throw new Error('die Rückschau steht noch im Bogen');
  G('closeModal')();
  if (zahlAbil() !== 1) throw new Error('keine Zahl nach der Rückschau');
  $('a-abil').onclick();
  const rk = [...$('sheet-body').querySelectorAll('[data-act^="rueckschau:"]')];
  const rsoll = G('backPickOptions')(S2, S2.cur).map(t => t.k);
  if (!rsoll.length || rk.map(b => b.dataset.act.slice(11)).join() !== rsoll.join())
    throw new Error('Rückschau zur Wahl ' + rk.map(b => b.dataset.act) + ' statt ' + rsoll);
  if (!$('sheet-body').textContent.includes(G('FIELDS')[mittel.f])) throw new Error('Feld der Rückschau nicht genannt');
  rk[0].onclick();
  if (!p2.techs[rsoll[0]]) throw new Error('Rückschau nicht übernommen');
  if ($('sheet-body').querySelector('[data-act^="rueckschau:"]') || zahlAbil()) throw new Error('die Rückschau bleibt offen');
  G('closeSheet')();
  console.log(`       Freie Forschung: ${soll.length} zur Wahl · Rückschau nach ${mittel.n}: ${rsoll.length} zur Wahl`);
});
step('Fähigkeiten: alle Städte wachsen – kostenlos und bezahlt, am Knopf, was abgeht (v87)', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = G('P')(S);
  const cap = G('capitalOf')(S, pi);
  // zwei weitere Städte, eine davon in dieser Runde gegründet (sie wächst erst nächste Runde)
  const plaetze = G('within')(cap.r, cap.c, 7).filter(([r, c]) => !G('foundSiteError')(S, pi, r, c));
  const a = plaetze[0], b = plaetze.find(([r, c]) => G('hexDistance')(r, c, a[0], a[1]) >= 3);
  S.cities.push({ id: 8101, owner: pi, r: a[0], c: a[1], pop: 3, cap: false, grown: 0, born: 0 });
  S.cities.push({ id: 8102, owner: pi, r: b[0], c: b[1], pop: 2, cap: false, grown: 0, born: S.round });
  cap.pop = 2;
  p.techs.massenmedien = true;             // keine Nahrungsgrenze – hier geht es um die Kosten
  p.res = { sci: 0, food: 3, coins: 9 };   // Nahrung knapp: der Rest geht in Münzen
  G('redraw')();
  $('a-abil').onclick();
  if ($('sheet-body').querySelector('[data-act="wachsen:gratis"]')) throw new Error('ohne Dampfmaschine kostenlos angeboten');
  const knopf = $('sheet-body').querySelector('[data-act="wachsen:bezahlt"]');
  if (!knopf || knopf.disabled) throw new Error('„Alle Städte wachsen" fehlt oder ist gesperrt');
  // Hauptstadt 2 + Stadt 3 = 5 Nahrung und 5 Münzen; mit 3 Nahrung zahlen 4 Münzen den Rest
  const kosten = knopf.querySelector('.cost').textContent;
  if (kosten !== '3🌾 9🪙') throw new Error('Kosten am Knopf ' + kosten + ' statt 3🌾 9🪙');
  if (!/2 von 3 Städten/.test(knopf.textContent) || !/Neue Städte wachsen erst nächste Runde/.test(knopf.textContent))
    throw new Error('Unterzeile: ' + knopf.querySelector('small').textContent);
  $('sheet-body').querySelector('[data-act="wachsen:bezahlt"]').onclick();
  if (JSON.stringify(G('citiesOf')(S, pi).map(c => c.pop)) !== '[3,4,2]') throw new Error('Bevölkerung danach ' + G('citiesOf')(S, pi).map(c => c.pop));
  if (JSON.stringify(p.res) !== '{"sci":0,"food":0,"coins":0}') throw new Error('abgebucht: Rest ' + JSON.stringify(p.res));
  if (!/Gewachsen: 2 von 3 Städten/.test($('toast').textContent)) throw new Error('Meldung: ' + $('toast').textContent);
  const danach = $('sheet-body').querySelector('[data-act="wachsen:bezahlt"]');
  if (!danach.disabled || !/schon gewachsen/.test(danach.textContent)) throw new Error('danach nicht gesperrt: ' + danach.textContent);
  // Dampfmaschine: kostenlos, ohne Abzug, und die Stadt dieser Runde wieder nicht
  p.techs.dampfmaschine = true;
  G('redraw')(); $('a-abil').onclick();
  const gratis = $('sheet-body').querySelector('[data-act="wachsen:gratis"]');
  if (!gratis || gratis.disabled || gratis.querySelector('.cost').textContent !== '' || !gratis.classList.contains('free'))
    throw new Error('„Alle Städte kostenlos wachsen" fehlt oder ist falsch');
  if (!/2 von 3 Städten · Dampfmaschine/.test(gratis.textContent)) throw new Error('Unterzeile: ' + gratis.querySelector('small').textContent);
  p.res = { sci: 0, food: 5, coins: 5 };
  gratis.onclick();
  if (JSON.stringify(G('citiesOf')(S, pi).map(c => c.pop)) !== '[4,5,2]') throw new Error('kostenlos: ' + G('citiesOf')(S, pi).map(c => c.pop));
  if (JSON.stringify(p.res) !== '{"sci":0,"food":5,"coins":5}') throw new Error('kostenlos, aber abgebucht: ' + JSON.stringify(p.res));
  G('closeSheet')();
  console.log(`       bezahlt: 2 von 3 Städten, am Knopf ${kosten}, danach gesperrt · kostenlos: 2 von 3`);
});
step('Fähigkeiten: in allen Städten opfern, solange Sklaverei nicht obsolet ist (v87)', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = G('P')(S);
  const cap = G('capitalOf')(S, pi);
  const a = G('within')(cap.r, cap.c, 7).find(([r, c]) => !G('foundSiteError')(S, pi, r, c));
  S.cities.push({ id: 8201, owner: pi, r: a[0], c: a[1], pop: 1, cap: false, grown: 0, born: 0 });
  cap.pop = 3; p.res.coins = 0;
  $('a-abil').onclick();
  if ($('sheet-body').querySelector('[data-act="opfern"]')) throw new Error('ohne Sklaverei angeboten');
  p.techs.sklaverei = true; G('redraw')(); $('a-abil').onclick();
  if (zahlAbil()) throw new Error('Sklaverei zählt als kostenlose Aktion');
  const k = $('sheet-body').querySelector('[data-act="opfern"]');
  if (!k || k.disabled) throw new Error('„In allen Städten opfern" fehlt oder ist gesperrt');
  if (k.querySelector('.cost').textContent !== '+' + G('SLAVERY_COINS') + '🪙') throw new Error('Ertrag am Knopf ' + k.querySelector('.cost').textContent);
  if (!/1 von 2 Städten/.test(k.textContent) || !/letzte Bevölkerung/.test(k.textContent)) throw new Error('Unterzeile: ' + k.textContent);
  k.onclick();
  if (cap.pop !== 2 || p.res.coins !== G('SLAVERY_COINS')) throw new Error(`danach Bevölkerung ${cap.pop}, Münzen ${p.res.coins}`);
  if (!/Geopfert: 1 Bevölkerung/.test($('toast').textContent)) throw new Error('Meldung: ' + $('toast').textContent);
  const k2 = $('sheet-body').querySelector('[data-act="opfern"]');
  if (!k2.disabled || !/schon geopfert/.test(k2.textContent)) throw new Error('ein zweites Mal möglich: ' + k2.textContent);
  // obsolet: mit der ersten Technologie der Moderne verschwindet der Knopf
  p.techs.robotik = true; $('a-abil').onclick();
  if ($('sheet-body').querySelector('[data-act="opfern"]')) throw new Error('Sklaverei in der Moderne noch angeboten');
  G('closeSheet')();
  console.log('       1 von 2 Städten (+' + G('SLAVERY_COINS') + ' Münzen), danach gesperrt, ab der Moderne weg');
});
step('Fähigkeiten: auf Englisch vollständig, kostenlose Technologie aus Wundern dabei (v87)', () => {
  G('switchLang')('en');
  try {
  G('clearMissing')();
  const S = griechenSpiel('gratistech'), pi = S.cur, p = G('P')(S);
  p.techs.dampfmaschine = true; p.techs.internet = true; p.techs.kundschafterei = true;
  const o = (pi + 1) % S.players.length;
  S.players[o].techs.stadtmauern = true; delete p.techs.stadtmauern;
  G('addFreePick')(S, pi, { n: 1, maxAge: 1, why: 'Test' });
  G('redraw')();
  if (!/^Abilities/.test($('a-abil').textContent)) throw new Error('Knopf: ' + $('a-abil').textContent);
  if (zahlAbil() !== 4) throw new Error('vier Arten (mit der Wunder-Technologie), Zahl ' + zahlAbil());
  $('a-abil').onclick();
  const txt = $('sheet-body').textContent.replace(/\s+/g, ' ');
  for (const t of ['Abilities', 'Free research', 'Free technology', 'Grow all cities for free',
    'Grow all cities', 'Copy technologies'])
    if (!txt.includes(t)) throw new Error('fehlt: ' + t);
  if (/[äöüß]/.test(txt.replace(/Test/g, ''))) throw new Error('deutscher Rest: ' + txt.match(/\S*[äöüß]\S*/)[0]);
  const fehlt = G('missingStrings')();
  if (fehlt.length) throw new Error('unübersetzt: ' + fehlt.join(' | '));
  // die Wunder-Technologie lässt sich hier wählen
  const w = $('sheet-body').querySelector('[data-act^="wunder:"]');
  if (!w || !w.classList.contains('free')) throw new Error('keine kostenlose Technologie aus dem Wunder');
  w.onclick();
  if (G('freePick')(p)) throw new Error('Wunder-Technologie nicht verbraucht');
  if (zahlAbil() !== 3) throw new Error('danach drei Arten, Zahl ' + zahlAbil());
  G('closeSheet')();
  // das Blatt eines Bot-Zugs: „Continue" oben und unten
  const knopfEn = $('a-abil').childNodes[0].textContent.trim();
  zugEnde();
  if ($('bot-next-top').textContent !== 'Continue' || $('bot-next').textContent !== 'Continue') throw new Error('Bot-Blatt nicht übersetzt');
  while (AUTO(G('P')(G('S'))) && !G('S').over && $('bot-next')) $('bot-next').onclick();
  console.log('       „' + knopfEn + '" · Blatt ohne fehlende Übersetzung, Wunder-Technologie gewählt, Bot-Blatt „Continue"');
  } finally { G('switchLang')('de'); }
});

/* ======================================================= v88 (Anweisung des Autors) */
step('v88/v102: Hauptmenü ohne Untertitel, Ertragstechnologien in Bogen, Übersicht und Regelbogen', () => {
  // Hauptmenü (v102): nur der Name, zwei Knöpfe und eine Zeile mit Verweisen – kein Satz darunter
  const menu = $('screen-menu');
  if (menu.querySelector('.lede, .eyebrow')) throw new Error('Untertitel oder Zeile darüber steht noch');
  if ([...menu.querySelectorAll('.menu-links button')].map(b => b.id).join() !== 'm-rules,m-editor,m-load') throw new Error('Verweise im Menü');
  // Im Spiel (ohne Ereignisse – eine Dürre o. Ä. legte sonst Gelände still): nur KI aus der
  // Waldkette, nur Containerlogistik aus der Meereskette
  griechenSpiel('basis');
  const S = G('S'), pi = S.cur, p = G('P')(S);
  p.techs = { ki: true, containerlogistik: true, belagerung: true };
  const b = G('incomeBreakdown')(S, pi);
  const zeile = k => b.rows.find(r => r.key === k);
  const wald = zeile('W'), meer = zeile('M');
  if (!wald && !meer) throw new Error('weder Wald noch Meer im Umland');
  const tile = t => G('tileYield')(S, pi, t);
  if (JSON.stringify([tile('W'), tile('M')]) !== '[[3,0,1],[0,2,2]]')
    throw new Error('Wald/Meer: ' + JSON.stringify([tile('W'), tile('M')]));
  $('a-tech').onclick();
  const body = () => $('ov-body').textContent.replace(/\s+/g, ' ');
  const reihen = [...$('ov-body').querySelectorAll('.yield-panel .yrow')].map(r => r.textContent.replace(/\s+/g, ' '));
  if (wald && !reihen.some(r => r.includes('Wald') && r.includes('🔬' + wald.y[0]) && wald.y[0] === 3 * wald.count))
    throw new Error('Waldzeile nicht +3 je Feld: ' + reihen.join(' | '));
  // Meer: 2 Nahrung und 2 Münzen je Feld (1 Münze Grundertrag)
  if (meer && !reihen.some(r => r.includes('Meer') && r.includes('🌾' + meer.y[1]) && r.includes('🪙' + meer.y[2]) &&
    meer.y[1] === 2 * meer.count && meer.y[2] === 2 * meer.count))
    throw new Error('Meereszeile nicht 🌾2 🪙2 je Feld: ' + reihen.join(' | '));
  for (const t of ['Wald bringt 3 Wissenschaft', 'Meer bringt 2 Nahrung, 2 Münzen', 'Bevölkerung bringt je 3 Münzen', '+3 Angriff gegen Städte'])
    if (!body().includes(t)) throw new Error('Bogen: fehlt „' + t + '"');
  // seit v89 ohne „(inkl. …)" auf den Kacheln (Anweisung des Autors)
  const effs = [...$('ov-body').querySelectorAll('.tech .eff')].map(e => e.textContent);
  if (effs.some(t => /inkl\./.test(t))) throw new Error('Kachel mit „inkl.": ' + effs.find(t => /inkl\./.test(t)));
  G('closeModal')();
  // Regelbogen: der erklärende Satz, die Texte, Singularität 120 – deutsch und englisch
  const regeln = () => regelnImMenue(() => {
    const t = body(), z = [...$('ov-body').querySelectorAll('.rule-tech')].pop();
    return [t, [z.querySelector('.c').textContent.trim(), z.querySelector('b').textContent.trim()]];
  });
  const [de, singDe] = regeln();
  if (!de.includes('Für dasselbe Gelände und denselben Ertrag zählt nur die beste')) throw new Error('Regelbogen: Satz fehlt');
  if (JSON.stringify(singDe) !== '["120","Singularität"]') throw new Error('Singularität: ' + singDe.join(' '));
  G('switchLang')('en');
  try {
    G('clearMissing')();
    const [en, singEn] = regeln();
    $('a-tech').onclick(); const bogenEn = body(); G('closeModal')();
    for (const t of ['only the best one counts', 'Forest yields 3 science', '+3 attack against cities'])
      if (!en.includes(t)) throw new Error('Regelbogen englisch: fehlt „' + t + '"');
    if (!bogenEn.includes('Sea yields 2 food, 2 coins') || /incl\./.test(bogenEn)) throw new Error('Bogen englisch: Containerlogistik-Text fehlt oder „incl." steht noch da');
    if (JSON.stringify(singEn) !== '["120","Singularity"]') throw new Error('Singularity englisch: ' + singEn.join(' '));
    const fehlt = G('missingStrings')();
    if (fehlt.length) throw new Error('ohne Übersetzung: ' + fehlt.slice(0, 3).join(' | '));
  } finally { G('switchLang')('de'); }
  console.log('       Menü DE/EN · Wald ' + (wald ? `×${wald.count} → 🔬${wald.y[0]}` : '–') +
    ' · Meer ' + (meer ? `×${meer.count} → 🌾${meer.y[1]} 🪙${meer.y[2]}` : '–') + ' · Texte in Bogen und Regelbogen DE/EN · Singularität 120');
});

/* ======================================================= v89
   Gemeldet: „beim Öffnen von Fähigkeiten wachsen manchmal alle Städte" (nicht nachstellbar).
   Nachgestellt in Chromium: nach einer Aktion zeichnet sich das Blatt neu, der Rest rutscht
   nach oben, und ein Doppeltipp traf „Alle Städte wachsen". Jetzt zählt ein Tipp auf einen
   Knopf erst 0,4 s nach dem Öffnen/Neuzeichnen – außer auf denselben Knopf. Hier mit echten
   Klick-Ereignissen (die Erfassung am Blatt sieht nur die), die Zeit über sheetCalm.until. */
step('v89: frisch gezeigte Blätter nehmen kurz keine Tipps an – außer auf denselben Knopf', () => {
  const S = griechenSpiel('gratistech'), pi = S.cur, p = G('P')(S);
  ['dampfmaschine', 'keramik', 'spionage', 'gentechnik'].forEach(k => { p.techs[k] = true; });
  G('techPool')(S).filter(t => t.age <= 1).forEach(t => { p.avail[t.k] = true; });
  S.players.forEach((o, i) => { if (i !== pi) G('TECHS').slice(0, 40).forEach(t => { if (!p.techs[t.k]) o.techs[t.k] = true; }); });
  p.res = { sci: 20, food: 40, coins: 40 };
  G('redraw')();
  const tippe = el => {
    if (!el) throw new Error('Knopf fehlt');
    el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  };
  const calm = G('sheetCalm');
  const pops = () => G('citiesOf')(S, pi).map(c => c.pop).join(',');
  const knopf = sel => $('sheet-body').querySelector(sel);
  const vorher = pops();
  // 1 Öffnen und sofort „Alle Städte wachsen" – das Blatt gleitet noch herein: zählt nicht
  $('a-abil').onclick();
  tippe(knopf('[data-act="wachsen:bezahlt"]'));
  if (pops() !== vorher) throw new Error('Tipp gleich nach dem Öffnen hat gewirkt');
  // 2 Freie Forschung wählen (nach der Pause) – wirkt. Der Doppeltipp, der danach auf
  //   „Alle Städte wachsen" oder „Kopieren" fällt, nicht.
  calm.until = 0;
  const vorTech = Object.keys(p.techs).length;
  tippe(knopf('[data-act^="forschung:"]'));
  if (Object.keys(p.techs).length !== vorTech + 1) throw new Error('Freie Forschung ging nicht');
  const coins = p.res.coins;
  tippe(knopf('[data-act="wachsen:bezahlt"]'));
  tippe(knopf('[data-act^="kopie:spionage:"]'));
  if (pops() !== vorher || p.res.coins !== coins || Object.keys(p.techs).length !== vorTech + 1)
    throw new Error('Doppeltipp nach dem Neuzeichnen hat gewirkt');
  // 3 bewusst, nach der Pause: wirkt
  calm.until = 0;
  tippe(knopf('[data-act="wachsen:bezahlt"]'));
  const nachher = pops();
  if (nachher === vorher) throw new Error('bewusster Tipp auf „Alle Städte wachsen" ohne Wirkung');
  // 4 derselbe Knopf darf gleich wieder: zweimal schnell „+1 Macht"
  p.res.coins = 40;
  $('a-power').onclick(); calm.until = 0;
  const m = p.power;
  tippe(knopf('[data-n="1"]'));
  tippe(knopf('[data-n="1"]'));
  if (p.power !== m + 2) throw new Error('zweimal „+1 Macht" gab +' + (p.power - m));
  // 5 Stadtblatt: nach „Kostenlos wachsen" rückt „Bevölkerungswachstum" an seine Stelle –
  //   der Doppeltipp darauf zählt nicht
  G('closeSheet')();
  const ct = G('citiesOf')(S, pi).find(c => G('freeGrowthAvailable')(S, pi, c));
  if (!ct) throw new Error('keine Stadt mit kostenlosem Wachstum');
  G('tapHex')(ct.r, ct.c); calm.until = 0;
  const pop0 = ct.pop;
  const nachLabel = l => [...$('sheet-body').querySelectorAll('.opt')].find(b => b.dataset.label === l);
  tippe(nachLabel('Kostenlos wachsen'));
  tippe(nachLabel('Bevölkerungswachstum'));
  if (ct.pop !== pop0 + 1) throw new Error(`Stadtblatt: ${pop0} → ${ct.pop} statt +1`);
  // 6 Blatt eines Bot- oder KI-Zugs: „Weiter" wirkt sofort
  G('closeSheet')();
  zugEnde();
  if (!G('ui').botLock) throw new Error('kein Bot-Blatt nach dem Zugende');
  const wer = G('S').cur;
  tippe($('bot-next-top'));
  if (G('S').cur === wer) throw new Error('„Weiter" im Bot-Blatt wirkte nicht sofort');
  let guard = 0;
  while (G('ui').botLock && guard++ < 10) $('bot-next').onclick();
  console.log(`       Öffnen + Tipp: nichts · Freie Forschung + Doppeltipp: nur die Technologie · bewusst: ${vorher} → ${nachher} · 2× „+1 Macht": +2 · Stadtblatt: +1 · Bot-„Weiter" sofort`);
});

/* ======================================================= v90 / v91
   Kampf nachspielen (v90): am Zugende jeder Kampf einzeln, in der Reihenfolge der Regel – seit
   v91 wieder erst die Städte, dann die Flanken –, mit beiden Machtwerten auf dem Kampffeld.
   Die Bilder schaltet hier nicht der Zeitgeber weiter (die Schritte laufen synchron), sondern
   combatNext – so wie es der Zeitgeber täte. */
// Griechenland (Mensch) gegen eine Bot-Stadt: Armee daneben, von G1 (auch an der Stadt) und
// G2 (gegenüber) flankierbar. Macht 5 gegen 3, Hauptstadt mit 3 Bevölkerung: Verteidigung 3 + 3 = 6 mit
// der Armee (v108–v113 2 · 3 + 3 = 9; seit v114 wieder wie jede Stadt) – die Stadt hält (die Armee
// verteidigt mit), danach wird die Armee weggeflankt.
const kampfLage = () => {
  const S = griechenSpiel('basis'), pi = S.cur;
  const frei = (r, c) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c);
  for (const C of S.cities.filter(c => c.owner !== pi && S.players[c.owner].kind === 'bot')) {
    for (const [er, ec] of G('neighbors')(C.r, C.c)) {
      if (!frei(er, ec)) continue;
      for (const [g1r, g1c] of G('neighbors')(er, ec)) {
        if (!frei(g1r, g1c) || G('hexDistance')(g1r, g1c, C.r, C.c) !== 1) continue;
        const g2 = G('neighbors')(er, ec).find(([r, c]) => frei(r, c) &&
          G('hexDistance')(r, c, C.r, C.c) === 2 && G('hexOpposite')(er, ec, g1r, g1c, r, c));
        if (!g2) continue;
        G('citiesOf')(S, C.owner).forEach(c => { c.pop = 1; });
        C.pop = 3;                                          // Bot-Macht = Bevölkerung = 3
        const E = { id: 981, owner: C.owner, r: er, c: ec, mp: 0, born: 0 };
        S.armies.push(E,
          { id: 982, owner: pi, r: g1r, c: g1c, mp: 0, born: 0 },
          { id: 983, owner: pi, r: g2[0], c: g2[1], mp: 0, born: 0 });
        S.players[pi].power = 5;
        G('redraw')();
        return { S, pi, C, E };
      }
    }
  }
  throw new Error('keine Kampfstellung gefunden');
};
const fightText = cls => { const el = $('map').querySelector('.' + cls); return el ? el.textContent : null; };
// Steht auf dem Feld eine Armee dieses Reichs? (gezeichnet als Symbol in seiner Farbe)
const armeeGezeichnet = (r, c, owner) => {
  const [x, y] = G('hexCenter')(r, c, G('HEX'));
  const farbe = G('civOf')(G('S').players[owner]).color;
  return [...$('map').querySelectorAll('text')].some(t =>
    +t.getAttribute('x') === x && +t.getAttribute('y') === y + 8 && t.getAttribute('fill') === farbe);
};
step('v91: am Zugende jeder Kampf einzeln – erst die Stadt, dann die Flanke, mit beiden Werten', () => {
  const { S, pi, C, E } = kampfLage();
  SET('COMBAT_MS', 1000);
  G('prefs').tipp = false;                 // der Hinweis zum Überspringen stand noch nie da (v122)
  try {
    zugEnde();
    const k = G('ui').combat;
    if (!k) throw new Error('kein Nachspiel');
    if (k.kaempfe.map(f => f.art).join() !== 'stadt,flanke') throw new Error('Reihenfolge: ' + k.kaempfe.map(f => f.art).join());
    // Bild 1: die Stadt – sie hält, die Armee verteidigt mit. Gerechnet ist schon alles (auch die
    // Flanke danach), gezeichnet der Stand davor.
    if (S.armies.includes(E)) throw new Error('die Flanke ist nicht schon gerechnet');
    if (!armeeGezeichnet(E.r, E.c, E.owner)) throw new Error('Bild 1 zeigt die Armee an der Stadt nicht mehr');
    if (!window.document.body.classList.contains('blocked')) throw new Error('Leiste während des Nachspiels nicht gesperrt');
    const b1 = [fightText('fight-a'), fightText('fight-sign'), fightText('fight-d'), fightText('fight-caption')];
    // C ist die Hauptstadt des Bots: seit v115 alles doppelt – 2 · (3 Bevölkerung + Armee 3) = 12 (v113: 2 · 3 + 3 = 9)
    if (JSON.stringify(b1) !== JSON.stringify(['⚔️ 5', '≤', '🛡️ 12', 'hält']))             // v122: nur der Ausgang
      throw new Error('Bild 1: ' + b1.join(' | '));
    if ($('map').querySelectorAll('.fight-from').length !== 1) throw new Error('Stadt: nicht genau der Angreifer markiert');
    // Die Werte verdecken weder die Figuren der Angreifer noch das Kampffeld (in jedem Bild)
    const figur = G('HEX') * 0.55;
    const kasten = cls => ['x', 'y', 'width', 'height'].map(a => +$('map').querySelector('.' + cls + '-box').getAttribute(a));
    const freiVonWerten = bild => {
      for (const p of $('map').querySelectorAll('.fight-from, .fight-field')) {
        const [hx, hy] = p.getAttribute('transform').match(/translate\(([-\d.]+),([-\d.]+)\)/).slice(1).map(Number);
        for (const cls of ['fight-a', 'fight-d']) {
          const [x, y, w, h] = kasten(cls);
          if (hx + figur > x && hx - figur < x + w && hy + figur > y && hy - figur < y + h)
            throw new Error(bild + ': ' + cls + ' verdeckt das Feld ' + p.getAttribute('class') + ' bei ' + hx + ',' + hy);
        }
      }
    };
    freiVonWerten('Bild 1');
    // Ein Neuzeichnen zwischendurch (Tutorial, …) behält das Kampfbild – und speichert nicht:
    // gekämpft ist schon, gewechselt noch nicht; nach dem Neuladen käme der Kampf ein zweites Mal
    const gespeichert = () => G('load')('hochciv.save');
    if (!gespeichert()) throw new Error('kein Spielstand gespeichert');
    G('redraw')();
    if (fightText('fight-caption') !== 'hält' || !armeeGezeichnet(E.r, E.c, E.owner))
      throw new Error('Neuzeichnen während des Nachspiels zeigt schon den Stand danach');
    if (gespeichert().sieges[pi + '|' + C.id] || !gespeichert().armies.some(a => a.id === E.id))
      throw new Error('während des Nachspiels gespeichert: der Kampf käme nach dem Neuladen doppelt');
    // Der Hinweis zum Überspringen liegt unten (über der gesperrten Leiste) und bleibt stehen
    const hinweis = $('toast');
    if (!hinweis.classList.contains('show') || !hinweis.classList.contains('unten') ||
      hinweis.textContent !== '2 Kämpfe – Tippen auf die Karte überspringt')
      throw new Error('Hinweis: ' + hinweis.className + ' „' + hinweis.textContent + '"');
    // Während des Nachspiels: kein zweites Zugende, kein Feldblatt
    const seq = S.logSeq;
    zugEnde();
    if (S.logSeq !== seq || S.cur !== pi) throw new Error('„Zug beenden" wirkte während des Nachspiels');
    // Bild 2: die Flanke – Macht 5 gegen 3, die Armee steht im Bild noch (Stand davor)
    G('combatNext')();
    const b2 = [fightText('fight-a'), fightText('fight-sign'), fightText('fight-d'), fightText('fight-caption')];
    if (JSON.stringify(b2) !== JSON.stringify(['⚔️ 5', '>', '🛡️ 3', 'Armee zerstört']))
      throw new Error('Bild 2: ' + b2.join(' | '));
    if ($('map').querySelectorAll('.fight-from').length !== 2) throw new Error('Flanke: nicht beide Felder markiert');
    if (!armeeGezeichnet(E.r, E.c, E.owner)) throw new Error('Bild 2 zeigt die Armee vor der Flanke nicht');
    freiVonWerten('Bild 2');
    // Englisch
    G('switchLang')('en');
    try {
      G('clearMissing')();
      const cap = k.kaempfe.map(f => G('combatCaption')(f)).join(' | ');
      if (cap !== 'holds | army destroyed') throw new Error('englisch: ' + cap);
      const fehlt = G('missingStrings')();
      if (fehlt.length) throw new Error('ohne Übersetzung: ' + fehlt.join(' | '));
    } finally { G('switchLang')('de'); }
    // Ein Tipp auf die Karte überspringt den Rest; danach geht es wie gewohnt weiter
    SET('COMBAT_MS', 0);
    G('tapHex')(C.r, C.c);
    if (G('ui').combat) throw new Error('Tippen hat nicht übersprungen');
    // weder der Hinweis noch – doppelt zum eben Gezeigten – der letzte Kampf als Meldung
    if (hinweis.classList.contains('show')) throw new Error('nach dem Nachspiel steht noch: „' + hinweis.textContent + '"');
    if (S.sieges[pi + '|' + C.id] || S.armies.includes(E)) throw new Error('Ausgang: die Stadt hält (keine Belagerung), die Armee fällt');
    if (G('S').cur === pi || !G('ui').botLock) throw new Error('nach dem Nachspiel kein Zugwechsel mit Bot-Blatt');
    let guard = 0;
    while (G('ui').botLock && guard++ < 10) $('bot-next').onclick();
  } finally { SET('COMBAT_MS', 0); }
  console.log('       Bild 1: ⚔️ 5 ≤ 🛡️ 12 · hält · Bild 2: ⚔️ 5 > 🛡️ 3 · Armee zerstört · Tipp überspringt');
});
step('v90: das Menü (☰) beendet ein laufendes Nachspiel, bevor es öffnet', () => {
  const { S, pi, C, E } = kampfLage();
  SET('COMBAT_MS', 1000);
  try {
    zugEnde();
    if (!G('ui').combat) throw new Error('kein Nachspiel');
    SET('COMBAT_MS', 0);
    $('g-menu').onclick();
    if (G('ui').combat) throw new Error('das Nachspiel läuft weiter');
    if (!$('overlay').classList.contains('show')) throw new Error('das Menü ist nicht offen');
    if (G('S').cur === pi && !G('ui').botLock) throw new Error('kein Zugwechsel');
    if (S.sieges[pi + '|' + C.id] || S.armies.includes(E)) throw new Error('Ausgang: die Stadt hält, die Armee fällt');
    G('closeModal')();
    let guard = 0;
    while (G('ui').botLock && guard++ < 10) $('bot-next').onclick();
  } finally { SET('COMBAT_MS', 0); }
  console.log('       ☰ mitten im Nachspiel: Rest übersprungen, Zug gewechselt, dann das Menü');
});
step('v90: im Zug eines Bots erst der Kampf, dann das Blatt', () => {
  const S = griechenSpiel('basis'), pi = S.cur;
  // Ein Bot mit einer Armee an der eigenen Hauptstadt; sein Zug selbst tut nichts (botTurn
  // stillgelegt), damit genau dieser Angriff übrig bleibt.
  const cap = G('capitalOf')(S, pi);
  const bi = S.players.findIndex(p => p.kind === 'bot');
  const spot = G('neighbors')(cap.r, cap.c).find(([r, c]) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c));
  S.armies.push({ id: 991, owner: bi, r: spot[0], c: spot[1], mp: 0, born: 0 });
  const echt = G('botTurn');
  SET('botTurn', () => { });
  SET('COMBAT_MS', 1000);
  try {
    // bis zum Zug dieses Bots durchklicken
    zugEnde();
    let guard = 0;
    while (G('S').cur !== bi && G('ui').botLock && guard++ < 10) $('bot-next').onclick();
    const k = G('ui').combat;
    if (!k) throw new Error('kein Nachspiel im Bot-Zug');
    if ($('sheet').classList.contains('open')) throw new Error('das Bot-Blatt ist schon offen');
    if (k.kaempfe[0].art !== 'stadt' || k.kaempfe[0].pi !== bi) throw new Error('falscher Kampf: ' + JSON.stringify(k.kaempfe[0]).slice(0, 80));
    SET('COMBAT_MS', 0);
    G('combatNext')();
    if (G('ui').combat || !$('sheet').classList.contains('open') || !$('bot-next')) throw new Error('nach dem Nachspiel kein Bot-Blatt');
    guard = 0;
    while (G('ui').botLock && guard++ < 10) $('bot-next').onclick();
  } finally { SET('botTurn', echt); SET('COMBAT_MS', 0); }
  console.log('       Bot-Angriff auf die Hauptstadt: erst das Kampfbild, dann das Blatt mit „Weiter"');
});
step('v90: Zugfolge nach Plätzen – Plättchenkarte zu dritt mit zweimal Russland', () => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=drei]').onclick();
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  ['russland', 'griechenland', 'russland'].forEach((civ, i) => {
    const sel = $('setup-list').children[i].querySelector('[data-civpick]');
    sel.value = civ; sel.onchange();
  });
  $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
  [1, 2].forEach(i => $('setup-list').children[i].querySelector('[data-kind="bot"]').onclick());
  $('setup-start').value = '1'; $('setup-start').onchange();
  const mitEreignis = $('setup-events').checked;
  $('setup-events').checked = false; $('setup-events').onchange();
  $('setup-go').onclick();
  $('setup-events').checked = mitEreignis; $('setup-events').onchange();
  G('closeModal')();
  {
    const st = G('placeState'), seat = G('placeSeatNow')();
    const rcs = G('slotRC')(st.plan, seat.slot), ok = G('placeOptions')(st.plan, seat, st.o);
    const i = ok.indexOf(true);
    G('plTap')(rcs[i][0], rcs[i][1]); G('placeConfirm')();
  }
  const S = G('S');
  const reihe = S.players.map(p => p.civ + '/' + p.slot).join(' ');
  if (reihe !== 'russland/0 griechenland/1 russland/2') throw new Error('Zugfolge: ' + reihe);
  if (S.players[S.startIdx].slot !== 1) throw new Error('Startspieler nicht Platz 2');
  // die klassische Aufstellung bleibt bei Russland → Griechenland → England → Wikinger
  const K = (() => { frischesSpiel(); return G('S'); })();
  if (K.players.map(p => p.civ).join() !== 'russland,griechenland,england,wikinger')
    throw new Error('klassisch: ' + K.players.map(p => p.civ).join());
  console.log('       Plätze 1–3 (Russland, Griechenland, Russland) ziehen in dieser Reihenfolge, ab Platz 2 · klassisch unverändert');
});

step('v92/v102: Menü – „Erstes Spiel" rot ganz oben, „Neues Spiel" darunter; mit Spielstand „Spiel fortsetzen" rot oben', () => {
  G('show')('screen-menu');
  const gespeichert = window.localStorage.getItem('hochciv.save');
  window.localStorage.removeItem('hochciv.save'); G('menuButtons')();
  const knoepfe = [...$('screen-menu').querySelectorAll('.menu-actions .btn')].filter(b => !b.hidden);
  if (knoepfe.map(b => b.id).join() !== 'm-first,m-new') throw new Error('Knöpfe: ' + knoepfe.map(b => b.id).join());
  if (knoepfe[0].id !== 'm-first') throw new Error('oben steht ' + knoepfe[0].id);
  if (!$('m-first').classList.contains('primary')) throw new Error('„Erstes Spiel" ist nicht rot');
  const rot = knoepfe.filter(b => b.classList.contains('primary')).map(b => b.id);
  if (rot.join() !== 'm-first') throw new Error('rot sind: ' + rot.join());
  if ($('m-first').textContent.trim() !== 'Erstes Spiel') throw new Error('Text: ' + $('m-first').textContent);
  G('switchLang')('en');
  const en = $('m-first').textContent.trim();
  G('switchLang')('de');
  if (en !== 'First game') throw new Error('englisch: ' + en);
  // mit Spielstand: „Spiel fortsetzen" oben und rot, „Erstes Spiel" nicht mehr rot
  window.localStorage.setItem('hochciv.save', JSON.stringify(G('S') || {}));
  G('menuButtons')();
  const mit = [...$('screen-menu').querySelectorAll('.menu-actions .btn')].filter(b => !b.hidden);
  const rotMit = mit.filter(b => b.classList.contains('primary')).map(b => b.id).join();
  if (gespeichert == null) window.localStorage.removeItem('hochciv.save'); else window.localStorage.setItem('hochciv.save', gespeichert);
  G('menuButtons')();
  if (mit[0].id !== 'm-continue' || rotMit !== 'm-continue') throw new Error('mit Spielstand: ' + mit.map(b => b.id).join() + ' · rot: ' + rotMit);
  console.log('       ' + knoepfe.map(b => b.id + (b.classList.contains('primary') ? ' (rot)' : '')).join(', ') + ' · mit Spielstand: m-continue (rot) oben');
});
/* ======================================================= v94 (v95: je Aktion eine Szene, Tempo)
   Züge von KI und Bots nachspielen statt des Blatts mit „Weiter". Oben laufen alle älteren
   Schritte mit Animationen „Keine" (wie bis v93); hier ist die Einstellung an (ab Werk
   „Langsam"). ANIM_MS 0: alles läuft sofort durch. ANIM_MS groß: der Zeitgeber kommt während
   eines Schritts nie – die Szenen schaltet animNext weiter, so wie er es täte. */
const mitAnimation = (ms, fn, stufe = 'langsam') => {
  const vorher = [G('prefs').anim, G('ANIM_MS')];
  G('prefs').anim = stufe; SET('ANIM_MS', ms);
  try { return fn(); } finally {
    if (G('ui').anim) { SET('ANIM_MS', 0); G('endAnim')(); }
    G('prefs').anim = vorher[0]; SET('ANIM_MS', vorher[1]);
  }
};
/* Was sich auf der Karte bewegt (v125, js/ui/bewegung.js), läuft Bild für Bild nach performance.now. Hier steht die Uhr,
   bis der Schritt sie weiterdreht: `bild(ms)` zeigt den Stand so lange nach dem Beginn und sagt, ob es noch weiterläuft. */
const mitFilm = fn => {
  const uhr = window.performance, echt = [window.requestAnimationFrame, window.cancelAnimationFrame], start = 5e6, liste = new Map();
  let jetzt = start, nr = 0;
  window.requestAnimationFrame = f => { liste.set(++nr, f); return nr; };
  window.cancelAnimationFrame = id => { liste.delete(id); };
  Object.defineProperty(uhr, 'now', { configurable: true, value: () => jetzt });
  const bild = ms => { jetzt = start + ms; const dran = [...liste.values()]; liste.clear(); dran.forEach(f => f(jetzt)); return liste.size > 0; };
  try { return fn(bild); } finally { delete uhr.now; [window.requestAnimationFrame, window.cancelAnimationFrame] = echt; }
};
// Wo eine gezogene Armee gerade steht, und wie weit ihre Spur reicht
const armeeZieht = () => [...$('map').querySelectorAll('.anim-armee')].map(g => g.getAttribute('transform').match(/translate\((-?[\d.]+),(-?[\d.]+)\)/).slice(1).map(Number));
const nahBei = (a, b, d = 0.06) => !!a && Math.hypot(a[0] - b[0], a[1] - b[1]) <= d;
const goldFelder = () => $('map').querySelectorAll('polygon[fill="rgba(255,214,102,.30)"]').length;
const werIst = pi => { const p = G('S').players[pi]; return G('civOf')(p).n + (p.kind === 'ki' ? ' (KI)' : p.kind === 'bot' ? ' (Bot)' : ''); };
step('v95/v102: Animationen im Spielmenü – Langsam (ab Werk) / Schnell / Keine, gemerkt, v94-Häkchen übernommen, englisch', () => {
  const vorher = window.localStorage.getItem('hochciv.prefs'), jetzt = G('prefs').anim;
  try {
    window.localStorage.removeItem('hochciv.prefs');
    G('loadPrefs')();
    if (G('prefs').anim !== 'langsam') throw new Error('ab Werk: ' + G('prefs').anim);
    G('show')('screen-game'); $('g-menu').onclick();
    const knoepfe = () => [...$('mm-anim').querySelectorAll('[data-anim]')];
    if (knoepfe().map(b => b.dataset.anim + '=' + b.textContent.trim()).join() !== 'langsam=Langsam,schnell=Schnell,aus=Keine')
      throw new Error('Einträge: ' + knoepfe().map(b => b.textContent).join());
    if (knoepfe().find(b => b.classList.contains('on')).dataset.anim !== 'langsam') throw new Error('ab Werk nicht „Langsam" markiert');
    for (const stufe of ['schnell', 'aus', 'langsam']) {
      knoepfe().find(b => b.dataset.anim === stufe).onclick();
      if (knoepfe().filter(b => b.classList.contains('on')).map(b => b.dataset.anim).join() !== stufe) throw new Error(stufe + ' nicht markiert');
      G('prefs').anim = 'x'; G('loadPrefs')();
      if (G('prefs').anim !== stufe) throw new Error(stufe + ' nicht gemerkt: ' + G('prefs').anim);
    }
    // gespeichert von v94 mit Häkchen „Keine Animationen" – bzw. ohne
    window.localStorage.setItem('hochciv.prefs', JSON.stringify({ listPrice: false, noAnim: true }));
    G('loadPrefs')();
    const alt = G('prefs').anim;
    window.localStorage.setItem('hochciv.prefs', JSON.stringify({ listPrice: true, noAnim: false }));
    G('loadPrefs')();
    if (alt !== 'aus' || G('prefs').anim !== 'langsam') throw new Error('v94 übernommen: ' + alt + ' / ' + G('prefs').anim);
    G('closeModal')();
    G('clearMissing')();
    G('switchLang')('en');
    $('g-menu').onclick();
    const zeile = window.document.querySelector('.mm-row span').textContent.trim();
    const eintraege = knoepfe().map(b => b.textContent.trim()).join('/');
    G('closeModal')();
    G('switchLang')('de');
    if (zeile !== 'Animations' || eintraege !== 'Slow/Fast/None') throw new Error('englisch: ' + zeile + ' | ' + eintraege);
    console.log('       ' + zeile + ': ' + eintraege);
  } finally {
    if (vorher == null) window.localStorage.removeItem('hochciv.prefs'); else window.localStorage.setItem('hochciv.prefs', vorher);
    G('prefs').anim = jetzt;
    G('closeModal')();
    G('show')('screen-game');
  }
});
step('v94: nach dem Zugende laufen alle Bots durch, bis du wieder dran bist – kein Blatt, alles im Protokoll', () => {
  mitAnimation(0, () => {
    const S = griechenSpiel('basis'), pi = S.cur, r0 = S.round, seq = S.logSeq;
    $('sheet-body').innerHTML = '';                                     // das Blatt behält sonst den Inhalt des letzten
    zugEnde();
    if (S.cur === pi && S.round === r0) zugEnde();          // eine Warnung bestätigen
    if (G('ui').botLock || $('sheet').classList.contains('open') || $('bot-next')) throw new Error('ein Blatt steht');
    if (S.cur !== pi || S.round !== r0 + 1) throw new Error(`nicht wieder dran: Runde ${S.round}, am Zug ${S.cur}`);
    if (G('ui').anim || window.document.body.classList.contains('blocked')) throw new Error('noch gesperrt');
    // v102: kein Hinweis „… ist am Zug" – die Kopfzeile sagt es; der Satz der Szenen ist weg
    const tt = $('toast');
    if (tt.classList.contains('show') && (tt.classList.contains('anim') || /ist am Zug/.test(tt.textContent))) throw new Error('Meldung: ' + tt.textContent);
    if (!/^Griechenland/.test($('hud-name').textContent)) throw new Error('Kopfzeile: ' + $('hud-name').textContent);
    // Im Protokoll: jeder Bot mit seiner Überschrift und seinen Aktionen
    const neu = G('logSince')(S, seq);
    const bots = S.players.map((p, i) => i).filter(i => i !== pi);
    G('logModal')();
    const prot = $('ov-body').textContent;
    G('closeModal')();
    for (const bi of bots) {
      const kopf = neu.findIndex(l => l.c === 'head' && l.m.includes(werIst(bi)));
      if (kopf < 0 || !prot.includes(neu[kopf].m)) throw new Error('keine Überschrift für ' + werIst(bi));
      const akt = neu.slice(kopf + 1).filter(l => l.c === 'act');
      if (akt.length && !prot.includes(akt[0].m)) throw new Error('die Aktion von ' + werIst(bi) + ' fehlt im Protokoll');
    }
    if (!neu.some(l => l.c === 'act')) throw new Error('kein Bot hat etwas getan');      // einer allein darf es: wer überall unter 4 würfelt, tut nichts
    console.log(`       3 Bots in einem Rutsch · Runde ${S.round}, Griechenland am Zug · ${neu.filter(l => l.c === 'act').length} Aktionen im Protokoll`);
  });
});
step('v94: zwei Menschen am Tisch – die Bots dazwischen laufen durch, dann ist der andere Mensch dran', () => {
  mitAnimation(0, () => {
    $('m-new').onclick();
    $('setup-mode').querySelector('[data-mode=vier]').onclick();
    $('setup-map').value = '0'; $('setup-map').onchange();
    ['human', 'bot', 'human', 'ki'].forEach((k, i) => $('setup-list').children[i].querySelector(`[data-kind="${k}"]`).onclick());
    $('setup-go').onclick();
    const S = G('S'), arten = () => S.players.map(p => p.kind);
    const mensch = S.players.map((p, i) => i).filter(i => S.players[i].kind === 'human');
    const zugEnde = () => { const wer = S.cur; $('a-end').onclick(); if (S.cur === wer) $('a-end').onclick(); };
    const folge = [];
    for (let n = 0; n < 4; n++) {
      if (G('P')(S).kind !== 'human') throw new Error('kein Mensch am Zug: ' + arten()[S.cur]);
      folge.push(S.cur + '@' + S.round);
      zugEnde();
      if (G('ui').botLock || G('ui').anim) throw new Error('angehalten');
    }
    if (mensch.length !== 2 || new Set(folge.map(f => f.split('@')[0])).size !== 2) throw new Error('Folge: ' + folge.join(' '));
    console.log('       Aufstellung ' + arten().join('/') + ' · Menschen am Zug: ' + folge.join(' → '));
  });
});
step('v94: Szene für Szene – Karte, Satz unten, Sperre; ein Tipp überspringt den Rest des Zugs', () => {
  mitAnimation(100000, () => {
    const S = griechenSpiel('basis'), pi = S.cur;
    const cap = G('capitalOf')(S, pi), hinweis = () => { const e = $('toast').querySelector('small'); return e && e.textContent; };
    G('prefs').tipp = false;
    zugEnde();
    if (!G('ui').anim && S.cur === pi) zugEnde();
    const a = G('ui').anim;
    if (!a) throw new Error('kein Nachspiel');
    const bi = S.cur, t = $('toast');
    if (bi === pi || a.szenen.some(s => s.pi !== bi)) throw new Error('falscher Zug');
    if (G('ui').botLock || $('sheet').classList.contains('open')) throw new Error('ein Blatt steht');
    if (!window.document.body.classList.contains('blocked')) throw new Error('Leiste nicht gesperrt');
    const arten = [];
    for (let i = 0; i < a.szenen.length; i++) {
      const s = a.szenen[i];
      if (G('ui').anim !== a || a.i !== i) throw new Error('Szene ' + i + ' nicht an der Reihe');
      arten.push(s.art);
      // der Satz: was geschieht, darunter – nur beim allerersten Nachspiel auf dem Gerät (v122) – „Tippen …"
      const satz = G('animText')(s, werIst(bi));
      if (!t.classList.contains('show') || !t.classList.contains('unten') || !t.classList.contains('anim')) throw new Error('kein Satz unten');
      if (t.querySelector('b').textContent !== satz || hinweis() !== 'Tippen auf die Karte überspringt') throw new Error('Satz: ' + t.textContent);
      // die Karte: der Stand nach der Szene, das Neue golden, Ringe und Marken – wo eine Grenze wächst (v125) oder ein Wunder entsteht (v126), sagt die es
      const ohne = l => l.filter(([r, c]) => !s.lauf.liste.some(e => (e.gebiet || e.art === 'wunder') && e.ort[0] === r && e.ort[1] === c)).length;
      if (goldFelder() !== ohne(s.felder)) throw new Error(`${s.art}: ${goldFelder()} goldene Felder statt ${ohne(s.felder)}`);
      if ($('map').querySelectorAll('.anim-ring').length !== ohne(s.ringe)) throw new Error(s.art + ': Ringe');
      if (s.art === 'gruenden' && (ohne(s.felder) || ohne(s.ringe) || !$('map').querySelector('.bw-grenze'))) throw new Error('gründen: keine wachsende Grenze');
      if (s.art === 'wunder' && (ohne(s.felder) || ohne(s.ringe) || !$('map').querySelector('.bw-wunder'))) throw new Error('Wunder: entsteht nicht');
      const marken = [...$('map').querySelectorAll('.anim-marke')].map(m => m.textContent).join();
      if (marken !== s.marken.map(m => m.text).join()) throw new Error(s.art + ': Marken ' + marken);
      const gleiten = new Set(s.zuege.map(z => z.id));
      for (const ar of s.bild.armies) {
        if (gleiten.has(ar.id) === armeeGezeichnet(ar.r, ar.c, ar.owner)) throw new Error(s.art + ': Armee ' + ar.id + ' falsch gezeichnet');
      }
      // Zugende geht nicht, das Protokoll (Leiste) ist gesperrt
      zugEnde();
      if (G('ui').anim !== a) throw new Error('„Zug beenden" hat eingegriffen');
      G('animNext')();
    }
    if (G('ui').anim === a) throw new Error('nach der letzten Szene nicht zu Ende');
    if (!arten.length || arten.includes('sonst') && arten.length === 1) throw new Error('Szenen: ' + arten.join());
    // jetzt der nächste Bot – ein Tipp auf die Karte überspringt jeweils den Rest seines Zugs,
    // auch einer auf den Rand neben den Feldern (der erste hier)
    let n = 0, guard = 0;
    while (G('ui').anim && guard++ < 6) {
      const b = G('ui').anim, wer = S.cur;
      if (wer === bi) throw new Error('derselbe Bot zweimal');
      if (hinweis() || $('toast').textContent !== G('animText')(b.szenen[b.i], werIst(wer))) throw new Error('der Hinweis steht ein zweites Mal: ' + $('toast').textContent);
      if (!G('load')('hochciv.prefs').tipp) throw new Error('nicht gemerkt, dass der Hinweis da stand');
      if (n === 0) $('map').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      else G('tapHex')(cap.r, cap.c);
      if (G('ui').anim === b || S.cur === wer && G('ui').anim) throw new Error('Tipp hat nicht übersprungen');
      if ($('sheet').classList.contains('open')) throw new Error('Tipp hat das Stadtblatt geöffnet');
      n++;
    }
    if (!n) throw new Error('kein weiterer Bot zum Überspringen');
    if (S.cur !== pi || G('ui').anim || G('ui').botLock) throw new Error('nicht wieder dran');
    if (window.document.body.classList.contains('blocked')) throw new Error('Leiste bleibt gesperrt');
    if (t.classList.contains('show') && t.classList.contains('anim')) throw new Error('der Satz bleibt stehen: ' + t.textContent);
    if (!/^Griechenland/.test($('hud-name').textContent)) throw new Error('Kopfzeile: ' + $('hud-name').textContent);
    console.log(`       ${werIst(bi)}: ${arten.join(' → ')} · danach ${n} Bots per Tipp übersprungen · wieder dran`);
  });
});
step('v94: eine Szene auf der Karte – die Armee gleitet, die Spur bleibt, +1 an der Stadt, ohne Bewegung gleich das Ende', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const S = griechenSpiel('basis');
    const bi = S.players.findIndex(p => p.kind === 'bot'), cap = G('capitalOf')(S, bi);
    const frei = (r, c) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c);
    const [fr, fc] = G('neighbors')(cap.r, cap.c).find(([r, c]) => frei(r, c));
    S.armies.push({ id: 977, owner: bi, r: cap.r, c: cap.c, mp: 2, born: 0 });
    const A = G('animSnap')(S);
    const ar = S.armies.find(x => x.id === 977); ar.r = fr; ar.c = fc;
    const B = G('animSnap')(S);
    cap.pop += 1;
    const C = G('animSnap')(S);
    S.armies.push({ id: 978, owner: bi, r: cap.r, c: cap.c, mp: 2, born: S.round });   // zuletzt: eine neue Armee
    const D = G('animSnap')(S);
    const szenen = G('animSzenen')({ vor: A, bilder: [{ m: 'zieht', snap: B }, { m: 'wächst', snap: C }, { m: 'baut', snap: D }] }, bi);
    if (szenen.map(s => s.art).join() !== 'zug,wachsen,armee') throw new Error('Szenen: ' + szenen.map(s => s.art).join());
    let fertig = null;
    G('playAnim')(szenen, g => { fertig = g; });
    // Bild 1: die Armee gleitet von der Hauptstadt aufs Nachbarfeld
    const HEX = G('HEX'), [x0, y0] = G('hexCenter')(cap.r, cap.c, HEX), [x1, y1] = G('hexCenter')(fr, fc, HEX);
    const spur = $('map').querySelectorAll('.anim-spur'), spurBis = () => spur[0].getAttribute('points').split(' ').map(p => p.split(',').map(Number));
    if (armeeZieht().length !== 1 || !nahBei(armeeZieht()[0], [x0, y0])) throw new Error('beginnt nicht in der Hauptstadt');
    if (armeeGezeichnet(fr, fc, bi) || armeeGezeichnet(cap.r, cap.c, bi)) throw new Error('die Armee steht zusätzlich still');
    if (!bild(30000) || nahBei(armeeZieht()[0], [x0, y0], 2) || nahBei(armeeZieht()[0], [x1, y1], 2)) throw new Error('kein Gleiten');
    if (bild(150000) || !nahBei(armeeZieht()[0], [x1, y1])) throw new Error('kommt nicht an');
    if (spur.length !== 1 || !nahBei(spurBis()[0], [x0, y0]) || !nahBei(spurBis().pop(), [x1, y1])) throw new Error('keine Spur');
    if (spur[0].getAttribute('stroke') !== G('civOf')(S.players[bi]).color) throw new Error('Spur nicht in der Farbe des Reichs');
    if (goldFelder() !== 1 || !/zieht eine Armee$/.test($('toast').textContent)) throw new Error('Bild 1: ' + $('toast').textContent);
    // gezeichnet ist der Stand nach der Szene – nicht schon das Ende des Zugs
    const stadtZahl = () => [...$('map').querySelectorAll('text')].filter(t => t.textContent === String(cap.pop)).length;
    const neuZahl = stadtZahl();
    if (G('ui').anim.szenen[0].bild.cities.find(c => c.id === cap.id).pop !== cap.pop - 1) throw new Error('Stand vor dem Wachsen');
    // Bild 2: die Hauptstadt wächst, die Armee steht jetzt
    G('animNext')();
    const marke = $('map').querySelectorAll('.anim-marke');
    if (marke.length !== 1 || marke[0].textContent !== '+1' || $('map').querySelector('.anim-armee')) throw new Error('Bild 2: Marke');
    if (!armeeGezeichnet(fr, fc, bi) || !/lässt eine Stadt wachsen/.test($('toast').textContent)) throw new Error('Bild 2: ' + $('toast').textContent);
    if (armeeGezeichnet(cap.r, cap.c, bi)) throw new Error('die Armee aus Bild 3 steht schon da');
    if (stadtZahl() <= neuZahl) throw new Error('Bild 1 zeigte die Stadt schon gewachsen');
    // Bild 3: die neue Armee in der Hauptstadt, mit Ring
    G('animNext')();
    if (!armeeGezeichnet(cap.r, cap.c, bi) || $('map').querySelectorAll('.anim-ring').length !== 1 || !/baut eine Armee/.test($('toast').textContent)) throw new Error('Bild 3: ' + $('toast').textContent);
    // Wer reduzierte Bewegung eingestellt hat, sieht gleich das Ende – ohne <animate>
    G('animNext')(); G('animNext')();                             // (zu Ende – zweimal schadet nicht)
    if (fertig !== true || G('ui').anim) throw new Error('nicht zu Ende');
    const mm = window.matchMedia;
    window.matchMedia = q => ({ matches: /reduce/.test(q) });
    try {
      G('playAnim')(szenen, () => { });
      if ($('map').querySelector('animate') || armeeZieht().length !== 1 || !nahBei(armeeZieht()[0], [x1, y1]) || bild(200000)) throw new Error('reduzierte Bewegung: es bewegt sich');
      G('animNext')();
      if ($('map').querySelector('animate') || !$('map').querySelector('.anim-marke')) throw new Error('reduzierte Bewegung, Bild 2');
      G('animNext')();
      if ($('map').querySelector('animate') || !$('map').querySelector('.anim-ring')) throw new Error('reduzierte Bewegung, Bild 3');
      G('endAnim')();
    } finally { window.matchMedia = mm; }
    // Takt (v95): Langsam 1,5 × ANIM_MS je Szene, immer; Schnell wie v94 – ANIM_MS, ab 8 Szenen
    // kürzer, höchstens bis 60 %; gezogene Armeen je das 1,4-Fache. Der Zeitgeber wird dafür
    // nur mitgeschrieben – die Szenen schaltet animNext.
    const echterZeitgeber = window.setTimeout, takte = {};
    const M = G('ANIM_MS'), lang = Array.from({ length: 14 }, () => szenen[1]);
    window.setTimeout = (fn, ms) => { if (fn === G('animNext')) takte[G('prefs').anim + G('ui').anim.szenen.length].push(ms); return 0; };
    try {
      for (const stufe of ['langsam', 'schnell']) for (const liste of [szenen, lang]) {
        G('prefs').anim = stufe; takte[stufe + liste.length] = [];
        G('playAnim')(liste, () => { });
        G('animNext')(); G('animNext')();
        G('endAnim')();
      }
    } finally { window.setTimeout = echterZeitgeber; G('prefs').anim = 'langsam'; }
    const soll = { langsam3: [2.1, 1.5, 1.5], langsam14: [1.5, 1.5, 1.5], schnell3: [1.4, 1, 1], schnell14: [0.6, 0.6, 0.6] };
    for (const k in soll) if (takte[k].join() !== soll[k].map(f => Math.round(M * f)).join()) throw new Error('Takt ' + k + ': ' + takte[k].join());
    // Englisch
    G('clearMissing')();
    G('switchLang')('en');
    G('playAnim')(szenen, () => { });
    const en = $('toast').textContent;
    G('endAnim')();
    G('switchLang')('de');
    if (!/moves an army$/.test(en) || G('missingStrings')().length) throw new Error('englisch: ' + en + ' ' + G('missingStrings')().join(' | '));
    console.log('       Bild 1: Armee gleitet ' + `${cap.r}/${cap.c} → ${fr}/${fc}` + ', Spur · Bild 2: +1 · Bild 3: Ring · ohne Bewegung: gleich das Ende · „' + en + '"');
  }));
});
step('v94: der Kampf eines Bots kommt nach seinen Szenen, dann geht es gleich weiter', () => {
  mitAnimation(100000, () => {
    const S = griechenSpiel('basis'), pi = S.cur;
    const cap = G('capitalOf')(S, pi);
    const bi = S.players.findIndex(p => p.kind === 'bot');
    const spot = G('neighbors')(cap.r, cap.c).find(([r, c]) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c));
    S.armies.push({ id: 991, owner: bi, r: spot[0], c: spot[1], mp: 0, born: 0 });
    // sein Zug: nur die Hauptstadt wachsen lassen (eine Szene), dann greift die Armee an
    const echt = G('botTurn');
    SET('botTurn', (S2, i) => { if (i === bi) G('growCity')(S2, i, G('capitalOf')(S2, i), 'paid'); });
    SET('COMBAT_MS', 1000);
    try {
      zugEnde();
      if (!G('ui').anim && S.cur === pi) zugEnde();
      const a = G('ui').anim;
      if (!a || S.cur !== bi || a.szenen.map(s => s.art).join() !== 'wachsen') throw new Error('erst die Szene: ' + (a && a.szenen.map(s => s.art).join()));
      if (G('ui').combat) throw new Error('Kampf schon während der Szene');
      G('animNext')();
      const k = G('ui').combat;
      if (G('ui').anim || !k || k.kaempfe[0].pi !== bi || k.kaempfe[0].art !== 'stadt') throw new Error('dann der Kampf');
      const t = $('toast');
      if (t.classList.contains('show') && /wachsen/.test(t.textContent)) throw new Error('der Satz der Szene steht über dem Kampf: ' + t.textContent);
      if (!window.document.body.classList.contains('blocked')) throw new Error('Leiste im Kampf nicht gesperrt');
      SET('COMBAT_MS', 0);
      G('combatNext')();
      if (G('ui').combat || G('ui').anim || G('ui').botLock || $('sheet').classList.contains('open')) throw new Error('danach hängt es');
      if (S.cur !== pi) throw new Error('nicht wieder dran: ' + S.cur);
    } finally { SET('botTurn', echt); SET('COMBAT_MS', 0); }
    console.log('       ' + werIst(bi) + ': Szene „wachsen" → Kampf an der Hauptstadt → die übrigen Bots → wieder dran');
  });
});
step('v94: neu geladen mitten im Nachspiel – der Bot zieht nicht noch einmal, es geht beim nächsten weiter', () => {
  mitAnimation(100000, () => {
    const S0 = griechenSpiel('basis'), pi = S0.cur;
    zugEnde();
    if (!G('ui').anim && S0.cur === pi) zugEnde();
    const alt = G('ui').anim;
    if (!alt) throw new Error('kein Nachspiel');
    const bi = S0.cur, runde = S0.round;
    // wie ein Neustart der App: der gespeicherte Stand, alles andere frisch (runBots käme nach 400 ms)
    G('show')('screen-menu');
    $('m-continue').hidden = false;
    $('m-continue').onclick();
    if (G('ui').anim || window.document.body.classList.contains('blocked') || $('toast').classList.contains('anim')) throw new Error('vom alten Nachspiel blieb etwas stehen');
    const S = G('S');
    if (S === S0 || S.cur !== bi || !S.autoPlayed) throw new Error('nicht der gespeicherte Stand');
    G('runBots')();
    const kopf = S.log.filter(l => l.c === 'head' && l.m.includes(werIst(bi)) && l.m.includes(G('T')('Runde %s', runde)));
    if (kopf.length !== 1) throw new Error(werIst(bi) + ' zog ' + kopf.length + '×');
    const a = G('ui').anim;
    if (S.cur === bi || (a && a.szenen.some(s => s.pi !== S.cur))) throw new Error('nicht beim nächsten weiter');
    let guard = 0;
    while (G('ui').anim && guard++ < 6) G('tapHex')(0, 0);
    if (S.cur !== pi || G('ui').anim) throw new Error('nicht wieder dran');
    console.log('       ' + werIst(bi) + ' einmal gezogen · weiter mit dem nächsten · wieder dran');
  });
});
step('v95: Animationen „Keine" über die Einstellungen – das Blatt mit „Weiter" wie bisher; „Schnell" und „Langsam" spielen nach', () => {
  const jetzt = G('prefs').anim;
  try {
    const stelle = stufe => {
      G('setAnim')(stufe);
      G('show')('screen-game');
    };
    SET('ANIM_MS', 900);
    const S = griechenSpiel('basis'), pi = S.cur;
    stelle('aus');
    zugEnde();
    if (!G('ui').botLock && S.cur === pi) zugEnde();
    if (!G('ui').botLock || !$('bot-next') || G('ui').anim) throw new Error('kein Blatt mit „Weiter"');
    let guard = 0;
    while (G('ui').botLock && guard++ < 10) $('bot-next').onclick();
    if (S.cur !== pi) throw new Error('nach „Weiter" nicht wieder dran');
    const weiter = guard;
    // Schnell und Langsam: der erste Bot spielt nach (Szene 1), ein Tipp je Bot führt zurück
    const nachgespielt = [];
    for (const stufe of ['schnell', 'langsam']) {
      stelle(stufe);
      const r = S.round;
      zugEnde();
      if (!G('ui').anim && S.cur === pi && S.round === r) zugEnde();
      if (G('ui').botLock || !G('ui').anim) throw new Error(stufe + ': kein Nachspiel');
      nachgespielt.push(stufe + ' ' + G('ui').anim.szenen[0].tempo);
      guard = 0;
      while ((G('ui').anim || G('ui').combat) && guard++ < 12) G('tapHex')(0, 0);
      // Hat ein Bot in diesen Zügen gewonnen, gibt es kein „wieder dran" mehr – das Nachspiel lief trotzdem
      if (S.over) { nachgespielt[nachgespielt.length - 1] += ' (Partie entschieden)'; break; }
      if (S.cur !== pi || S.round !== r + 1) throw new Error(stufe + ': nicht wieder dran' + ` (cur ${S.cur}/${pi}, Runde ${S.round}/${r + 1}, anim ${!!G('ui').anim}, combat ${!!G('ui').combat}, guard ${guard})`);
    }
    console.log(`       Keine: ${weiter}× „Weiter" · ${nachgespielt.join(' · ')} (Faktor der ersten Szene)`);
  } finally { SET('ANIM_MS', 0); G('prefs').anim = jetzt; G('store')('hochciv.prefs', G('prefs')); }
});
/* ======================================================= v96
   Anweisungen des Autors: Eisenbahn +4, gekaufte Felder zählen zur Hauptstadt, Kacheln ohne die
   Hinweise, was die Bürokratie mitverdoppelt (im Regelbogen bleiben sie), laufender Stand in der
   Kopfzeile, solange KI und Bots nachgespielt werden. */
step('v96: Kacheln nennen die Bürokratie nicht – der Regelbogen nennt alles; Straßenknöpfe mit +1/+4; deutsch und englisch', () => {
  frischesSpiel();
  const S = G('S'), pi = S.cur, p = G('P')(S), TB = G('TECH_BY_KEY');
  const pruefen = sprache => {
    bogenMitWissenschaft();
    const kacheln = [...$('ov-body').querySelectorAll('.techgrid .tech')].map(b => [b.querySelector('b').textContent, b.querySelector('.eff').textContent]);
    G('closeModal')();
    const kachel = k => (kacheln.find(([n]) => n === TB[k].n) || [])[1];
    if (kachel('buerokratie') !== TB.buerokratie.e || kachel('kolonialismus') !== TB.kolonialismus.e)
      throw new Error(sprache + ' Kacheln: ' + kachel('buerokratie') + ' | ' + kachel('kolonialismus'));
    if (kacheln.some(([, e]) => /Bürokratie|Bureaucracy/.test(e))) throw new Error(sprache + ': eine Kachel nennt die Bürokratie');
    const regel = regelnImMenue(() => [...$('ov-body').querySelectorAll('.rule-tech')].map(d => [d.querySelector('b').textContent, d.querySelector('i').textContent]));
    const zeile = k => (regel.find(([n]) => n === TB[k].n) || [])[1];
    if (zeile('buerokratie') !== TB.buerokratie.voll || zeile('kolonialismus') !== TB.kolonialismus.voll || zeile('mathematik') !== TB.mathematik.e)
      throw new Error(sprache + ' Regelbogen: ' + zeile('buerokratie') + ' | ' + zeile('kolonialismus'));
    return [kachel('buerokratie'), zeile('buerokratie')];
  };
  const de = pruefen('deutsch');
  if (de[0] !== 'Hauptstadt produziert doppelt' || !/Handelsrouten, Ökologie, Gentechnik und beanspruchte Felder/.test(de[1])) throw new Error('deutsch: ' + de.join(' | '));
  // Straßenknöpfe: die Zuschläge der Regel
  p.techs.rad = true; p.techs.eisenbahn = true; p.res.coins = 20;
  const cap = G('capitalOf')(S, pi);
  const feld = G('neighbors')(cap.r, cap.c).find(([r, c]) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && G('roadLevel')(S, r, c) === 0);
  G('tapHex')(feld[0], feld[1]);
  const knoepfe = () => [...$('sheet-body').querySelectorAll('.opt')].filter(b => /bauen/.test(b.dataset.label || '')).map(b => b.querySelector('small').textContent);
  const k = knoepfe();
  if (k.join(' / ') !== 'Bewegung ½ Punkt · Handelsroute +1 / Bewegung 1/10 Punkt · Handelsroute +4') throw new Error('Straßenknöpfe: ' + k.join(' / '));
  G('closeSheet')();
  G('clearMissing')();
  G('switchLang')('en');
  let en, ken;
  try {
    en = pruefen('englisch');
    G('tapHex')(feld[0], feld[1]); ken = knoepfe(); G('closeSheet')();
    if (G('missingStrings')().length) throw new Error('ohne Übersetzung: ' + G('missingStrings')().slice(0, 3).join(' | '));
  } finally { G('switchLang')('de'); }
  if (en[0] !== 'The capital produces double' || !/trade routes, ecology, genetic engineering and claimed tiles/.test(en[1])) throw new Error('englisch: ' + en.join(' | '));
  if (ken.join(' / ') !== 'movement ½ point · trade route +1 / movement 1/10 point · trade route +4') throw new Error('englisch, Straßenknöpfe: ' + ken.join(' / '));
  // zurück auf Deutsch: wieder die deutschen Texte (der Sprachwechsel trägt auch `voll`)
  if (TB.buerokratie.voll !== de[1]) throw new Error('nach dem Zurückschalten: ' + TB.buerokratie.voll);
  console.log(`       Kachel „${de[0]}" · Regelbogen „${de[1]}" · englisch „${en[0]}" · Knöpfe ${k.join(' / ')}`);
});
step('v96: laufender Vorrat in der Kopfzeile – je Szene der Stand danach und ein −x/+x am Kästchen; danach der echte Stand', () => {
  mitAnimation(100000, () => {
    // ein Mensch (beginnt) gegen drei KI auf der Originalkarte, ohne Ereignisse
    $('m-new').onclick();
    $('setup-mode').querySelector('[data-mode=vier]').onclick();
    $('setup-map').value = '0'; $('setup-map').onchange();
    $('setup-list').children[0].querySelector('[data-kind="human"]').onclick();
    [1, 2, 3].forEach(i => $('setup-list').children[i].querySelector('[data-kind="ki"]').onclick());
    $('setup-start').value = '0'; $('setup-start').onchange();
    const mitEreignis = $('setup-events').checked;
    $('setup-events').checked = false; $('setup-events').onchange();
    $('setup-go').onclick();
    $('setup-events').checked = mitEreignis; $('setup-events').onchange();
    const S = G('S'), pi = S.cur;
    if (S.players[pi].kind !== 'human') throw new Error('der Mensch beginnt nicht');
    zugEnde();
    if (!G('ui').anim && S.cur === pi) zugEnde();
    const a = G('ui').anim;
    if (!a || S.players[S.cur].kind !== 'ki') throw new Error('kein Nachspiel eines KI-Zugs');
    const marken = () => [...$('screen-game').querySelectorAll('.hud-res .res-delta')]
      .map(m => m.dataset.k + ':' + m.textContent + ':' + (m.classList.contains('minus') ? 'rot' : 'gruen') + ':' + m.parentElement.querySelector('b').id);
    const id = { sci: 'hud-sci', food: 'hud-food', coins: 'hud-coins', power: 'hud-power' };
    const zahlen = () => ['hud-sci', 'hud-food', 'hud-coins', 'hud-power'].map(x => $(x).textContent).join('/');
    const bericht = [];
    let mitMarke = 0;
    for (let i = 0; i < a.szenen.length; i++) {
      const s = a.szenen[i], k = G('animKopf')(S, s);
      const soll = [k.nach.sci, k.nach.food + (k.nach.deficit ? ` (−${k.nach.deficit})` : ''), k.nach.coins, k.nach.power].join('/');
      if (zahlen() !== soll) throw new Error(`Szene ${i + 1} (${s.art}): Kopfzeile ${zahlen()} statt ${soll}`);
      const sollM = ['sci', 'food', 'coins', 'power'].filter(x => k.delta[x])
        .map(x => `${x}:${k.delta[x] < 0 ? '−' : '+'}${Math.abs(k.delta[x])}:${k.delta[x] < 0 ? 'rot' : 'gruen'}:${id[x]}`);
      if (marken().join() !== sollM.join()) throw new Error(`Szene ${i + 1} (${s.art}): Marken ${marken().join()} statt ${sollM.join()}`);
      // die Bevölkerung in der Zeile darunter läuft mit
      if ($('hud-popn').textContent !== `${k.pop}/${k.welt}`) throw new Error('Bevölkerung: ' + $('hud-popn').textContent);
      if (sollM.length) mitMarke++;
      bericht.push(s.art + (sollM.length ? ' ' + sollM.map(x => x.split(':').slice(0, 2).join('')).join(' ') : ''));
      // ein Neuzeichnen zwischendurch zeigt weiter den Stand der Szene
      G('redraw')();
      if (zahlen() !== soll) throw new Error('nach redraw: ' + zahlen());
      G('animNext')();
    }
    if (!mitMarke) throw new Error('keine Szene mit Ausgaben');
    // der nächste KI-Zug läuft schon – ein Tipp je Zug, dann ist der Mensch wieder dran
    let guard = 0;
    while ((G('ui').anim || G('ui').combat) && guard++ < 12) G('tapHex')(0, 0);
    if (S.cur !== pi) throw new Error('nicht wieder dran');
    const p = S.players[pi];
    if (marken().length || zahlen() !== [p.res.sci, p.res.food + (p.foodDeficit ? ` (−${p.foodDeficit})` : ''), p.res.coins, G('powerOf')(S, pi)].join('/'))
      throw new Error('danach: ' + marken().join() + ' · ' + zahlen());
    // Überspringen mitten im Zug: danach steht, was jetzt dran ist – die erste Szene der nächsten KI
    // samt ihren Marken, oder (ganz am Ende) wieder der eigene Stand ohne Marken
    const jetzt = () => {
      const c = G('ui').anim;
      if (c) {
        const k = G('animKopf')(S, c.szenen[c.i]);
        return [[k.nach.sci, k.nach.food + (k.nach.deficit ? ` (−${k.nach.deficit})` : ''), k.nach.coins, k.nach.power].join('/'),
          Object.keys(k.delta).length];
      }
      const x = G('P')(S);
      return [[x.res.sci, x.res.food + (x.foodDeficit ? ` (−${x.foodDeficit})` : ''), x.res.coins, G('powerOf')(S, S.cur)].join('/'), 0];
    };
    zugEnde();
    if (!G('ui').anim && S.cur === pi) zugEnde();
    if (!G('ui').anim) throw new Error('kein zweites Nachspiel');
    guard = 0;
    let uebersprungen = 0;
    while (G('ui').anim && guard++ < 12) {
      G('animNext')();                                        // eine Szene weiter, dann überspringen
      if (!G('ui').anim) break;
      G('endAnim')();
      uebersprungen++;
      const [soll, n] = jetzt();
      if (zahlen() !== soll || marken().length !== n) throw new Error(`nach dem Überspringen: ${zahlen()} statt ${soll}, ${marken().length} Marken statt ${n}`);
    }
    while (G('ui').combat && guard++ < 24) G('tapHex')(0, 0);
    if (!uebersprungen || S.cur !== pi || marken().length || zahlen() !== jetzt()[0]) throw new Error('am Ende: ' + zahlen() + ' / ' + marken().join());
    // Reduzierte Bewegung: die Marke steht still; die Dauer folgt dem Takt der Szene
    const mm = window.matchMedia;
    const mitAusgabe = a.szenen.find(s => Object.keys(G('animKopf')(S, s).delta).length && !s.lauf.liste.length);     // sonst dauert sie länger (v125)
    G('playAnim')([mitAusgabe], () => { });
    const dauer = $('screen-game').querySelector('.res-delta').style.animationDuration;
    G('endAnim')();
    window.matchMedia = qy => ({ matches: /reduce/.test(qy) });
    try {
      G('playAnim')([mitAusgabe], () => { });
      const still = [...$('screen-game').querySelectorAll('.res-delta')];
      if (!still.length || still.some(m => !m.classList.contains('still') || m.style.animationDuration)) throw new Error('reduzierte Bewegung: ' + still.map(m => m.className).join());
      G('endAnim')();
    } finally { window.matchMedia = mm; }
    if (dauer !== Math.round(G('ANIM_MS') * mitAusgabe.tempo) + 'ms') throw new Error('Dauer der Marke: ' + dauer);
    // Was eine Aktion bringt, steht grün mit „+" da: Münzen aus der Sklaverei, gekaufte Macht (gegen Münzen)
    const ki = S.players.findIndex(x => x.kind === 'ki'), kp = S.players[ki];
    const vorG = G('animSnap')(S);
    kp.res.coins += 7; kp.power += 2;
    const nachG = G('animSnap')(S);
    kp.res.coins -= 7; kp.power -= 2;
    const gewinn = G('animSzenen')({ vor: vorG, bilder: [{ m: 'x', snap: nachG }] }, ki);
    G('playAnim')(gewinn, () => { });
    const gm = marken();
    G('endAnim')();
    if (!gm.includes('coins:+7:gruen:hud-coins') || !gm.includes('power:+2:gruen:hud-power')) throw new Error('Gewinn: ' + gm.join());
    console.log(`       ${werIst(a.szenen[0].pi)}: ${bericht.join(' · ')} · danach wieder der eigene Stand`);
  });
});

/* ======================================================= v97 (Anweisung des Autors) */
// Russland als einziger Mensch auf der Originalkarte, mit dieser Fähigkeit, am Zug
const russenSpiel = abil => {
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  const ri = [...$('setup-list').children].findIndex(x => x.dataset.civ === 'russland');
  [0, 1, 2, 3].forEach(i => $('setup-list').children[i].querySelector(i === ri ? '[data-kind="human"]' : '[data-kind="bot"]').onclick());
  const sel = $('setup-list').children[ri].querySelector('[data-abil]');
  sel.value = abil; sel.onchange();
  $('setup-start').value = String(ri); $('setup-start').onchange();
  const mitEreignis = $('setup-events').checked;
  $('setup-events').checked = false; $('setup-events').onchange();
  $('setup-go').onclick();
  $('setup-events').checked = mitEreignis; $('setup-events').onchange();
  const S = G('S'), p = G('P')(S);
  if (p.civ !== 'russland' || p.ability !== abil || p.kind !== 'human')
    throw new Error(`am Zug: ${p.civ}/${p.ability}/${p.kind} statt Russland/${abil}`);
  S.map.rows = S.map.rows.map(z => z.replace(/[^X]/g, 'G'));     // Nahrungsgrenze weit weg
  G('redraw')();
  return S;
};
step('v97: Siedlertrecks wachsen zum Preis der kleineren Stadt, Fruchtbarkeit zweimal je Runde – am Stadtknopf', () => {
  const knopf = () => $('sheet-body').querySelector('.opt[data-label="Bevölkerungswachstum"]');
  const preis = () => knopf().querySelector('.cost').textContent;
  // Siedlertrecks: die Hauptstadt hat 2 Bevölkerung, wachsen kostet 1 und 1
  let S = russenSpiel('siedler'), p = G('P')(S);
  const cap = G('capitalOf')(S, S.cur);
  p.res = { sci: 0, food: 10, coins: 10 };
  G('tapHex')(cap.r, cap.c);
  const vorher = preis();
  if (cap.pop !== 2 || vorher !== '1🌾 1🪙') throw new Error(`Siedlertrecks: Bevölkerung ${cap.pop}, Knopf ${vorher}`);
  knopf().onclick();
  if (cap.pop !== 3 || p.res.food !== 9 || p.res.coins !== 9) throw new Error(`gewachsen auf ${cap.pop}, Vorrat ${p.res.food}/${p.res.coins}`);
  if (!knopf().disabled) throw new Error('ohne Keramik ein zweites Wachstum');
  G('closeSheet')();
  // Fruchtbarkeit: keine Nahrung, zweimal je Runde – ohne Keramik
  S = russenSpiel('wachstum'); p = G('P')(S);
  const c2 = G('capitalOf')(S, S.cur);
  p.res = { sci: 0, food: 0, coins: 10 };
  G('tapHex')(c2.r, c2.c);
  const erst = preis();
  knopf().onclick();
  const dann = preis();
  if (c2.pop !== 2 || knopf().disabled) throw new Error(`Fruchtbarkeit: nach dem ersten Wachstum ${c2.pop}, zweites ${knopf().disabled ? 'gesperrt' : 'frei'}`);
  knopf().onclick();
  if (c2.pop !== 3 || p.res.coins !== 7 || p.res.food !== 0) throw new Error(`zweimal gewachsen auf ${c2.pop}, Vorrat ${p.res.food}/${p.res.coins}`);
  if (!knopf().disabled || !/schon gewachsen/.test(knopf().textContent)) throw new Error('ein drittes Mal: ' + knopf().textContent);
  G('closeSheet')();
  // Regelbogen englisch: die geänderten Texte, nichts unübersetzt
  G('switchLang')('en');
  try {
    G('clearMissing')();
    const txt = regelnImMenue(() => $('ov-body').textContent.replace(/\s+/g, ' '));
    for (const t of ['Techs cost 1/1/2/2/5 less', 'Twice per game, at most once per round: research one researchable technology of any age for free, the Singularity included',
      'Population growth costs no food; one extra growth per city', 'grow at the price of a city one size smaller',
      'Each of your armies grants +1 power', 'Tech costs −2/−3/−4/−5/−10 (by age)'])
      if (!txt.includes(t)) throw new Error('fehlt auf Englisch: ' + t);
    const fehlt = G('missingStrings')();
    if (fehlt.length) throw new Error('ohne Übersetzung: ' + fehlt.slice(0, 3).join(' | '));
  } finally { G('switchLang')('de'); }
  console.log(`       Siedlertrecks 2 → 3: ${vorher} · Fruchtbarkeit 1 → 2 → 3: ${erst}, ${dann}, dann gesperrt · Regelbogen englisch`);
});

/* --- v99 (Anweisungen des Autors): experimenteller Plättchenmodus, Welt in Zugfolge und in der
   Legephase, kein Schritt „Spiel beginnen“ mehr, Flüsse und Inseln neu gezeichnet. */
step('v99/v107/v111: Aufbau – keine große Karte, „Zufällig“ als Startspieler, zu viert ist die Plättchenkarte die aus 14 Dreiecken', () => {
  G('show')('screen-menu');
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  G('__set')('startWanted', null); G('refreshStart')();
  const karten = [...$('setup-map').options].map(o => o.value);
  if (karten.includes('1') || [...$('setup-map').options].some(o => /Große|Large/.test(o.text)))
    throw new Error('die große Karte steht noch im Menü: ' + karten.join(','));
  if ($('setup-start').value !== 'zufall') throw new Error('Startspieler nicht „Zufällig“: ' + $('setup-start').value);
  // v111: der bis v110 „experimentelle“ Plättchenmodus ist die Plättchenkarte zu viert – kein eigener
  // Eintrag mehr (v107–v110 einer der Liste, bis v106 ein Häkchen)
  if (karten.join() !== '0,plaettchen') throw new Error('Kartenliste zu viert: ' + karten.join(','));
  if ($('setup-hex-row')) throw new Error('das Häkchen „Sechseck-Plättchen“ steht noch im Aufbau');
  // v122: Namen ohne Klammern – die Zahl der Dreiecke bzw. Felder braucht man zum Wählen nicht
  if ([...$('setup-map').options].map(o => o.text).join() !== 'Originalkarte,Plättchenkarte') throw new Error('Namen: ' + [...$('setup-map').options].map(o => o.text).join());
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  const namen = {};
  for (const mode of ['drei', 'duell']) {
    $('setup-mode').querySelector(`[data-mode=${mode}]`).onclick();
    namen[mode] = [...$('setup-map').options].map(o => o.text).join();
  }
  if (namen.drei !== 'Plättchenkarte' || namen.duell !== 'Plättchenkarte')
    throw new Error('Plättchenkarten zu dritt / zu zweit: ' + namen.drei + ' / ' + namen.duell);
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  if ($('setup-map').value !== 'plaettchen') throw new Error('die Wahl ging beim Moduswechsel verloren');
  if (!$('setup-list').querySelector('[data-civpick]')) throw new Error('keine freie Zivilisationswahl auf 14 Dreiecken');
  console.log('       Karten: ' + [...$('setup-map').options].map(o => o.text).join(' · ') + ' · Startspieler Zufällig');
});
step('v107: 14 Dreiecke legen – drei Lagen, Welt in Zugfolge, Bogen mit den Schwellen zu viert (v101), danach gleich das Spiel', () => {
  // Platz 1 Mensch, die übrigen KI; Startspieler bleibt „Zufällig“
  [...$('setup-list').children].forEach((x, i) => x.querySelector(i ? '[data-kind="ki"]' : '[data-kind="human"]').onclick());
  $('setup-go').onclick();
  const st = G('placeState');
  if (!st || st.plan.shapeKey !== 'tri14') throw new Error('kein Plan aus 14 Dreiecken');
  if (st.plan.tiles.length !== 14 || st.queue.length !== 1) throw new Error('nicht 14 Plättchen / ein Mensch');
  if (st.plan.seats.filter(x => x.cell != null).length !== 3) throw new Error('die KI hat nicht schon gelegt');
  // die Zeile nennt Reich, Fähigkeit und was zu tun ist (v122: nicht mehr die Lage)
  const zeile = () => $('pl-note').textContent, ich = G('seatCiv')(G('placeSeatNow')()), kann = G('seatAbil')(G('placeSeatNow')());
  const kopf = `${G('SYM')[ich.sym]} ${ich.n} · ${kann.n}`, legende = () => { const e = $('pl-note').querySelector('.pl-dom'); return e ? ' ' + e.textContent : ''; };
  if (zeile() !== kopf + ' · Hauptstadt auf ein markiertes Feld tippen' + legende()) throw new Error('Zeile: ' + zeile());
  const lagen = new Set();
  for (let i = 0; i < 3; i++) { lagen.add(G('tileMap')(st.plan, { show: [G('placeSeatNow')().slot], seat: G('placeSeatNow')(), o: st.o }).rows.join('')); G('placeRotate')(); }
  if (st.o !== 0) throw new Error('nach drei Drehungen nicht wieder Lage 1');
  if (lagen.size < 2) throw new Error('Drehen ändert das Plättchen nicht');
  // Welt in der Legephase: die Reiche in Zugfolge, der legende Platz hervorgehoben
  $('pl-world').onclick();
  const namen = [...$('ov-body').querySelectorAll('.civ-n')].map(e => e.textContent.trim());
  const { ordered, startIdx } = G('seatingOrder')(st.cfg);
  const soll = ordered.slice(startIdx).concat(ordered.slice(0, startIdx)).map((p, i) => `${i + 1}. ${G('civOf')(p).n}`);
  if (namen.join('|') !== soll.join('|')) throw new Error('Welt in der Legephase: ' + namen.join(', ') + ' statt ' + soll.join(', '));
  if ($('ov-body').querySelectorAll('.civ-row.self').length !== 1) throw new Error('der legende Platz ist nicht hervorgehoben');
  G('closeModal')();
  // v101: der Bogen der Legephase zeigt die Siegschwellen zu viert, obwohl seine Wegwerf-Partie
  // nur ein Reich hat
  $('pl-tech').onclick();
  const bogen4 = $('ov-body').textContent;
  G('closeModal')();
  if (!bogen4.includes('>1/2 der Bevölkerung zum Sieg') || !bogen4.includes('>2/5 der Bevölkerung zum Sieg') || /3\/5 der Bev/.test(bogen4))
    throw new Error('Legephase zu viert: Theologie/UN nicht 1/2 und 2/5');
  // Hauptstadt setzen, Fertig – und schon läuft die Partie
  const rcs = legeHelfer.rcs(), frei = legeHelfer.frei();
  G('plTap')(rcs[frei.indexOf(true)][0], rcs[frei.indexOf(true)][1]);
  const ertrag = $('pl-note').querySelector('.pl-yield').textContent;
  if (zeile() !== kopf + legende() + ertrag || !/^\+?-?\d+🔬 [+-]?\d+🌾 [+-]?\d+🪙$/.test(ertrag)) throw new Error('nach dem Setzen: ' + zeile());
  G('placeConfirm')();
  const S = G('S');
  if (G('placeState') !== null || !$('screen-game').classList.contains('show')) throw new Error('das Spiel beginnt nicht gleich');
  if (S.map.tiles !== 'tri14' || S.cities.length !== 4) throw new Error('keine Partie auf 14 Dreiecken mit vier Hauptstädten');
  if (S.recipe.mapPick !== 'plaettchen') throw new Error('„Nochmal spielen“ wüsste nichts von der Plättchenkarte');
  // ein Rezept von v107–v110 mit „plaettchen14“ legt wieder die 14 Dreiecke (recipeNow)
  if (G('recipeNow')({ mode: 'vier', mapPick: 'plaettchen14' }).mapPick !== 'plaettchen') throw new Error('altes Rezept nicht übersetzt');
  // dieselbe Reihenfolge im Spiel
  G('worldModal')();
  const imSpiel = [...$('ov-body').querySelectorAll('.civ-n')].map(e => e.textContent.trim().split(' · ')[0]);
  if (imSpiel.join('|') !== soll.join('|')) throw new Error('Welt im Spiel: ' + imSpiel.join(', '));
  G('closeModal')();
  console.log('       ' + S.map.name + ' · Zugfolge ' + imSpiel.join(', '));
});
/* --- v107 (Anweisung des Autors): sind auf der Plättchenkarte alle Reiche ausgelost, wählen sie vor
   dem Legen ihre Fähigkeit samt Zivilisation – rückwärts in der Zugfolge; die Forschung der
   Legephase zeigt, was alle anderen erforschen könnten. */
const aufbauZufall = (arten, start) => {
  G('show')('screen-menu');
  $('m-new').onclick();
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  [...$('setup-list').children].forEach(x => { const s = x.querySelector('[data-civpick]'); s.value = 'zufall'; s.onchange(); });
  [...$('setup-list').children].forEach((x, i) => x.querySelector(`[data-kind="${arten[i]}"]`).onclick());
  $('setup-start').value = String(start); $('setup-start').onchange();
  $('setup-go').onclick();
};
step('v107: alle Reiche ausgelost – Fähigkeiten wählen, rückwärts in der Zugfolge, dann legen', () => {
  // Platz 2 beginnt: Zugfolge 2, 3, 4, 1 – gewählt wird 1 (Mensch), 4 (KI), 3 (Mensch), 2 (KI, bekommt die letzte)
  aufbauZufall(['human', 'ki', 'human', 'ki'], 1);
  if (!$('screen-draft').classList.contains('show')) throw new Error('keine Fähigkeitswahl vor dem Legen');
  if (!/Fähigkeiten wählen|Choose abilities/.test($('dr-title').textContent)) throw new Error('Titel: ' + $('dr-title').textContent);
  if (!$('dr-note').hidden || !$('dr-go').hidden) throw new Error('Hinweis oder „Spiel beginnen“ in der Fähigkeitswahl');
  const karten = () => [...$('dr-pool').querySelectorAll('[data-ab]')];
  if (karten().length !== 4 || new Set(karten().map(b => b.dataset.ab)).size !== 4) throw new Error('kein Vorrat aus vier verschiedenen');
  const plaetze = [...$('dr-players').querySelectorAll('.dr-pl')];
  const nummern = plaetze.map(x => x.querySelector('h4').textContent.trim().split('.')[0]);
  if (nummern.join() !== '4,1,2,3') throw new Error('Plätze nicht in der Reihenfolge des Aufbaus mit ihrem Platz in der Zugfolge: ' + nummern.join());
  if (!plaetze[0].classList.contains('now')) throw new Error('Platz 1 (Zugfolge 4) wählt nicht zuerst');
  if (plaetze.some(x => !x.querySelectorAll('p').length)) throw new Error('ein Platz ohne Starttechnologien');
  if ([...$('screen-draft').querySelectorAll('.sub, .hint')].some(x => !x.hidden && x.textContent.trim())) throw new Error('Hilfstexte in der Fähigkeitswahl');
  const erste = karten()[0].dataset.ab;
  karten()[0].click();
  // die KI auf Platz 4 hat sofort gewählt, jetzt Platz 3
  const D = G('placeState').D;
  if (D.picks[0][0] !== erste || D.picks[3].length !== 1) throw new Error('Wahl oder KI-Wahl fehlt: ' + JSON.stringify(D.picks));
  if (karten().length !== 2) throw new Error('Platz 3 hat nicht zwei zur Wahl, sondern ' + karten().length);
  if (!$('dr-players').querySelectorAll('.dr-pl')[2].classList.contains('now')) throw new Error('Platz 3 ist nicht dran');
  const wikinger = G('abilById')(erste).civ === 'wikinger';
  karten()[1].click();
  // der Startspieler (KI) bekommt die letzte, dann wird gelegt
  const st = G('placeState');
  if (!$('screen-place').classList.contains('show') || st.D) throw new Error('nach der Wahl geht es nicht ans Legen');
  const pl = st.cfg.players;
  if (pl.some(p => p.pick || !G('CIV_BY_KEY')[p.civ] || !G('CIV_BY_KEY')[p.civ].abilities.some(a => a.k === p.ability)))
    throw new Error('Plätze ohne gültige Zivilisation und Fähigkeit: ' + pl.map(p => p.civ + ':' + p.ability).join(', '));
  if (G('abilById')(pl[0].civ + ':' + pl[0].ability).id !== erste) throw new Error('Platz 1 hat nicht, was er gewählt hat');
  if (st.plan.seats.some(s => s.civ !== pl[s.idx].civ)) throw new Error('der Plan kennt die gewählten Zivilisationen nicht');
  const doppelt = pl.filter(p => p.roman).length, gleiche = pl.length - new Set(pl.map(p => p.civ)).size;
  if (gleiche && doppelt < gleiche + 1) throw new Error('Doppelgänger ohne Ziffern');
  G('closeModal')();
  // Forschung vor dem Legen: die anderen drei als Marken, keine Hilfszeile (v107)
  $('pl-tech').onclick();
  const marken = [...$('ov-body').querySelectorAll('.owner-mark.can')];
  const farben = new Set(marken.map(m => m.style.borderColor));
  if (!marken.length || farben.size > 3) throw new Error(`Marken anderer Reiche: ${marken.length}, ${farben.size} Farben`);
  if ($('ov-body').querySelector('.owner-mark.self')) throw new Error('eigene Marke im eigenen Bogen');
  if (/Vor dem Legen ausgewürfelt|Rolled before placing/.test($('ov-body').textContent)) throw new Error('Hilfszeile noch da');
  const nav = $('ov-body').querySelector('.tech.avail b') && [...$('ov-body').querySelectorAll('.tech.avail b')].some(b => /Navigation/.test(b.textContent));
  G('closeModal')();
  if (wikinger && !nav) throw new Error('die gewählten Wikinger haben keine Navigation');
  console.log(`       gewählt: ${pl.map(p => G('civOf')(p).n + ' · ' + G('abilInfo')(p).n).join(' | ')} · ${marken.length} Marken`);
});
step('v107: keine Fähigkeitswahl mit festen Reichen oder nur einem, der wählt', () => {
  aufbauZufall(['human', 'bot', 'bot', 'bot'], 0);
  if (!$('screen-place').classList.contains('show')) throw new Error('ein Mensch gegen Bots: nicht gleich ans Legen');
  if (G('placeState').cfg.players.some(p => p.pick || p.civ === 'zufall')) throw new Error('Zufall nicht aufgelöst');
  G('closeModal')();
  // ein Reich fest, die anderen ausgelost – Startspieler Platz 2, der Mensch käme also zum Wählen
  G('show')('screen-menu');
  $('m-new').onclick();
  $('setup-map').value = 'plaettchen'; $('setup-map').onchange();
  ['zufall', 'zufall', 'zufall', 'wikinger'].forEach((k, i) => {
    const el = $('setup-list').children[i].querySelector('[data-civpick]'); el.value = k; el.onchange();
  });
  [...$('setup-list').children].forEach((x, i) => x.querySelector(i ? '[data-kind="ki"]' : '[data-kind="human"]').onclick());
  $('setup-start').value = '1'; $('setup-start').onchange();
  $('setup-go').onclick();
  if (!$('screen-place').classList.contains('show')) throw new Error('nicht alle ausgelost: nicht gleich ans Legen');
  const ps = G('placeState').cfg.players;
  if (ps.some(p => p.pick || p.civ === 'zufall') || ps[3].civ !== 'wikinger') throw new Error('Zufall nicht wie bisher aufgelöst: ' + ps.map(p => p.civ).join(','));
  G('closeModal')();
});
step('v107: „Nochmal spielen“ nach einer Fähigkeitswahl wählt wieder', () => {
  aufbauZufall(['human', 'ki', 'ki', 'ki'], 0);
  // der Startspieler wählt zuletzt – der einzige Mensch hat keine Wahl, also gleich ans Legen
  if (!$('screen-place').classList.contains('show')) throw new Error('ohne Wahl für den Menschen nicht gleich ans Legen');
  const rec = G('placeState').cfg.recipe;
  if (!rec.players.every(p => p.civ === 'zufall')) throw new Error('das Rezept vergisst den Zufall');
  G('closeModal')();
  const kopie = JSON.parse(JSON.stringify(rec));
  kopie.start = '1';
  G('startFromRecipe')(kopie);
  if (!$('screen-draft').classList.contains('show')) throw new Error('„Nochmal spielen“ wählt nicht wieder');
  // Marathon danach: derselbe Bildschirm hat wieder Titel und Hinweis des Drafts
  G('show')('screen-menu');
  marathonAufbau(['human', 'ki', 'ki', 'ki']);
  $('setup-go').onclick();
  if (!/Marathon/.test($('dr-title').textContent) || $('dr-note').hidden) throw new Error('Marathon nach der Fähigkeitswahl: ' + $('dr-title').textContent);
  G('show')('screen-menu');
});
step('v99: Flüsse als Wasserlauf, Inseln mit Wasser rundum', () => {
  // die Originalkarte hat Flüsse und Inseln – gezeichnet in ein eigenes SVG, wie im Editor
  const svg = window.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const karte = G('MAP_ORIGINAL');
  G('drawMap')(svg, karte, {});
  const rows = karte.rows;
  let fluesse = 0, inseln = 0;
  rows.forEach(r => { for (const t of r) { if (t === 'F') fluesse++; if (t === 'I') inseln++; } });
  const laeufe = svg.querySelectorAll('path[stroke="#3576b0"]').length;
  if (laeufe !== fluesse) throw new Error(`${laeufe} Wasserläufe für ${fluesse} Flussfelder`);
  const polys = [...svg.querySelectorAll('polygon[data-r]')];
  const farbe = (t) => polys.filter(p => rows[+p.dataset.r][+p.dataset.c] === t).map(p => p.getAttribute('fill'));
  if (!farbe('I').every(f => f === G('TERRAIN').M.color)) throw new Error('Inselfelder nicht in Meerfarbe');
  if (farbe('F').some(f => f === G('TERRAIN').M.color)) throw new Error('Flussfelder in Meerfarbe');
  const strand = svg.querySelectorAll(`path[fill="${G('TERRAIN').I.color}"]`).length;
  if (strand !== inseln) throw new Error(`${strand} Eilande für ${inseln} Inseln`);
  console.log(`       ${fluesse} Flussfelder mit Wasserlauf, ${inseln} Inseln mit Strand im Wasser`);
});

/* v109 (Anweisungen des Autors): Auswahl klar anders als England, Stadtscheiben mit einem Hauch der
   Reichsfarbe, einmal je Zug nachfragen, wenn noch etwas ginge, und das Einkommen je Reich in der Welt */
const zweiMenschen = () => {
  SET('S', G('newGame')({ seed: 5, players: [{ civ: 'england', kind: 'human' }, { civ: 'russland', kind: 'human' }] }));
  G('startGameScreen')(); G('closeModal')(); G('closeSheet')();
  return G('S');
};
step('v109: Auswahl weiß mit dunklem Rand – in keiner Reichsfarbe; Stadtscheiben in der Farbe ihres Reichs getönt', () => {
  const S = zweiMenschen(), cap = G('capitalOf')(S, S.cur);
  G('ui').sel = [cap.r, cap.c]; G('redraw')();
  const lagen = [...$('map').querySelectorAll('polygon')].slice(-2).map(p => [p.getAttribute('stroke'), +p.getAttribute('stroke-width')]);
  if (JSON.stringify(lagen) !== JSON.stringify([['#2a2721', 6.5], ['#ffffff', 3.5]])) throw new Error('Auswahl: ' + JSON.stringify(lagen));
  const farben = G('CIVS').map(c => c.color.toLowerCase());
  if (lagen.some(([s]) => farben.includes(s.toLowerCase()))) throw new Error('Auswahl in einer Reichsfarbe');
  const fill = G('cityFill');
  if (fill('#8f2f3f') !== '#e4cec3' || fill('#3f6f3f') !== '#d6dac3') throw new Error('Tönung: ' + fill('#8f2f3f') + ' / ' + fill('#3f6f3f'));
  const ist = [...$('map').querySelectorAll('circle[r="15"]')].map(c => c.getAttribute('fill')).sort();
  const soll = S.cities.map(ct => fill(G('civOf')(S.players[ct.owner]).color)).sort();
  if (ist.join() !== soll.join() || new Set(ist).size < 2) throw new Error('Scheiben: ' + ist.join() + ' statt ' + soll.join());
  G('ui').sel = null;
});
step('v109: Welt – je Reich das Einkommen des nächsten Zugs als ∑, gleich der Summe im Technologiebogen', () => {
  const S = G('S');
  G('worldModal')();
  const zahlen = el => [...el.querySelectorAll('.yv')].map(v => +(v.textContent.replace(/[^0-9-]/g, '') || 0));
  const reihen = [...$('ov-body').querySelectorAll('.civ-row')];
  const folge = S.players.map((x, i) => i).filter(i => S.players[i].kind !== 'barbar')
    .sort((a, b) => G('turnPosition')(S, a) - G('turnPosition')(S, b));
  const ist = reihen.map(r => zahlen(r.querySelector('.civ-y')));
  const soll = folge.map(i => G('incomeBreakdown')(S, i).total);
  if (JSON.stringify(ist) !== JSON.stringify(soll)) throw new Error('Welt: ' + JSON.stringify(ist) + ' statt ' + JSON.stringify(soll));
  if (reihen.some(r => /∑/.test(r.querySelector('.civ-n').textContent))) throw new Error('der Name trägt die Summe mit');
  const eigen = ist[folge.indexOf(S.cur)];
  G('closeModal')(); G('techModal')();
  const bogen = zahlen($('ov-body').querySelector('.yrow.sum'));
  G('closeModal')();
  if (JSON.stringify(bogen) !== JSON.stringify(eigen)) throw new Error(`Bogen ${bogen} ≠ Welt ${eigen}`);
  console.log('       ' + ist.map(y => '∑ ' + y.join('/')).join(' · '));
});
step('v109: Zug beenden mit Resten – einmal je Zug ein Fenster; „Zurück" spielt weiter, danach endet der Zug ohne Frage', () => {
  const S = zweiMenschen(), offen = () => $('overlay').classList.contains('show');
  const erster = S.cur;
  S.players[erster].res = { sci: 0, food: 0, coins: 9 };
  $('a-end').onclick();
  if (S.cur !== erster || !offen() || $('ov-title').textContent !== 'Zug beenden?') throw new Error('kein Fenster: ' + $('ov-title').textContent);
  const text = $('ov-body').textContent;
  if (!/^Noch möglich: [^.]*Macht[^.]*Armee bauen[^.]*\.ZurückZug beenden$/.test(text) || $('ov-body').querySelectorAll('p').length !== 1) throw new Error('Text: ' + text);   // v122
  $('end-back').onclick();
  if (offen() || S.cur !== erster) throw new Error('„Zurück" beendet oder bleibt offen');
  $('a-end').onclick();                                      // einmal je Zug – jetzt ohne Frage
  if (S.cur === erster || offen()) throw new Error('der zweite Tipp beendet nicht');
  // Der Nächste wird wieder gefragt; „Zug beenden" im Fenster beendet und schließt es
  const zweiter = S.cur;
  S.players[zweiter].res = { sci: 0, food: 0, coins: 9 };
  $('a-end').onclick();
  if (S.cur !== zweiter || !$('end-ok') || !offen()) throw new Error('der Nächste wurde nicht gefragt');
  $('end-ok').onclick();
  if (S.cur === zweiter || offen()) throw new Error('„Zug beenden" im Fenster beendet nicht');
  // Nichts übrig, nichts offen: keine Frage
  const dritter = S.cur;
  S.players[dritter].res = { sci: 0, food: 0, coins: 0 };
  if (G('unspent')(S, dritter).frei.length) throw new Error('Voraussetzung: nichts kostenlos offen');
  $('a-end').onclick();
  if (S.cur === dritter || offen()) throw new Error('ohne Reste kam doch eine Frage');
  // Nur Kostenloses (ohne Vorrat): derselbe Satz, auf Englisch
  const vierter = S.cur;
  S.players[vierter].res = { sci: 0, food: 0, coins: 0 };
  const echt = G('unspent');
  SET('unspent', () => ({ kaufbar: [], frei: ['wachstum'] }));
  G('switchLang')('en');
  try {
    $('a-end').onclick();
    if ($('ov-title').textContent !== 'End turn?' || !/^Still possible: Grow for free\.$/.test($('ov-body').querySelector('p').textContent))
      throw new Error('Englisch: ' + $('ov-title').textContent + ' · ' + $('ov-body').querySelector('p').textContent);
    $('end-back').onclick();
  } finally { SET('unspent', echt); G('switchLang')('de'); }
});
step('v124: Zug beenden mit offenen Ansprüchen auf Felder (Kolonialismus) – die Frage nennt sie, bis alle verbraucht sind', () => {
  const S = zweiMenschen(), offen = () => $('overlay').classList.contains('show'), wer = S.cur, p = S.players[wer];
  p.techs = { kolonialismus: true }; p.res = { sci: 0, food: 0, coins: 0 };
  G('ui').confirmedEnd = false;
  $('a-end').onclick();
  if (S.cur !== wer || !offen()) throw new Error('keine Frage');
  const text = $('ov-body').querySelector('p').textContent;
  if (text !== 'Noch möglich: Feld beanspruchen.') throw new Error('Text: ' + text);
  G('switchLang')('en');
  try { G('endTurnAsk')([], G('unspent')(S, wer)); if ($('ov-body').querySelector('p').textContent !== 'Still possible: Claim tile.') throw new Error('Englisch: ' + $('ov-body').textContent); }
  finally { G('switchLang')('de'); }
  G('closeModal')(); G('ui').confirmedEnd = false;
  const felder = S.map.rows.flatMap((row, r) => [...row].map((_, c) => [r, c]));
  while (G('claimsLeft')(S, wer)) if (!felder.some(([r, c]) => !G('claimTile')(S, wer, r, c))) throw new Error('kein Feld beansprucht');
  $('a-end').onclick();
  if (S.cur === wer || offen()) throw new Error('alle verbraucht, und doch kam eine Frage');
});

/* --- v111 (Anweisungen des Autors): experimentelle Zivilisationen hinter einem Häkchen, Aztekenreich
   und Ägypten nur mit Weltwundern; China sammelt einmal sofort ein; Venedig gründet nicht. */
const expSpiel = civs => {
  const plan = G('tilePlan')(civs.map(c => c[0]), 31), rnd = G('mapRng')(32);
  plan.seats.forEach(st => G('botPlaceSeat')(plan, st, rnd));
  SET('S', G('newGame')({ seed: 5, map: G('tileMap')(plan), seatOrder: true, startPlayer: 0, wonders: true,
    players: civs.map(([civ, ability]) => ({ civ, kind: 'human', ability })) }));
  G('startGameScreen')(); G('closeModal')(); G('closeSheet')();
  return G('S');
};
step('v111: Häkchen „Experimentelle Zivilisationen“ – nur mit Zivilisationswahl, Aztekenreich und Ägypten nur mit Weltwundern', () => {
  G('show')('screen-menu');
  $('m-new').onclick();
  const row = $('setup-expciv-row'), box = $('setup-expciv'), wo = $('setup-wonders');
  const civs = () => [...$('setup-list').querySelector('[data-civpick]').options].map(o => o.value).filter(v => v !== 'zufall');
  $('setup-mode').querySelector('[data-mode=vier]').onclick();
  $('setup-map').value = '0'; $('setup-map').onchange();
  if (!row.hidden) throw new Error('auf der festen Karte steht das Häkchen');
  $('setup-mode').querySelector('[data-mode=marathon]').onclick();
  if (!row.hidden) throw new Error('im Marathon steht das Häkchen');
  $('setup-mode').querySelector('[data-mode=duell]').onclick();
  if (row.hidden) throw new Error('im Duell fehlt das Häkchen');
  if (box.checked) throw new Error('ab Werk an');
  wo.checked = false; wo.onchange();
  if (civs().join() !== G('CIV_KEYS').join()) throw new Error('ohne Häkchen: ' + civs().join());
  box.checked = true; box.onchange();
  const ohneWunder = civs();
  if (ohneWunder.length !== 10 || ohneWunder.includes('azteken') || ohneWunder.includes('aegypten'))
    throw new Error('mit Häkchen, ohne Weltwunder: ' + ohneWunder.join());
  wo.checked = true; wo.onchange();
  if (civs().length !== 12 || civs().includes('atlantis')) throw new Error('mit Häkchen und Weltwundern: ' + civs().join());
  if (!$('setup-list').querySelector('optgroup')) throw new Error('keine Gruppe „Experimentell“');
  // Aztekenreich gewählt, dann Weltwunder aus: der Platz fällt auf die Vorauswahl zurück
  let sel = $('setup-list').querySelector('[data-civpick]');
  sel.value = 'azteken'; sel.onchange();
  if ($('setup-list').children[0].dataset.civ !== 'azteken') throw new Error('Aztekenreich nicht gewählt');
  wo.checked = false; wo.onchange();
  if ($('setup-list').children[0].dataset.civ === 'azteken') throw new Error('Aztekenreich bleibt ohne Weltwunder stehen');
  // Rom: eine Zivilisation, zwei Fähigkeiten zur Wahl (dazu der Zufall)
  sel = $('setup-list').querySelector('[data-civpick]');
  sel.value = 'rom'; sel.onchange();
  const abils = [...$('setup-list').children[0].querySelector('[data-abil]').options].map(o => o.value);
  if (abils.join() !== 'basis,viaappia,zufall') throw new Error('Rom: ' + abils.join());
  if (!G('setupRecipe')('plaettchen', 'zufall').expCivs) throw new Error('das Rezept weiß nichts vom Häkchen');
  // ausgelost wird aus dem, was zur Wahl steht
  const gezogen = new Set();
  for (let i = 0; i < 60; i++)
    gezogen.add(G('resolveRandom')([{ civ: 'zufall', kind: 'human', ability: 'zufall' }], true, { exp: true, wo: false })[0].civ);
  if (gezogen.has('azteken') || gezogen.has('aegypten') || ![...gezogen].some(k => G('EXP_CIV_KEYS').includes(k)))
    throw new Error('Auslosung mit Häkchen ohne Weltwunder: ' + [...gezogen].join());
  G('switchLang')('en');
  try { if (!/Experimental civilisations/.test(row.textContent)) throw new Error('Englisch: ' + row.textContent.trim()); }
  finally { G('switchLang')('de'); }
  box.checked = false; box.onchange();
  if ($('setup-list').children[0].dataset.civ === 'rom') throw new Error('Rom bleibt ohne Häkchen stehen');
  // ein Rezept von v111 mit Atlantis (seit v112 entfernt): „Nochmal spielen" lost diesen Platz neu aus
  const alt = G('recipeNow')({ mode: 'duell', mapPick: 'plaettchen', players: [{ civ: 'atlantis', kind: 'ki', ability: 'basis' }, { civ: 'rom', kind: 'human', ability: 'viaappia' }] });
  if (alt.players.map(p => p.civ + ':' + p.ability).join() !== 'zufall:zufall,rom:viaappia') throw new Error('Rezept mit Atlantis: ' + JSON.stringify(alt.players));
  console.log('       zur Wahl: ' + ohneWunder.length + ' ohne, 12 mit Weltwundern · Rom: Legion/Via Appia');
});
step('v111: China – „Einkommen sofort einsammeln“ im Fähigkeitenblatt, einmal je Partie', () => {
  const S = expSpiel([['china', 'basis'], ['russland', 'basis']]);
  if (S.players[S.cur].civ !== 'china') throw new Error('China ist nicht am Zug');
  $('a-abil').onclick();
  const knopf = () => $('sheet').querySelector('[data-label="Einkommen sofort einsammeln"]');
  if (!knopf() || knopf().disabled) throw new Error('kein offener Knopf');
  const p = S.players[S.cur], vor = p.res.coins, inc = G('income')(S, S.cur);
  knopf().onclick();
  if (p.res.coins !== vor + inc.coins) throw new Error('Münzen ' + vor + ' → ' + p.res.coins + ' statt +' + inc.coins);
  if (!knopf() || !knopf().disabled) throw new Error('der Knopf ist danach nicht gesperrt');
  if (!/In Runde 1 eingesammelt/.test(knopf().textContent)) throw new Error('Text: ' + knopf().textContent);
  G('closeSheet')();
});
step('v111: Venedig – Gründen erklärt sich, „Feld beanspruchen“ ohne Kolonialismus', () => {
  const S = expSpiel([['venedig', 'basis'], ['russland', 'basis']]);
  $('a-found').onclick();
  if (G('ui').mode === 'found') throw new Error('Gründungsmodus für Venedig');
  if (!/Venedig gründet keine Städte/.test($('toast').textContent)) throw new Error('Meldung: ' + $('toast').textContent);
  const own = new Set();
  S.players.forEach((_, i) => G('controlledTiles')(S, i).forEach(k => own.add(k)));
  let ziel = null;
  S.map.rows.forEach((row, r) => [...row].forEach((t, c) => {
    if (!ziel && t !== 'X' && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c) && !own.has(r + ',' + c)) ziel = [r, c];
  }));
  G('openTile')(...ziel);
  const b = $('sheet').querySelector('[data-label="Feld beanspruchen"]');
  if (!b || b.disabled) throw new Error('kein offener Knopf „Feld beanspruchen“');
  if (b.querySelectorAll('.pips i.on').length !== G('VENICE_CLAIMS')) throw new Error('nicht drei Punkte');
  b.onclick();
  if (!G('isColony')(S, S.cur, ...ziel)) throw new Error('nicht beansprucht');
  G('closeSheet')();
  // die Regeln nennen die experimentellen in eigenem Abschnitt, Aztekenreich und Ägypten mit Hinweis
  G('rulesModal')();
  const regeln = $('ov-body').textContent;
  G('closeModal')();
  if (!/Experimentelle Zivilisationen — im Aufbau zuschaltbar/.test(regeln) || !/Lagunenrepublik|3× pro Runde ein herrenloses Feld/.test(regeln))
    throw new Error('Regeln ohne die experimentellen');
  if ((regeln.match(/\(nur mit Weltwundern\)/g) || []).length !== 2) throw new Error('Hinweis „nur mit Weltwundern“ nicht zweimal');
  if (!/Immer die Plättchenkarte aus acht Dreiecken/.test(regeln)) throw new Error('Duell: nicht acht Dreiecke');
});

/* ======================================================= v114
   Anweisungen des Autors: Die Hauptstadt fällt nach drei gewonnenen Belagerungen, auch mit Pausen
   (je Angreifer, verfallen nie) – das steht im Stadtblatt beider Seiten und im Kampfnachspiel. Die
   Wirkung Deutschlands nennt die Siegschwelle der Spielart, auch im Aufbau. */
step('v115: Hauptstadt – doppelte Verteidigung, Belagerung 1/2 wie überall; Regeln deutsch und englisch', () => {
  const S = griechenSpiel('basis'), pi = S.cur;
  const feind = S.cities.find(c => c.owner !== pi && c.cap), eigene = G('capitalOf')(S, pi);
  const text = (r, c) => { G('tapHex')(r, c); const t = $('sheet-body').textContent.replace(/\s+/g, ' '); G('closeSheet')(); return t; };
  S.sieges[pi + '|' + feind.id] = 1;
  S.sieges[feind.owner + '|' + eigene.id] = 1;
  const fremd = text(feind.r, feind.c), mein = text(eigene.r, eigene.c);
  if (!/Belagerung 1\/2/.test(fremd)) throw new Error('fremde Hauptstadt: ' + fremd.slice(0, 160));
  if (/Belagerung/.test(mein)) throw new Error('das eigene Blatt nennt wieder keine Belagerung (v114 zurückgenommen): ' + mein.slice(0, 160));
  const soll = 2 * G('defenseBase')(S, eigene);
  // seit v122 darunter nur die Verteidigung – wem sie gehört, wie groß und ob sie Hauptstadt ist, zeigt die Karte
  if (!mein.startsWith(`${G('cityName')(eigene)}🛡️ ${soll}`) || /Griechenland|Hauptstadt|Bevölkerung \d/.test(mein) || G('defenseValue')(S, eigene) !== soll) throw new Error('Verteidigung der Hauptstadt: ' + mein.slice(0, 160));
  const cap = G('combatCaption')({ art: 'stadt', sieg: true, zug: 1 });
  if (cap !== 'Belagerung 1/2') throw new Error('Nachspiel: ' + cap);
  delete S.sieges[pi + '|' + feind.id]; delete S.sieges[feind.owner + '|' + eigene.id];
  G('switchLang')('en');
  try {
    G('clearMissing')();
    G('rulesModal')();
    if (!/defence = population \+ adjacent armies, double in the capital/.test($('ov-body').textContent) || /three turns/.test($('ov-body').textContent))
      throw new Error('englische Regeln: ' + $('ov-body').textContent.slice(0, 200));
    G('closeModal')();
    const fehlt = G('missingStrings')();
    if (fehlt.length) throw new Error('ohne Übersetzung: ' + fehlt.join(' | '));
  } finally { G('switchLang')('de'); }
  G('rulesModal')();
  const regeln = $('ov-body').textContent;
  G('closeModal')();
  if (!/in der Hauptstadt doppelt/.test(regeln) || /drei Zügen/.test(regeln) || !/und 1\/10, wenn beide eine Eisenbahn haben/.test(regeln))
    throw new Error('Regeln: ' + regeln.slice(0, 200));
  console.log(`       fremde Hauptstadt „Belagerung 1/2“ · eigene ohne · Verteidigung ${soll} (doppelt) · Regeln de/en`);
});
step('v115: Stadtnamen auf der Karte, im Stadtblatt und im Protokoll; abschaltbar im Menü', () => {
  const S = griechenSpiel('basis'), pi = S.cur;
  const namen = () => [...$('map').querySelectorAll('text[data-name]')].map(t => t.textContent);
  const alle = S.cities.map(c => G('cityName')(c));
  if (JSON.stringify(namen().sort()) !== JSON.stringify(alle.slice().sort())) throw new Error('Karte: ' + namen().join(', ') + ' statt ' + alle.join(', '));
  if (!namen().includes('Athen')) throw new Error('Griechenlands Hauptstadt heißt nicht Athen: ' + namen().join(', '));
  // Menü: an/aus, sofort sichtbar, gemerkt
  $('g-menu').onclick();
  const knopf = an => $('mm-names').querySelector(`[data-names="${an ? 1 : 0}"]`);
  if (!knopf(true).classList.contains('on')) throw new Error('ab Werk nicht an');
  knopf(false).onclick();
  if (namen().length || G('load')('hochciv.prefs').names !== false) throw new Error('aus: noch Namen oder nicht gemerkt');
  knopf(true).onclick();
  G('closeModal')();
  if (namen().length !== alle.length) throw new Error('wieder an: ' + namen().length);
  // Stadtblatt: der Name ist der Titel
  const cap = G('capitalOf')(S, pi);
  G('tapHex')(cap.r, cap.c);
  const titel = $('sheet-body').querySelector('h3').textContent;
  G('closeSheet')();
  if (titel !== 'Athen') throw new Error('Titel des Stadtblatts: ' + titel);
  // Protokoll: Wachsen nennt die Stadt; englisch die englische Form
  S.players[pi].res = { sci: 0, food: 30, coins: 30 };
  G('growCity')(S, pi, cap, 'paid');
  if (!/Athen wächst auf/.test(S.log[S.log.length - 1].m)) throw new Error('Protokoll: ' + S.log[S.log.length - 1].m);
  G('switchLang')('en');
  try {
    G('redraw')();
    if (!namen().includes('Athens')) throw new Error('englisch: ' + namen().join(', '));
  } finally { G('switchLang')('de'); G('redraw')(); }
  console.log('       ' + alle.join(', ') + ' · Menü an/aus · Blatt „Athen“ · Protokoll „Athen wächst auf …“ · englisch „Athens“');
});
step('v115: belagerte Städte tragen eine Plakette in der Farbe des Angreifers – ohne Schrift', () => {
  const S = griechenSpiel('basis'), pi = S.cur;
  const feind = S.cities.find(c => c.owner !== pi && c.cap);
  const plakette = id => $('map').querySelector(`[data-siege="${id}"]`);
  if (plakette(feind.id)) throw new Error('ohne Belagerung schon eine Plakette');
  S.sieges[pi + '|' + feind.id] = 1;
  G('redraw')();
  const p = plakette(feind.id);
  if (!p) throw new Error('keine Plakette');
  const farbe = p.querySelector('circle').getAttribute('fill');
  if (farbe !== G('civOf')(S.players[pi]).color) throw new Error('Farbe ' + farbe);
  if (p.querySelector('text')) throw new Error('Plakette mit Schrift');
  delete S.sieges[pi + '|' + feind.id];
  G('redraw')();
  if (plakette(feind.id)) throw new Error('Plakette bleibt nach der Belagerung');
  console.log('       Plakette in ' + farbe + ', ohne Text; weg, sobald die Belagerung vorbei ist');
});
step('v115: Analysebrett – unter „Nochmal spielen“, Schritte vor und zurück, Varianten mit festen Würfeln', () => {
  // Duell gegen die KI: ein paar Züge, dann gewinnt Griechenland militärisch (zwei Treffer in Folge)
  // mit Rezept wie aus dem Aufbau – dann gibt es „Nochmal spielen“, und das Brett steht darunter
  const recipe = { mode: 'duell', mapPick: '0', start: '0', events: false, eventMode: 'easy', wonders: false, expCivs: false,
    players: [{ civ: 'griechenland', kind: 'human', ability: 'basis' }, { civ: 'russland', kind: 'ki', kiLevel: 'leicht' }] };
  SET('S', G('newGame')({ players: [{ civ: 'griechenland', kind: 'human', ability: 'basis' }, { civ: 'russland', kind: 'ki', kiLevel: 'leicht' }],
    duel: true, startPlayer: 0, seed: 515, map: G('MAPS')[0], recipe }));
  G('startGameScreen')();
  let S = G('S');
  const ich = S.cur;
  if (S.players[ich].kind !== 'human') throw new Error('kein Mensch am Zug');
  /* Die Hauptstadt der KI fällt: zwei Armeen daneben und viel Macht – gesetzt VOR der ersten Aktion,
     dann gehört es zum Anfangsstand der Aufzeichnung (danach ginge es nur noch über Aktionen, sonst
     käme beim Nachspielen etwas anderes heraus). Dann in jedem Zug forschen, was geht, und Zugende:
     zwei Treffer in Folge, bevor die KI am Ende der zweiten Runde wirtschaftlich gewinnt. */
  const feind = S.cities.find(c => c.owner !== ich && c.cap);
  const frei = G('neighbors')(feind.r, feind.c).filter(([r, c]) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && !G('armyAt')(S, r, c));
  S.armies.push({ id: 990, owner: ich, r: frei[0][0], c: frei[0][1], mp: 0, born: 0 }, { id: 991, owner: ich, r: frei[1][0], c: frei[1][1], mp: 0, born: 0 });
  S.players[ich].power = 99;
  for (let z = 0; z < 2 && !S.over; z++) {
    const t = G('researchable')(S, ich).find(x => G('techCost')(S, ich, x) <= S.players[ich].res.sci);
    if (t) G('doResearch')(S, ich, t.k);
    zugEnde();
    if (G('ui').botLock) $('bot-next').onclick();
    S = G('S');
  }
  if (!S.over || S.over.winner !== ich) throw new Error('kein Sieg: ' + JSON.stringify(S.over));
  if (!S.hist || S.hist.acts.length < 4) throw new Error('nichts aufgezeichnet: ' + (S.hist ? S.hist.acts.length : 'kein hist'));
  const knoepfe = [...$('ov-body').querySelectorAll('button')].map(b => b.id);
  const a = knoepfe.indexOf('go-analyse');
  if (a < 0 || knoepfe.indexOf('go-again') < 0 || knoepfe.indexOf('go-again') > a || knoepfe.indexOf('go-menu') < a)
    throw new Error('Knöpfe: ' + knoepfe.join(', '));
  $('go-analyse').onclick();
  const AN = G('AN');
  if (!AN || !window.document.body.classList.contains('an') || $('an-panel').hidden) throw new Error('Brett nicht offen');
  const zeilen = $('an-liste').querySelectorAll('[data-id]');
  if (zeilen.length < 6) throw new Error('Liste: ' + zeilen.length);
  if ($('an-liste').querySelector('.an-cur').textContent !== S.over.how) throw new Error('nicht am Ende: ' + $('an-liste').querySelector('.an-cur').textContent);
  if (!$('an-vor').disabled || $('an-zurueck').disabled) throw new Error('Knöpfe am Ende');
  // zum Anfang und Schritt für Schritt vor: ein Mensch spielt jeden Platz
  $('an-anfang').onclick();
  if (G('AN').cur !== 0 || G('S').round !== 1) throw new Error('nicht am Anfang');
  $('an-vor').onclick();
  if (G('AN').cur !== 1) throw new Error('Schritt vor');
  $('an-ende').onclick();
  if (G('AN').cur !== AN.endeHaupt || !G('S').over) throw new Error('Ende der Hauptlinie');
  // Variante: am Anfang des zweiten Zugs der KI anders – sie kauft Macht; der Platz der KI ist spielbar
  const kopf = [...$('an-liste').querySelectorAll('.an-kopf')].find(e => e.textContent.includes(G('civOf')(S.players[1 - ich]).n));
  kopf.click();
  const X = G('S');
  if (X.cur === ich || $('a-power').disabled) throw new Error('KI-Platz nicht spielbar');
  const vorher = G('AN').knoten.size;
  X.players[X.cur].res.coins = Math.max(X.players[X.cur].res.coins, 10);
  G('buyPower')(X, X.cur, 1); G('redraw')();
  if (G('AN').knoten.size !== vorher + 1 || $('an-loeschen').hidden) throw new Error('keine Variante');
  if (!$('an-liste').querySelector('.an-v .an-cur')) throw new Error('Variante nicht eingerückt markiert');
  // gespeichert: der beendete Spielstand mit der Variante
  const gesp = G('load')('hochciv.save');
  if (!gesp.over || !gesp.hist.var || gesp.hist.var.length !== 1) throw new Error('gespeichert: ' + JSON.stringify(gesp.hist.var));
  $('a-end').onclick();
  if (G('AN').knoten.size !== vorher + 2 || G('S').cur !== ich) throw new Error('Zugende in der Variante');
  // löschen: zurück an den Knoten davor
  $('an-loeschen').onclick();
  if (G('AN').knoten.size !== vorher || G('S').cur === ich) throw new Error('löschen');
  // feste Würfel: dieselbe Forschung in anderer Reihenfolge → dieselben Technologien verfügbar
  $('an-anfang').onclick();
  let Y = G('S');
  // zwei Technologien aus verschiedenen Feldern: jede würfelt das nächste Zeitalter ihres Felds aus
  const p = Y.cur, kann = G('researchable')(Y, p);
  const zwei = [...new Set(kann.map(t => t.f))].slice(0, 2).map(f => kann.find(t => t.f === f));
  if (zwei.length < 2) throw new Error('keine zwei Felder zum Forschen');
  const versuch = folge => {
    $('an-anfang').onclick();
    const Z = G('S'); Z.players[p].res.sci = 99;
    folge.forEach(t => G('doResearch')(Z, p, t.k));
    return JSON.stringify(Object.keys(Z.players[p].avail).sort());
  };
  const ab = versuch(zwei), ba = versuch(zwei.slice().reverse());
  if (ab !== ba) throw new Error('andere Reihenfolge, andere Verfügbarkeit: ' + ab + ' / ' + ba);
  // ✕: zurück zum Spielende
  $('an-schliessen').onclick();
  if (G('AN') || window.document.body.classList.contains('an') || !$('go-analyse')) throw new Error('nicht zurück am Spielende');
  // nach dem Neuladen: wieder aufrufbar, Varianten bleiben
  const n = G('load')('hochciv.save').hist.var.length;
  SET('S', G('migrateState')(G('load')('hochciv.save')));
  G('closeModal')();
  G('gameOver')();
  $('go-analyse').onclick();
  if ([...G('AN').knoten.values()].filter(k => !k.haupt).length !== n) throw new Error('Varianten nach dem Neuladen');
  $('an-schliessen').onclick();
  G('closeModal')();
  console.log(`       ${AN.endeHaupt} Schritte · Variante für den KI-Platz · gespeichert · gelöscht · Würfel fest · zurück zum Ende`);
});
step('v114: Deutschland nennt im Aufbau und im Spiel die Siegschwelle seiner Spielart', () => {
  G('show')('screen-menu');
  $('m-new').onclick();
  const box = $('setup-expciv');
  const schwelle = modus => {
    $('setup-mode').querySelector(`[data-mode=${modus}]`).onclick();
    // zu viert wählbar nur auf der Plättchenkarte (auf den festen Karten hat jedes Reich seinen Stern)
    if (modus === 'vier') { $('setup-map').value = 'plaettchen'; $('setup-map').onchange(); }
    box.checked = true; box.onchange();
    const sel = $('setup-list').querySelector('[data-civpick]');
    sel.value = 'deutschland'; sel.onchange();
    $('setup-list').children[0].querySelector('[data-abilpick]').onclick();
    const t = $('ov-body').textContent;
    G('closeModal')();
    return (t.match(/>(\d+\/\d+) der Bevölkerung zum Sieg/) || [])[1];
  };
  const w = ['duell', 'drei', 'vier'].map(schwelle);
  box.checked = false; box.onchange();
  if (w.join() !== '3/5,3/7,1/3') throw new Error('Aufbau: ' + w.join());
  console.log('       Duell 3/5 · drei Reiche 3/7 · vier Reiche 1/3');
});

/* ======================================================= v116: Forschung sichtbar
   Ein Popup in der Mitte, 1–2 s, nur der Name der Technologie und die Zahlen der Animation – für
   Menschen und im Nachspiel von KI und Bots, im Takt von „Animationen". Großer ANIM_MS: kein Zeitgeber
   kommt während eines Schritts; geschlossen wird von Hand. */
const forschDanach = (S, pi, k) => {
  const A = Object.assign({}, S, G('animSnap')(S)), B = Object.assign({}, S, G('animSnap')(S));
  B.players[pi].techs[k] = true;
  return [A, B];
};
// Steht hinter der Zahl ihr Ertragszeichen (fxWert, v123), gehört es dazu
const mitZeichen = e => { const z = e.nextElementSibling; return e.textContent + (z && z.dataset.y ? z.textContent : ''); };
const popTexte = () => [...$('fpop').querySelectorAll('.fpop-buehne text, .fpop-buehne .fb-d, .fpop-buehne .ff-plus span')].map(mitZeichen);
const gewinnVon = (S, pi, A, B) => { const a = G('incomeBreakdown')(A, pi).total, b = G('incomeBreakdown')(B, pi).total; return [0, 1, 2].map(i => b[i] - a[i]); };
step('v116: Forschen zeigt ein Popup – Ertragstechnologien als Balken oder Feld, ein Tipp schließt', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = S.players[pi];
  const kandidaten = Object.keys(G('YIELD_TECHS')).filter(k => !p.techs[k]);
  const mitGewinn = kandidaten.filter(k => { const [A, B] = forschDanach(S, pi, k); return gewinnVon(S, pi, A, B).some(d => d); });
  const ohneGewinn = kandidaten.filter(k => !mitGewinn.includes(k));
  if (mitGewinn.length < 2 || !ohneGewinn.length) throw new Error('Testkarte: ' + mitGewinn.join() + ' / ' + ohneGewinn.join());
  const box = $('fpop'), schliessen = () => { G('forschLauf').seit -= 1000; box.onclick(); };
  const forsche = (k, art) => {
    p.res.sci = 99; p.avail[k] = true;
    SET('FORSCH_ART', art);
    const [A, B] = forschDanach(S, pi, k), d = gewinnVon(S, pi, A, B);
    G('techModal')();
    $('ov-body').querySelector(`[data-tech="${k}"]`).onclick();
    if (box.hidden) throw new Error(k + ': kein Popup');
    const name = box.querySelector('.fpop-name').textContent;
    if (name !== G('TECH_BY_KEY')[k].n || box.dataset.forschung !== k) throw new Error(k + ': Name ' + name);
    return d;
  };
  let txt = '';
  mitAnimation(100000, () => {
    // Balken: drei Zeilen, was wächst, trägt seinen Zuwachs
    const k1 = mitGewinn[0], d1 = forsche(k1, 'balken');
    const zeilen = [...box.querySelectorAll('.fb-z')];
    if (box.dataset.art !== 'balken' || zeilen.length !== 3) throw new Error('Balken: ' + box.dataset.art + ' ' + zeilen.length);
    zeilen.forEach((z, i) => {
      const soll = d1[i] ? (d1[i] > 0 ? '+' : '−') + Math.abs(d1[i]) : '';
      if (z.querySelector('.fb-d').textContent !== soll || z.classList.contains('neu') !== !!d1[i]) throw new Error(`Balken ${i}: ${z.querySelector('.fb-d').textContent} statt ${soll}`);
    });
    // Ein Tipp gleich nach der Aktion zählt nicht (nachlaufend), später schließt er
    box.onclick();
    if (!G('forschLauf')) throw new Error('ein nachlaufender Tipp schloss das Popup');
    schliessen();
    if (G('forschLauf') || !box.classList.contains('zu')) throw new Error('Tipp schließt nicht');
    G('forschSchliessen')(true);
    G('closeModal')();
    // Feld: das Gelände bzw. die Stadtscheibe, darunter der Gewinn des Reichs
    const k2 = mitGewinn[1], d2 = forsche(k2, 'feld'), on = G('YIELD_TECHS')[k2].on;
    const feld = box.querySelector('.ff-feld polygon').getAttribute('fill');
    const sollFeld = on === 'pop' ? G('TERRAIN').G.color : G('TERRAIN')[on].color;
    if (box.dataset.art !== 'feld' || feld !== sollFeld) throw new Error(`Feld ${k2}: ${feld} statt ${sollFeld}`);
    const plus = [...box.querySelectorAll('.ff-plus span')].map(e => e.textContent).join(' ');
    const sollPlus = d2.map((d, i) => d ? (d > 0 ? '+' : '−') + Math.abs(d) + ZEICHEN[i] : '').filter(Boolean).join(' ');
    if (plus !== sollPlus) throw new Error(`Feld ${k2}: „${plus}“ statt „${sollPlus}“`);
    G('forschSchliessen')(true);
    G('closeModal')();
    // Bringt sie nichts: immer das Feld, auch ohne Vorgabe
    forsche(ohneGewinn[0], null);
    if (box.dataset.art !== 'feld' || box.querySelector('.ff-plus')) throw new Error('ohne Gewinn: ' + box.dataset.art);
    G('forschSchliessen')(true);
    G('closeModal')();
    txt = `${k1} Balken ${d1.join('/')} · ${k2} Feld „${sollPlus}“ · ${ohneGewinn[0]} ohne Gewinn: Feld`;
  });
  SET('FORSCH_ART', null);
  // „Keine": kein Popup
  p.res.sci = 99; p.avail[ohneGewinn[1] || mitGewinn[2]] = true;
  G('techModal')();
  $('ov-body').querySelector(`[data-tech="${ohneGewinn[1] || mitGewinn[2]}"]`).onclick();
  G('closeModal')();
  if (!box.hidden) throw new Error('Popup trotz „Keine"');
  console.log('       ' + txt + ' · ein Tipp schließt · „Keine": nichts');
});
step('v116: jede Technologie hat ihr Popup; die Zahlen kommen aus den Regeln', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = S.players[pi];
  const alle = G('TECHS').map(t => t.k).concat('singularitaet');
  const ohne = alle.filter(k => !G('forschHat')(k));
  if (ohne.length) throw new Error('ohne Popup: ' + ohne.join(', '));
  // eine gewöhnliche Stadt neben der Hauptstadt, Bevölkerung 3 – dort zeigt sich die Verteidigung
  const cap = G('capitalOf')(S, pi);
  const platz = G('within')(cap.r, cap.c, 4).find(([r, c]) => G('isLand')(S, r, c) && !G('cityAt')(S, r, c) && G('hexDistance')(cap.r, cap.c, r, c) >= 2);
  S.cities.push({ id: S.nextId++, owner: pi, r: platz[0], c: platz[1], pop: 3, cap: false, grown: 0, born: 0, nm: G('nextCityName')(S, pi) });
  cap.pop = 9;                               // Wissenschaft genug, dass die Gentechnik Nahrung bringt
  p.power = 4;                               // die Burg verteidigt mit der Macht des Reichs
  const ergebnis = {};
  mitAnimation(100000, () => {
    for (const k of alle) {
      const [A, B] = forschDanach(S, pi, k);
      G('forschZeigen')(pi, k, A, B);
      if ($('fpop').hidden || !$('fpop').querySelector('.fpop-buehne').children.length) throw new Error(k + ': leer');
      ergebnis[k] = { texte: popTexte(), A, B };
      G('forschSchliessen')(true);
    }
  });
  const hat = (k, ...soll) => { const t = ergebnis[k].texte; const fehlt = soll.filter(x => !t.includes(x)); if (fehlt.length) throw new Error(`${k}: ${fehlt.join(', ')} fehlt in ${t.join(' | ')}`); };
  // Verteidigung: die gewöhnliche Stadt, Zuwachs genau wie der Text – +5, die Macht, 3 je Bevölkerung
  const neu = S.cities[S.cities.length - 1];
  for (const k of ['stadtmauern', 'burgenbau', 'maschinengewehr']) {
    const { A, B } = ergebnis[k];
    const d = G('defenseValue')(B, B.cities.find(c => c.id === neu.id)) - G('defenseValue')(A, A.cities.find(c => c.id === neu.id));
    hat(k, '+' + d);
  }
  hat('stadtmauern', '+5'); hat('maschinengewehr', '+9');
  hat('burgenbau', '+' + G('powerOf')(S, pi));
  // Wissenschaftliche Methode: alle fünf Rabatte, Gentechnik: die Nahrung, die sie bringt
  hat('wiss_methode', '−2', '−3', '−4', '−5', '−10');
  const gen = gewinnVon(S, pi, ergebnis.gentechnik.A, ergebnis.gentechnik.B);
  if (gen[1] <= 0) throw new Error('Gentechnik bringt hier keine Nahrung: ' + gen.join('/'));
  hat('gentechnik', '4 : 1', '+' + gen[1]);
  hat('stahl', '5🪙', '4🪙'); hat('panzer', '5🪙', '3🪙');
  hat('eisenverarbeitung', '½', '⅓'); hat('gewehre', '½', '¼');
  hat('rittertum', '−2', '−1'); hat('militaergericht', '−2', '±0');
  hat('computertechnik', '2 : 1', '1 : 1'); hat('alchemie', '1 : 1');
  const oA = G('victoryOption')(S, p), oB = G('victoryOption')(ergebnis.theologie.B, ergebnis.theologie.B.players[pi]);
  hat('theologie', oA.label, oB.label);
  hat('rad', '+' + G('TRADE_ROAD_BONUS')); hat('eisenbahn', '+' + G('TRADE_RAIL_BONUS'));
  hat('sklaverei', '−1', '+' + G('SLAVERY_COINS') + '🪙');
  console.log(`       ${alle.length} Technologien · Stadtmauern +5, Burgenbau +${G('powerOf')(S, pi)}, Maschinengewehr +9 (gewöhnliche Stadt, 3 Bevölkerung) · Methode −2…−10 · Gentechnik +${gen[1]}🌾`);
});
step('v116: im Nachspiel von KI und Bots wartet die Szene auf das Popup; ein Tipp überspringt; nicht auf dem Analysebrett', () => {
  const S = griechenSpiel('basis'), pi = S.cur;
  const bot = S.players.findIndex((q, i) => i !== pi && !q.dead), q = S.players[bot];
  const box = $('fpop');
  let txt = '';
  mitAnimation(100000, () => {
    q.res.sci = 50;
    const rec = G('animAufnahme')(S, () => { G('doResearch')(S, bot, 'taktik'); });
    const sz = G('animSzenen')(rec, bot);
    if (G('forschSzene')(sz[0]) !== 2000) throw new Error('Langsam: nicht 2 s');
    G('prefs').anim = 'schnell';
    if (G('forschSzene')(sz[0]) !== 1200) throw new Error('Schnell: nicht 1,2 s');
    G('forschSchliessen')(true);
    G('prefs').anim = 'langsam';
    let weiter = false;
    G('playAnim')(sz, () => { weiter = true; });
    if (box.hidden || box.dataset.forschung !== 'taktik') throw new Error('kein Popup in der Szene');
    G('forschLauf').seit -= 1000;
    box.onclick();
    if (G('ui').anim || !box.hidden || !weiter) throw new Error('Tipp überspringt nicht: ' + !!G('ui').anim + '/' + box.hidden + '/' + weiter);
    txt = `Szene ${S.players[bot].civ} „Taktik“ · Langsam 2 s, Schnell 1,2 s · Tipp überspringt`;
    // Analysebrett: kein Popup
    SET('AN', {});
    try {
      if (G('forschAn')()) throw new Error('auf dem Analysebrett an');
    } finally { SET('AN', null); }
    // Reduzierte Bewegung: gleich der Stand danach
    const mm = window.matchMedia;
    window.matchMedia = () => ({ matches: true });
    try {
      SET('FORSCH_ART', 'balken');
      const k = Object.keys(G('YIELD_TECHS')).find(t => !S.players[pi].techs[t]);
      const [A, B] = forschDanach(S, pi, k);
      G('forschZeigen')(pi, k, A, B);
      const b = G('incomeBreakdown')(B, pi).total;
      const zahlen = [...box.querySelectorAll('.fb-n')].map(e => e.textContent);
      if (!box.classList.contains('still') || zahlen.join() !== b.map(n => G('forschZahl')(n)).join()) throw new Error('reduziert: ' + zahlen.join());
      G('forschSchliessen')(true);
    } finally { window.matchMedia = mm; SET('FORSCH_ART', null); }
  });
  console.log('       ' + txt + ' · Analysebrett aus · reduzierte Bewegung: gleich das Ende');
});

/* ======================================================= v117, v118: Erstes Spiel – die vier Stufen
   Anweisungen des Autors: vier Stufen (v117 als „Alternatives Tutorial", seit v118 alles hinter „Erstes
   Spiel"), seit v120 „Kapitel 1: …“ bis „Kapitel 4: …“, vor dem Sieg im vorigen ausgegraut, aber spielbar (v123);
   Erklärungen als Popup, je eines einmal je Partie, mit „OK" zu schließen; am Spielende
   „Weiter" zur nächsten Stufe und „Nochmal spielen" eine Stufe schwerer (v118). Die Regeln der Stufen
   prüft test.js; hier die Seite, wann welches Popup kommt, die Bilder, das Spielende und die Übersetzung. */
SET('LEHR_RUHE_MS', 0);
// Bis der Mensch dran ist: Züge der KI über das Blatt mit „Weiter" (Animationen „Keine")
const bisMenschDran = () => {
  for (let n = 0; n < 10 && G('isAuto')(G('P')(G('S'))) && !G('S').over; n++) {
    if (!G('ui').botLock) G('runBots')();
    if (G('ui').botLock) $('bot-next').onclick();
  }
};
const lehrOffen = () => $('lpop').hidden ? null : $('lpop').dataset.lehr;
const lehrText = () => [...$('lpop').querySelector('.lpop-inhalt').children].map(e => e.textContent).join(' ').replace(/\s+/g, ' ');
const lehrWeg = soll => {
  const ist = lehrOffen();
  if (ist !== soll) throw new Error(`Popup ${ist} statt ${soll}`);
  const schritte = G('ui').lehr.offen.schritte;                  // Kapitel 1 bis 3 beginnen mit Fenstern in Schritten (v123, v124)
  for (let n = schritte ? schritte.length : 1; n; n--) $('lpop-ok').onclick();
  if (lehrOffen() === soll) throw new Error(soll + ': „OK" schließt nicht');
};
// Das Bild eines Schritts für sich, ohne Popup: [Gruppe, Dauer, zeichne(t)]
const lfRechnen = s => { const g = G('svgEl')('g'), neu = () => g.appendChild(G('svgEl')('g')); return [g, ...s.bild(neu(), neu())]; };
// Stufe `n` von der Seite aus
const lehrStart = n => {
  G('show')('screen-menu');
  $('m-first').onclick();
  $('ov-body').querySelector(`[data-lehr="${n}"]`).onclick();
  return G('S');
};
// Spielende in der laufenden Partie: gewonnen oder verloren – die Knöpfe von oben nach unten
const lehrEnde = gewonnen => {
  const S = G('S'), me = S.players.findIndex(p => p.kind === 'human'), wer = gewonnen ? me : 1 - me;
  S.over = { winner: wer, winners: [wer], how: 'Forschungssieg (Test)' };
  G('closeModal')();
  G('gameOver')();
  const c = $('confetti'); if (c) c.remove();
  return [...$('ov-body').querySelectorAll('button')].filter(b => ['go-next', 'go-again'].includes(b.id))
    .map(b => b.id + (b.classList.contains('primary') ? '*' : '') + ':' + b.textContent.trim() + lehrGrau(b));
};
const lehrGrau = b => (b.classList.contains('grau') ? ' (grau)' : '') + (b.disabled ? ' (gesperrt)' : '');
// Was auf der Seite „Erstes Spiel" steht: je Kapitel Titel, Haken, ausgegraut
const lehrKapitel = () => {
  G('show')('screen-menu'); $('m-first').onclick();
  const k = [...$('ov-body').querySelectorAll('[data-lehr]')].map(b => b.textContent.trim() + lehrGrau(b));
  G('closeModal')();
  return k;
};
const LEHR_TITEL = ['Kapitel 1: Forschung und Expansion', 'Kapitel 2: Wachstum und Wirtschaftssieg', 'Kapitel 3: Militär', 'Kapitel 4: Spezial'];
// Wie viele Felder der offene Bogen nebeneinander hat, und ihre Köpfe
const bogenFelder = () => { const b = $('ov-body').querySelector('.bogen');
  return b.style.getPropertyValue('--felder') + ': ' + [...b.querySelectorAll('.techkopf h4')].map(h => h.textContent).join(); };
const kiStufe = () => G('S').players.find(p => p.kind === 'ki').kiLevel;
const lehrForsche = k => {
  const S = G('S'), p = G('P')(S);
  p.avail[k] = true; p.res.sci = 99; p.res.coins = 50;
  G('techModal')();
  $('ov-body').querySelector(`[data-tech="${k}"]`).onclick();
  if (!p.techs[k]) throw new Error(k + ' nicht erforscht');
};
step('v118: „Erstes Spiel“ zeigt die vier Kapitel (v120) und nichts sonst; Wege, vereinfachtes Spiel und Panel sind fort', () => {
  G('show')('screen-menu');
  window.localStorage.removeItem('hochciv.lehr'); SET('lehrSitzung', []);
  const vorher = G('S');
  $('m-first').onclick();
  if (G('S') !== vorher || $('screen-game').classList.contains('show')) throw new Error('Partie schon gestartet');
  const stufen = [...$('ov-body').querySelectorAll('[data-lehr]')].map(b => b.textContent.trim());
  if ($('ov-title').textContent !== '' || stufen.join('|') !== LEHR_TITEL.join('|'))            // v122: ohne Titel
    throw new Error($('ov-title').textContent + ': ' + stufen.join('|'));
  if ($('ov-body').querySelectorAll('button').length !== 4 || $('ov-body').querySelector('p, small, .sub, .hint, .lehr-ja'))
    throw new Error('mehr als die vier Stufen: ' + $('ov-body').innerHTML.slice(0, 200));
  if ($('tut-panel') || ['fgSeite', 'fgStart', 'startEinfach', 'einfachCfg', 'endTutorialPanel'].some(n => typeof window[n] !== 'undefined'))
    throw new Error('Reste des alten Ersten Spiels');
  // Schließen ändert nichts: zurück im Menü, keine Partie
  G('closeModal')();
  if ($('screen-game').classList.contains('show')) throw new Error('nach dem Schließen läuft eine Partie');
});
/* v120 (Anweisung des Autors): „only chapter one should be initially available, the others grayed out and
   available once the previous chapter has been completed"; Rückfrage: abgeschlossen heißt gewonnen.
   v123: „make the later chapters of the tutorial playable (but greyed out) even if previous ones haven’t been completed". */
step('v123: Kapitel – anfangs alle bis auf das erste ausgegraut, jedes weitere bis zum Sieg im vorigen; spielbar sind immer alle', () => {
  const merk = window.localStorage.getItem('hochciv.lehr'), bild = () => lehrKapitel().map(t => (/✓/.test(t) ? '✓' : '') + (/\(grau\)/.test(t) ? '×' : '') + (/gesperrt/.test(t) ? '!' : '')).join('|');
  const stand = g => { SET('lehrSitzung', []); if (g) window.localStorage.setItem('hochciv.lehr', JSON.stringify({ gewonnen: g })); else window.localStorage.removeItem('hochciv.lehr'); };
  const weg = [];
  try {
    stand(null);
    if (bild() !== '|×|×|×') throw new Error('anfangs: ' + bild());
    // ein echter Tipp auf ein ausgegrautes Kapitel startet es – das vierte legt erst
    for (const n of [2, 3, 4]) {
      G('show')('screen-menu'); $('m-first').onclick();
      $('ov-body').querySelector(`[data-lehr="${n}"]`).click();
      const da = n === 4 ? $('screen-place').classList.contains('show') && G('placeState').cfg.lehr : $('screen-game').classList.contains('show') && G('S').lehr.stufe;
      if (da !== n) throw new Error(`Kapitel ${n} ausgegraut angetippt: ` + da);
    }
    G('lehrAus')();
    for (const [n, gewonnen, soll] of [[1, false, '|×|×|×'], [1, true, '✓||×|×'], [2, false, '✓||×|×'], [2, true, '✓|✓||×'], [3, true, '✓|✓|✓|']]) {
      lehrStart(n); lehrEnde(gewonnen); G('closeModal')();
      const ist = bild(); weg.push(`${n} ${gewonnen ? 'gewonnen' : 'verloren'}: ${ist}`);
      if (ist !== soll) throw new Error(weg[weg.length - 1] + ' statt ' + soll);
    }
    // wer bis v119 schon ein späteres gewonnen hat, behält es – samt dem danach
    stand([3]);
    if (bild() !== '|×|✓|') throw new Error('nur 3 gewonnen: ' + bild());
    // auf einem Gerät, das nichts merken kann, gilt es, solange die App offen ist
    const store = G('store');
    stand(null);
    try {
      SET('store', () => { });
      lehrStart(1); lehrEnde(true); G('closeModal')();
      if (window.localStorage.getItem('hochciv.lehr') || bild() !== '✓||×|×') throw new Error('ohne Speicher: ' + bild());
    } finally { SET('store', store); }
  } finally { SET('lehrSitzung', []); if (merk == null) window.localStorage.removeItem('hochciv.lehr'); else window.localStorage.setItem('hochciv.lehr', merk); }
  console.log('       ' + weg.join(' · '));
});
step('v118: Spielstände der entfallenen Modi – „Spiel fortsetzen“ fehlt, laden geht nicht; andere bleiben', () => {
  const gespeichert = window.localStorage.getItem('hochciv.save');
  const toastText = () => $('toast').textContent;
  try {
    for (const alt of [{ fg: { schritt: 'gruenden' } }, { einfach: true }]) {
      window.localStorage.setItem('hochciv.save', JSON.stringify(Object.assign({ v: 2, round: 3 }, alt)));
      window.localStorage.setItem('hochciv.fg', JSON.stringify({ geschafft: ['militaer'] }));
      window.localStorage.setItem('hochciv.einfach', JSON.stringify({ gewonnen: true }));
      G('alteModiAufraeumen')(); G('menuButtons')();
      if (!$('m-continue').hidden || ['hochciv.save', 'hochciv.fg', 'hochciv.einfach'].some(k => window.localStorage.getItem(k) != null))
        throw new Error('Spielstand ' + Object.keys(alt)[0] + ' bleibt');
    }
    // eine Datei davon: nicht geladen
    const echt = G('upload'), S = G('S');
    try {
      SET('upload', cb => cb(JSON.stringify({ v: 2, round: 3, einfach: true })));
      $('m-load').onclick();
      if (G('S') !== S || toastText() !== 'Datei nicht lesbar') throw new Error('geladen: ' + toastText());
    } finally { SET('upload', echt); }
    // ein gewöhnlicher Spielstand bleibt
    window.localStorage.setItem('hochciv.save', JSON.stringify(G('S')));
    G('alteModiAufraeumen')(); G('menuButtons')();
    if ($('m-continue').hidden) throw new Error('gewöhnlicher Spielstand verschwunden');
  } finally {
    if (gespeichert == null) window.localStorage.removeItem('hochciv.save'); else window.localStorage.setItem('hochciv.save', gespeichert);
    G('menuButtons')();
  }
});
step('v117: Stufe 1 – nach den Fenstern zu Beginn (v124) kommt kein Popup mehr: Gründen, Münzen, Forschen, Zugende; ohne Macht, Armeen, Fähigkeiten', () => {
  const S = lehrStart(1), me = S.players.findIndex(p => p.kind === 'human'), p = S.players[me];
  if (S.lehr.stufe !== 1 || S.cur !== me || !$('screen-game').classList.contains('show')) throw new Error('kein Spiel');
  if (!$('lpop').classList.contains('fenster') || !/^Du bist das Oberhaupt .+ und führst dein Volk von der Steinzeit bis zur Singularität\.$/.test($('lpop').querySelector('.lf-blase').textContent)) throw new Error('Start: ' + lehrText());
  if (!$('a-power').hidden || !$('a-abil').hidden || !$('hud-power').closest('.res').hidden || $('hud-popk').style.display !== 'none')
    throw new Error('Macht, Fähigkeiten oder die Siegschwelle stehen da');
  lehrWeg('start1');
  const still = was => { if (lehrOffen()) throw new Error(was + ': ' + lehrOffen() + ' – ' + lehrText()); };
  $('a-found').onclick(); still('Gründungsmodus');
  // ein Preis, den Münzen bezahlen: keine Nahrung, genug Münzen
  p.res = { sci: 0, food: 0, coins: 40 };
  const platz = S.map.rows.flatMap((z, r) => [...z].map((_, c) => [r, c])).find(([r, c]) => !G('canFound')(S, me, r, c));
  G('tapHex')(...platz); still('Preis in Münzen');
  if (!/🪙/.test($('sheet-body').querySelector('[data-label="Stadt gründen"] .cost').textContent)) throw new Error('Voraussetzung: kein Preis in Münzen');
  G('closeSheet')();
  G('techModal')(); still('Technologiebogen');
  if (bogenFelder() !== '2: Forschung,Produktion') throw new Error('nicht zwei Felder: ' + bogenFelder());
  G('closeModal')();
  p.res = { sci: 0, food: 0, coins: 0 };
  G('redraw')(); still('nichts mehr bezahlbar');
  zugEnde();
  bisMenschDran();
  if (S.round !== 2 || S.cur !== me) throw new Error('Runde ' + S.round);
  still('Runde 2');
  if (S.armies.length || S.cities.some(c => c.pop > 1) || S.players.some(q => q.power)) throw new Error('Armee, Wachstum oder Macht');
  console.log('       ' + S.players.map(q => G('civOf')(q).n + ' (' + q.kind + ')').join(' gegen ') + ' · ' + Object.keys(S.lehr.gesehen).join(', '));
});
step('v117: Stufe 1 – fortgesetzt kommt Gezeigtes nicht wieder; Spielende ohne Tipp, Haken auf der Seite', () => {
  const S = G('S');
  G('show')('screen-menu'); G('menuButtons')();
  $('m-continue').onclick();
  const L = G('S');
  if (L === S || !L.lehr || L.lehr.stufe !== 1 || !L.lehr.gesehen.start1 || lehrOffen()) throw new Error('fortgesetzt: ' + JSON.stringify(L.lehr) + ' / ' + lehrOffen());
  L.tip = null;
  lehrEnde(true);
  if ($('ov-body').querySelector('.tip')) throw new Error('Tipp in Stufe 1');
  G('closeModal')();
  G('show')('screen-menu');
  $('m-first').onclick();
  const haken = [...$('ov-body').querySelectorAll('[data-lehr]')].map(b => !!b.querySelector('.lehr-ja'));
  if (haken.join() !== 'true,false,false,false') throw new Error('Haken: ' + haken.join());
  G('closeModal')();
});
step('v118: Spielende – gewonnen „Weiter“ rot oben, „Nochmal spielen“ eine Stufe schwerer darunter; verloren umgekehrt, „Weiter“ ausgegraut (v120), aber spielbar (v123); nach Stufe 4 kein „Weiter“', () => {
  const protokoll = [], [, T2, T3, T4] = LEHR_TITEL;
  window.localStorage.removeItem('hochciv.lehr'); SET('lehrSitzung', []);
  // gewonnen gegen Leicht: oben „Weiter · Kapitel 2: …" (rot), darunter „Nochmal spielen · Mittel"
  lehrStart(1); lehrWeg('start1');
  let k = lehrEnde(true);
  if (k.join(' | ') !== `go-next*:Weiter · ${T2} | go-again:Nochmal spielen · Mittel`) throw new Error('gewonnen: ' + k.join(' | '));
  protokoll.push('Stufe 1 gewonnen: ' + k.join(' / '));
  // „Nochmal spielen": dieselbe Stufe gegen Mittel – neue Partie, die Erklärungen von vorn
  $('go-again').onclick();
  if (G('S').lehr.stufe !== 1 || kiStufe() !== 'mittel' || lehrOffen() !== 'start1') throw new Error('nochmal: ' + G('S').lehr.stufe + ' gegen ' + kiStufe());
  // eine neue Stufe, während ein Popup der laufenden Partie offen ist: es kommt nicht wieder (Stufe 4 legt erst)
  G('startLehr')(4, 'mittel');
  if (lehrOffen() !== 'platz4') throw new Error('beim Legen: ' + lehrOffen());
  lehrWeg('platz4');
  lehrStart(1); lehrWeg('start1');
  G('S').players.find(p => p.kind === 'ki').kiLevel = 'mittel';
  G('S').recipe.players.find(p => p.kind === 'ki').kiLevel = 'mittel';
  // gegen Mittel gewonnen: „Weiter" nimmt Mittel mit, „Nochmal spielen" nennt Schwer
  k = lehrEnde(true);
  if (k.join(' | ') !== `go-next*:Weiter · ${T2} | go-again:Nochmal spielen · Schwer`) throw new Error('gegen Mittel: ' + k.join(' | '));
  $('go-next').onclick();
  if (G('S').lehr.stufe !== 2 || kiStufe() !== 'mittel' || lehrOffen() !== 'start2') throw new Error('weiter: ' + G('S').lehr.stufe + ' gegen ' + kiStufe());
  lehrWeg('start2');
  protokoll.push('gegen Mittel: weiter zu Stufe 2 gegen ' + kiStufe());
  // verloren: oben „Nochmal spielen · Mittel" (rot), darunter das nächste Kapitel – ausgegraut, aber spielbar (v123)
  k = lehrEnde(false);
  if (k.join(' | ') !== `go-again*:Nochmal spielen · Mittel | go-next:Weiter · ${T3} (grau)`) throw new Error('verloren: ' + k.join(' | '));
  $('go-next').click();
  if (G('S').lehr.stufe !== 3) throw new Error('ausgegraut weiter: ' + G('S').lehr.stufe);
  protokoll.push('Stufe 2 verloren: ' + k.join(' / '));
  // … und wer Kapitel 1 schon gewonnen hat, kann nach einer Niederlage darin weiter
  lehrStart(1); lehrWeg('start1');
  k = lehrEnde(false);
  if (k.join(' | ') !== `go-again*:Nochmal spielen · Leicht | go-next:Weiter · ${T2}`) throw new Error('Kapitel 1 nach dem Sieg verloren: ' + k.join(' | '));
  $('go-next').onclick();
  if (G('S').lehr.stufe !== 2 || kiStufe() !== 'leicht') throw new Error('weiter nach Niederlage: ' + G('S').lehr.stufe + ' gegen ' + kiStufe());
  lehrWeg('start2');
  G('S').recipe.players.find(p => p.kind === 'ki').kiLevel = 'mittel';
  lehrEnde(true);
  $('go-next').onclick();
  if (G('S').lehr.stufe !== 3 || kiStufe() !== 'mittel') throw new Error('Stufe 3: ' + G('S').lehr.stufe + ' gegen ' + kiStufe());
  lehrWeg('start3');
  k = lehrEnde(true);
  if (k.join(' | ') !== `go-next*:Weiter · ${T4} | go-again:Nochmal spielen · Schwer`) throw new Error('Stufe 3: ' + k.join(' | '));
  // Stufe 4 (über „Weiter": erst legen) – danach gibt es kein „Weiter"
  $('go-next').onclick();
  if (!$('screen-place').classList.contains('show') || lehrOffen() !== 'platz4') throw new Error('Stufe 4 legt nicht');
  lehrWeg('platz4');
  const st = G('placeState'), seat = G('placeSeatNow')();
  st.cell = G('placeOptions')(st.plan, seat, st.o).findIndex(Boolean);
  G('drawPlace')(); G('placeConfirm')();
  if (G('S').lehr.stufe !== 4 || kiStufe() !== 'mittel') throw new Error('Stufe 4 gegen ' + kiStufe());
  lehrWeg('start4');
  for (const g of [true, false]) {
    k = lehrEnde(g);
    const soll = 'go-again*:Nochmal spielen · ' + (g ? 'Schwer' : 'Mittel');
    if (k.join(' | ') !== soll) throw new Error('Stufe 4 ' + (g ? 'gewonnen' : 'verloren') + ': ' + k.join(' | '));
    G('closeModal')();
  }
  // gegen Schwer gewonnen bleibt es bei Schwer
  lehrStart(1); lehrWeg('start1');
  G('S').players.find(p => p.kind === 'ki').kiLevel = 'schwer';
  G('S').recipe.players.find(p => p.kind === 'ki').kiLevel = 'schwer';
  k = lehrEnde(true);
  if (k[1] !== 'go-again:Nochmal spielen · Schwer') throw new Error('an der höchsten Stufe: ' + k.join(' | '));
  G('closeModal')();
  protokoll.forEach(z => console.log('       ' + z));
});
step('v117: Stufe 2 – nach den Fenstern (v124) kein Popup zum Wachsen, aber eines je neue Technologie (Rad und Eisenbahn mit Beispiel), andere ohne', () => {
  const S = lehrStart(2), me = S.cur, p = S.players[me];
  if (!$('lpop').classList.contains('fenster')) throw new Error('Start: ' + lehrText());
  lehrWeg('start2');
  if (!$('a-power').hidden || $('a-abil').hidden || $('hud-popk').style.display === 'none') throw new Error('Knöpfe in Stufe 2');
  // Stadtblatt und „Fähigkeiten": die Fenster haben das Wachsen schon erklärt (v124)
  const cap = G('capitalOf')(S, me);
  G('tapHex')(cap.r, cap.c); if (lehrOffen()) throw new Error('Stadtblatt: ' + lehrOffen());
  G('closeSheet')(); $('a-abil').onclick(); if (lehrOffen()) throw new Error('Fähigkeiten: ' + lehrOffen());
  G('closeSheet')();
  const ohne = G('LEHR_OHNE').filter(k => !G('LEHR_TECH')[k]);
  if (ohne.length) throw new Error('ohne Erklärung: ' + ohne.join());
  lehrForsche('rad');
  if ($('lpop').querySelector('.lpop-titel').textContent !== G('TECH_BY_KEY').rad.n || !$('fpop').hidden) throw new Error('Rad: Titel oder Popup „Forschung sichtbar“');
  const bild = $('lpop').querySelector('.lpop-bild svg');
  if (!bild || bild.querySelectorAll('line.fx-zieh').length !== 3 || !/1🪙/.test(bild.textContent)) throw new Error('Rad: kein Beispiel');
  lehrWeg('tech:rad');
  G('closeModal')();
  lehrForsche('philosophie');
  if (!$('lpop').querySelector('.lpop-bild').children.length || !/2\/3 statt 1\/2/.test(lehrText())) throw new Error('Philosophie: ' + lehrText());
  lehrWeg('tech:philosophie');
  G('closeModal')();
  const alt = G('techPool')(S).find(t => !G('LEHR_OHNE').includes(t.k) && !p.techs[t.k] && t.age === 0);
  lehrForsche(alt.k);
  if (lehrOffen()) throw new Error(alt.k + ': ' + lehrOffen());
  G('closeModal')();
  lehrForsche('eisenbahn');
  const bahn = $('lpop').querySelector('.lpop-bild svg');
  if (!bahn || bahn.querySelectorAll('line[stroke-dasharray]').length !== 3 || !/2🪙/.test(bahn.textContent) || !lehrText().includes('+' + G('TRADE_RAIL_BONUS') + ' statt +' + G('TRADE_ROAD_BONUS')))
    throw new Error('Eisenbahn: ' + lehrText());
  lehrWeg('tech:eisenbahn');
  G('closeModal')();
});
step('v117: Stufe 3 – Start mit fünf Fenstern (v123), Macht ohne Armee einmal abgelehnt, erste Armee, Angriff und Flanke zu Zugbeginn, drei Felder', () => {
  const S = lehrStart(3), me = S.cur, p = S.players[me], er = 1 - me;
  if (!$('lpop').classList.contains('fenster')) throw new Error('Start: ' + lehrText());
  lehrWeg('start3');
  if ($('lpop').querySelector('.lf-buehne') && !$('lpop').hidden) throw new Error('die Fenster stehen noch da');
  if ($('a-power').hidden) throw new Error('kein Machtknopf');
  p.res.coins = 40;
  G('powerSheet')();
  $('sheet-body').querySelector('[data-n]').onclick();
  if (lehrOffen() !== 'macht3' || p.power) throw new Error('Macht ohne Armee: ' + lehrOffen() + ' / ' + p.power);
  lehrWeg('macht3');
  $('sheet-body').querySelector('[data-n]').onclick();
  if (!p.power) throw new Error('beim zweiten Mal keine Macht');
  G('closeSheet')();
  const cap = G('capitalOf')(S, me);
  p.res.coins = 40;
  if (G('buildArmy')(S, me, cap)) throw new Error('keine Armee');
  G('redraw')();
  if (!lehrText().includes('im Moment ' + G('powerOf')(S, me))) throw new Error('Armee: ' + lehrText());
  lehrWeg('armee3');
  // der erste Angriff auf eine eigene Stadt und die erste Flanke – aus dem Zug der KI, gezeigt zu Beginn des eigenen
  G('lehrKaempfe')([{ art: 'stadt', pi: er, gegner: er, r: 0, c: 0, a: 9, d: 1, sieg: true },
    { art: 'stadt', pi: er, gegner: me, r: cap.r, c: cap.c, a: 5, d: 4, sieg: true }, { art: 'flanke', pi: er, gegner: me, r: 0, c: 0, a: 4, d: 2, sieg: true }]);
  G('humanTurnStart')();
  if (!lehrText().includes(G('cityName')(cap)) || !/Angriff 5 gegen Verteidigung 4/.test(lehrText())) throw new Error('Angriff: ' + lehrText());
  lehrWeg('angriff3');
  if (!/flankiert/.test(lehrText()) || !/\(4\) war größer als deine \(2\)/.test(lehrText())) throw new Error('Flanke: ' + lehrText());
  lehrWeg('flanke3');
  if (S.lehr.offen.angriff3 || S.lehr.offen.flanke3) throw new Error('noch offen');
  const ohne = G('techPool')(S).filter(t => t.f === 2 && !G('LEHR_TECH')[t.k]).map(t => t.k);
  if (ohne.length) throw new Error('ohne Erklärung: ' + ohne.join());
  lehrForsche('belagerung');
  if (!lehrText().includes(G('SIEGE_BONUS') + ' mehr')) throw new Error('Belagerung: ' + lehrText());
  lehrWeg('tech:belagerung');
  if (bogenFelder() !== '3: Forschung,Produktion,Militär') throw new Error('nicht drei Felder: ' + bogenFelder());
  G('closeModal')();
});
step('v117: Stufe 4 – vor dem Legen Fähigkeit, Legen und „Welt“, danach das vierte Feld; Spezialtechnologien erklärt', () => {
  lehrStart(4);
  if (!$('screen-place').classList.contains('show') || !/Du spielst England mit Seemacht/.test(lehrText()) || !/unter „Welt“/.test(lehrText())) throw new Error('Legen: ' + lehrText());
  lehrWeg('platz4');
  const st = G('placeState'), seat = G('placeSeatNow')();
  st.cell = G('placeOptions')(st.plan, seat, st.o).findIndex(Boolean);
  G('drawPlace')();
  G('placeConfirm')();
  const S = G('S');
  if (!S.lehr || S.lehr.stufe !== 4 || S.players[S.cur].civ !== 'england' || G('abilitiesOf')(S.players[S.cur]).join() !== 'england:kuestenstaedte')
    throw new Error('kein Spiel als England mit Seemacht');
  if (!/viertes und letztes Feld: Spezial/.test(lehrText())) throw new Error('Start: ' + lehrText());
  lehrWeg('start4');
  const ohne = G('techPool')(S).filter(t => t.f === 3 && !G('LEHR_TECH')[t.k]).map(t => t.k);
  if (ohne.length) throw new Error('ohne Erklärung: ' + ohne.join());
  const vor = G('victoryOption')(S, G('P')(S)).label;
  lehrForsche('theologie');
  const nach = G('victoryOption')(S, G('P')(S)).label;
  if (!lehrText().includes(`mehr als ${nach} der Weltbevölkerung statt ${vor}`)) throw new Error('Theologie: ' + lehrText());
  lehrWeg('tech:theologie');
  G('closeModal')();
});
step('v117: auf Englisch – Seite, jedes Popup, jede Erklärung und das Spielende übersetzt', () => {
  G('switchLang')('en');
  try {
    G('clearMissing')();
    G('lehrSeite')();
    const stufen = [...$('ov-body').querySelectorAll('[data-lehr]')].map(b => b.textContent.trim().replace(/\s*✓$/, ''));
    if ($('ov-title').textContent !== '' || stufen.join('|') !== 'Chapter 1: Research and expansion|Chapter 2: Growth and economic victory|Chapter 3: Military|Chapter 4: Special')
      throw new Error($('ov-title').textContent + ': ' + stufen.join('|'));
    G('closeModal')();
    const S = G('S'), pi = S.cur, html = [];
    const A = Object.assign({}, S, G('animSnap')(S)), B = Object.assign({}, S, G('animSnap')(S));
    html.push(G('LEHR_ANFANG')[4]().html);
    const f = { pi: 1 - pi, nm: G('capitalOf')(S, pi).nm, r: 0, c: 0, a: 5, d: 4 };
    for (const it of [G('lehrArmee3')(), G('lehrMacht3')(), G('lehrAngriff3')(Object.assign({ sieg: true }, f)), G('lehrAngriff3')(Object.assign({ sieg: false }, f)),
      G('lehrFlanke3')(Object.assign({ sieg: true }, f)), G('lehrFlanke3')(Object.assign({ sieg: false }, f)), G('lehrPlatz4')()]) html.push(it.html);
    for (const [k, fn] of Object.entries(G('LEHR_TECH'))) html.push(fn(A, B, pi));
    const deutsch = html.filter(h => /[äöüÄÖÜß]| und | der | das | ist | nicht | eine | mit /.test(h.replace(/<[^>]+>/g, '')));
    const fehlt = G('missingStrings')();
    if (fehlt.length || deutsch.length) throw new Error('ohne Übersetzung: ' + fehlt.concat(deutsch).join(' | '));
    // das Spielende mit beiden Knöpfen (Stufe 1, gewonnen)
    lehrStart(1); lehrWeg('start1');
    const ende = lehrEnde(true);
    if (ende.join(' | ') !== 'go-next*:Next · Chapter 2: Growth and economic victory | go-again:Play again · Medium') throw new Error('Spielende: ' + ende.join(' | '));
    G('closeModal')();
    // die Fenster von Kapitel 1 bis 3, jedes in seiner Partie: die Sprechblasen und was in den Bildern steht
    for (const n of [1, 2, 3]) {
      lehrStart(n);
      for (const x of G('ui').lehr.offen.schritte) {
        const [g, dauer, zeichne] = lfRechnen(x); zeichne(dauer);
        for (const t of [x.text, ...[...g.querySelectorAll('text')].map(t => t.textContent)]) if (/[äöüÄÖÜß]| und | der | das | ist | nicht | eine | mit /.test(t) || (t === x.text && t.length > 100)) throw new Error(`Kapitel ${n}: „${t}"`);
        html.push(x.text);
      }
      lehrWeg('start' + n);
    }
    if (G('missingStrings')().length) throw new Error('ohne Übersetzung: ' + G('missingStrings')().join(' | '));
    console.log(`       ${html.length} Texte übersetzt`);
  } finally { G('switchLang')('de'); }
});

/* ====================================================================== v120
   Anweisungen des Autors. Hier die Oberfläche; die Regeln (erst versorgen, Siegwege der Kapitel) prüft test.js. */
/* Eine Uhr zum Vordrehen: Zeitgeber der Oberfläche laufen erst, wenn der Schritt sie weiterdreht – so lassen sich
   Abläufe prüfen, ohne zu warten. `uhr(ms)` dreht vor. Jede Nummer eines Zeitgebers gibt es wie im Browser nur einmal,
   auch über mehrere Uhren hinweg (v126): Sonst löscht die Oberfläche mit einer, die sie sich gemerkt hat, einen neuen. */
let nr = 1e6;
const mitUhr = fn => {
  const echt = [window.setTimeout, window.clearTimeout, window.Date.now], start = window.Date.now();
  let jetzt = 0;
  const liste = new Map();
  window.setTimeout = (f, ms) => { liste.set(++nr, { f, um: jetzt + (ms || 0) }); return nr; };
  window.clearTimeout = id => { liste.delete(id); };
  window.Date.now = () => start + jetzt;
  const uhr = ms => {
    const ziel = jetzt + ms;
    for (let n = 0; n < 500; n++) {
      const dran = [...liste].filter(([, t]) => t.um <= ziel).sort((a, b) => a[1].um - b[1].um || a[0] - b[0])[0];
      if (!dran) break;
      liste.delete(dran[0]); jetzt = dran[1].um; dran[1].f();
    }
    jetzt = ziel;
  };
  try { return fn(uhr); } finally { [window.setTimeout, window.clearTimeout, window.Date.now] = echt; }
};
const karte = k => $('ov-body').querySelector(`[data-tk="${k}"]`);
step('v120: Bogen – Karten in einem Raster: gleiche Kosten auf gleicher Höhe, Lücken bleiben, jede Zeile gleich hoch', () => {
  const zeilenVon = S => {
    G('techModal')();
    const gitter = $('ov-body').querySelector('.techgrid'), T = G('TECH_BY_KEY');
    const spuren = gitter.getAttribute('style').match(/grid-template-rows:([^;"]*)/)[1].trim().split(/\s+/), belegt = new Map();
    for (const el of gitter.querySelectorAll('.tk')) {
      const [z, sp] = platzVon(el), t = T[el.dataset.tk];
      if (!t) { if (el.dataset.tk !== 'singularitaet' || z !== spuren.length) throw new Error('unten steht ' + el.dataset.tk); continue; }
      if (sp !== t.f + 1) throw new Error(t.k + ' in Spalte ' + sp);
      if (belegt.has(z + '/' + sp)) throw new Error('zwei Karten auf ' + z + '/' + sp);
      belegt.set(z + '/' + sp, t);
      if (spuren[z - 1] !== '1fr') throw new Error(t.k + ' in einer Zeile ' + spuren[z - 1]);
    }
    // jede Zeile genau ein Preis, jeder Preis genau eine Zeile, von oben nach unten teurer
    const preis = {};
    belegt.forEach((t, k) => { const z = k.split('/')[0]; (preis[z] = preis[z] || new Set()).add(t.c); });
    const reihe = Object.keys(preis).map(Number).sort((a, b) => a - b).map(z => [...preis[z]]);
    if (reihe.some(x => x.length !== 1) || reihe.some((x, i) => i && x[0] <= reihe[i - 1][0])) throw new Error('Preise je Zeile: ' + JSON.stringify(reihe));
    if (spuren.filter(x => x === '1fr').length !== reihe.length + (G('forschungssiegAn')(S) ? 1 : 0)) throw new Error('leere Zeilen: ' + spuren.join(' '));
    G('closeModal')();
    return { karten: belegt.size, zeilen: reihe.length, luecken: reihe.length * G('felderVon')(S).length - belegt.size };
  };
  const N = zeilenVon(griechenSpiel('basis'));
  if (N.karten !== 63 - 1 || !N.luecken) throw new Error(JSON.stringify(N));
  lehrStart(1); lehrWeg('start1');
  const E = zeilenVon(G('S'));
  // gleich groß: das Raster gibt jeder Zeile dieselbe Höhe, die Karte füllt ihre Zelle, die Spalten teilen sich die Breite
  const css = fs.readFileSync(__dirname + '/css/style.css', 'utf8');
  for (const r of ['.tk{display:flex;', 'grid-template-columns:repeat(var(--felder,4),minmax(0,1fr))'])
    if (!css.includes(r)) throw new Error('Regel fehlt: ' + r);
  console.log(`       ${N.karten} Karten in ${N.zeilen} Preiszeilen, ${N.luecken} Lücken · Kapitel 1: ${E.karten} in ${E.zeilen}, ${E.luecken} Lücken`);
});
step('v121: Bogen – der Grund ist das Papier wie in jedem Fenster, abgesetzt sind die Karten', () => {
  const css = fs.readFileSync(__dirname + '/css/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const farbe = n => (css.match(new RegExp('--' + n + ':(#[0-9a-f]{6})')) || [])[1];
  // jede Regel, die den Grund des Fensters oder der Kopfzeile darin träfe
  const regeln = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => [m[1].trim(), m[2]]);
  const grund = regeln.filter(([w, r]) => /#ov-body\s*$|\.(bogen|techgrid|tech-main|tech-layout)\s*$/.test(w) && /background/.test(r));
  if (grund.length) throw new Error('eigener Grund: ' + JSON.stringify(grund));
  for (const w of ['.modal', '.techkopf']) if (!regeln.some(([x, r]) => x === w && r.includes('background:var(--paper)'))) throw new Error(w + ' liegt nicht auf Papier');
  if (!regeln.some(([x, r]) => x === '.tech' && r.includes('background:var(--karte)'))) throw new Error('die Karte hat keinen eigenen Ton');
  // Abstand der Helligkeiten (WCAG): bis v119 lagen die Kacheln bei 1,08 – kaum zu sehen; die Schrift braucht 4,5
  const hell = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const abstand = (a, b) => { const [x, y] = [hell(a), hell(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const eff = regeln.find(([x]) => x === '.tech .eff')[1].match(/color:(#[0-9a-f]{6})/)[1];
  const zumPapier = abstand(farbe('karte'), farbe('paper')), schrift = abstand(farbe('karte'), eff);
  if (zumPapier < 1.25) throw new Error('die Karten heben sich kaum ab: ' + zumPapier.toFixed(2));
  if (schrift < 4.5) throw new Error('Text auf der Karte schlecht lesbar: ' + schrift.toFixed(2));
  console.log(`       Karte gegen Papier ${zumPapier.toFixed(2)}, Schrift auf der Karte ${schrift.toFixed(1)}`);
});
step('v120: Bogen – ein neues Zeitalter: seine Karten bleiben blass, bis das Popup zu ist, und drehen sich dann um – verfügbar oder nicht', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = S.players[pi];
  G('bogenMerken')(pi);
  const neu = G('TECHS').filter(t => t.f === 1 && t.age === 1 && !t.wo).map(t => t.k);
  const zustand = k => karte(k).firstElementChild.className, zu = () => $('ov-body').querySelectorAll('.tk.zu').length;
  mitAnimation(100000, () => mitUhr(uhr => {
    // mit wenig Wissenschaft und genug Münzen: der Preis einer erforschbaren Karte nennt dann beides („4🔬 2🪙")
    p.res.sci = 4; p.res.coins = 40; p.avail.bergbau = true;
    const preis = k => karte(k).querySelector('.c').textContent, glatt = k => String(G('techCost')(S, pi, G('TECH_BY_KEY')[k]));
    G('techModal')();
    if (neu.some(k => zustand(k) !== 'tech locked') || zu()) throw new Error('vorher: ' + neu.map(zustand).join());
    $('ov-body').querySelector('[data-tech="bergbau"]').onclick();
    // das Popup steht: die Technologien sind schon gewürfelt, die Karten zeigen noch das Vorher und lassen sich nicht drücken
    if (!G('ageRolled')(p, 1, 1) || neu.some(k => zustand(k) !== 'tech locked') || zu() !== neu.length || $('fpop').hidden) throw new Error('während des Popups: ' + neu.map(zustand).join());
    if (neu.some(k => preis(k) !== glatt(k))) throw new Error('der Preis verrät es schon: ' + neu.map(preis).join());
    uhr(1999); if ($('ov-body').querySelector('.tk.dreht')) throw new Error('dreht sich schon');
    uhr(400); if (!$('ov-body').querySelector('.tk.dreht')) throw new Error('dreht sich nicht');
    uhr(4000);
    const soll = neu.map(k => p.avail[k] ? 'tech avail' : 'tech locked aus'), ist = neu.map(zustand);
    if (zu() || ist.some((x, i) => !x.startsWith(soll[i])) || !ist.some(x => /aus/.test(x)) && !ist.some(x => /avail/.test(x))) throw new Error('danach: ' + ist.join());
    if (neu.some(k => /🪙/.test(preis(k)) !== !!p.avail[k])) throw new Error('Preise danach: ' + neu.map(preis).join());
    // beim nächsten Öffnen kein zweites Mal
    G('closeModal')(); G('techModal')();
    if (zu()) throw new Error('noch einmal aufgedeckt');
    G('closeModal')();
  }));
  // ein Zeitalter, das ohne den Bogen aufging (Freie Forschung, Wunder): beim nächsten Öffnen
  mitAnimation(100000, () => mitUhr(uhr => {
    G('grantTech')(S, pi, 'taktik', 'Test');
    G('techModal')();
    if (!zu()) throw new Error('nicht aufgedeckt');
    uhr(4000); if (zu()) throw new Error('bleibt zu');
    G('closeModal')();
  }));
  // „Keine": gleich das Ergebnis
  G('grantTech')(S, pi, 'navigation', 'Test'); G('techModal')();
  if (zu() || !karte('rittertum').firstElementChild.className.match(/avail|aus/)) throw new Error('bei „Keine" aufgedeckt');
  G('closeModal')();
  console.log('       ' + neu.map(k => G('TECH_BY_KEY')[k].n + (p.avail[k] ? ' ✓' : ' –')).join(', '));
});
/* Vorschau (js/ui/vorschau.js): „always show the description text from the tutorial and the animation when hovering
   a tech (on pc) or holding it (on ipad)" */
const zeiger = (name, el, o = {}) => {
  const e = new window.MouseEvent(name, Object.assign({ bubbles: true, cancelable: true, clientX: 50, clientY: 50, relatedTarget: el.parentElement }, o));
  Object.defineProperty(e, 'pointerType', { value: o.art || 'mouse' });
  el.dispatchEvent(e);
  return e;
};
const vorschau = () => $('tinfo').hidden ? null : $('tinfo').dataset.vorschau;
const vorschauText = () => $('tinfo').querySelector('.tinfo-text').textContent;
step('v120: Vorschau – jede Technologie zeigt Animation und Erklärung, deutsch und englisch, ohne den Spielstand anzurühren', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = S.players[pi];
  S.wo = true; S.wonders = S.wonders || [];
  const vorher = JSON.stringify(S);
  const lesen = k => { G('vsZeigen')(karte(k)); return vorschauText(); };
  let n = 0;
  for (const sprache of ['de', 'en']) {
    G('switchLang')(sprache); G('clearMissing')();
    try {
      G('techModal')();
      for (const el of $('ov-body').querySelectorAll('[data-tk]')) {
        const k = el.dataset.tk, text = lesen(k), t = k === 'singularitaet' ? G('SINGULARITY') : G('TECH_BY_KEY')[k];
        if (vorschau() !== k || !text || /undefined|NaN|%s/.test(text)) throw new Error(k + ': ' + text);
        if ($('tinfo').querySelector('.fpop-name').textContent !== t.n || !$('tinfo').querySelector('.fpop-buehne').children.length) throw new Error(k + ': Name oder Bild fehlt');
        if (sprache === 'en' && /[äöüÄÖÜß]| und | der | das | ist | nicht | eine | mit | statt /.test(text)) throw new Error(k + ' deutsch: ' + text);
        n++;
      }
      G('closeModal')();
      if (vorschau()) throw new Error('bleibt nach dem Schließen stehen');
      if (G('missingStrings')().length) throw new Error('ohne Übersetzung: ' + G('missingStrings')().join(' | '));
    } finally { G('switchLang')('de'); }
  }
  if (JSON.stringify(S) !== vorher) throw new Error('die Vorschau hat den Spielstand verändert');
  // Beispiele, gerechnet wie das Spiel: von 0 auf 1, „statt“, schon da (eine teurere derselben Leiter), Kosten
  p.techs = {}; G('techModal')();
  const soll = { mathematik: 'Jeder Wald um deine Städte bringt 1 Wissenschaft.', schrift: 'Jede Bevölkerung bringt 2 statt 1 Wissenschaft.',
    gruene_revolution: 'Jedes Grasland um deine Städte bringt 2 statt 1 Nahrung und 1 Münze.', panzer: 'Macht kostet 3 statt 5 Münzen.' };
  for (const [k, t] of Object.entries(soll)) if (lesen(k) !== t) throw new Error(k + ': ' + vorschauText());
  p.techs.elektrizitaet = p.techs.panzer = true; G('techModal')();
  for (const k of ['mathematik', 'stahl']) if (lesen(k) !== 'Du hast schon etwas mindestens ebenso Gutes.') throw new Error(k + ': ' + vorschauText());
  if (lesen('elektrizitaet') !== 'Jeder Wald um deine Städte bringt 2 Wissenschaft.') throw new Error('erforscht: ' + vorschauText());   // was sie bringt
  // ein Ereignis, das den Wald lahmlegt, ändert daran nichts
  S.ev = { mode: 'easy' }; S.event = { k: 'waldbrand', round: S.round };
  if (G('tileYield')(S, pi, 'W')[0] !== 0 || lesen('elektrizitaet') !== 'Jeder Wald um deine Städte bringt 2 Wissenschaft.') throw new Error('mit Waldbränden: ' + vorschauText());
  S.ev = null; S.event = null;
  G('closeModal')();
  // Legephase und Fähigkeitswahl: das Reich gibt es noch nicht – keine Summen
  G('techModal')();
  G('bogenFenster')('Test', G('techBoardHTML')(S, pi, { plain: true }), { S, pi });
  G('vsZeigen')(karte('astronomie'));
  if ($('tinfo').querySelector('.ff-plus') || !vorschauText()) throw new Error('Legephase: mit Summe');
  G('closeModal')();
  // Kapitel 2: die Wissenschaftliche Methode ohne die Singularität, in Text und Bild
  lehrStart(2); lehrWeg('start2'); G('techModal')();
  G('vsZeigen')(karte('wiss_methode'));
  if (/Singularität/.test(vorschauText()) || $('tinfo').querySelectorAll('.fpop-buehne rect').length !== 4 || karte('singularitaet')) throw new Error('Kapitel 2: ' + vorschauText());
  G('closeModal')();
  console.log(`       ${n / 2} Technologien in zwei Sprachen`);
});
step('v120: Vorschau – mit der Maus nach kurzem Zeigen, weg beim Verlassen und Klicken; nach dem Klick still, bis die Maus fort war', () => {
  const S = griechenSpiel('basis'), p = S.players[S.cur];
  p.avail.mathematik = true; p.res.sci = 9;
  mitUhr(uhr => {
    G('techModal')();
    const a = karte('astronomie'), b = karte('schrift'), zwischen = () => $('ov-body').querySelector('.techgrid'), luecke = zwischen();
    zeiger('pointerover', a); uhr(150); if (vorschau()) throw new Error('zu früh');
    uhr(40); if (vorschau() !== 'astronomie') throw new Error('kommt nicht: ' + vorschau());
    // über die Lücke zur nächsten Karte: gleich die andere, ohne dass dazwischen etwas verschwindet
    zeiger('pointerover', luecke); uhr(40); if (vorschau() !== 'astronomie') throw new Error('flackert in der Lücke');
    zeiger('pointerover', b, { clientX: 90 }); uhr(1); if (vorschau() !== 'schrift') throw new Error('wechselt nicht: ' + vorschau());
    zeiger('pointerover', luecke); uhr(200); if (vorschau()) throw new Error('bleibt nach dem Verlassen');
    // rollen
    zeiger('pointerover', a); uhr(200); luecke.dispatchEvent(new window.Event('scroll')); if (vorschau()) throw new Error('bleibt beim Rollen');
    // klicken: weg, und über derselben Karte still – auch wenn sich darunter alles neu zeichnet
    const m = karte('mathematik'), knopf = m.querySelector('button');
    zeiger('pointerover', m); uhr(200); if (vorschau() !== 'mathematik') throw new Error('Mathematik: ' + vorschau());
    zeiger('pointerdown', knopf); if (vorschau()) throw new Error('bleibt beim Klicken');
    knopf.click();
    if (!p.techs.mathematik) throw new Error('der Klick forscht nicht');
    zeiger('pointerover', $('fpop')); zeiger('pointerover', karte('mathematik')); uhr(400); if (vorschau()) throw new Error('kommt gleich nach dem Klick wieder');
    zeiger('pointerover', zwischen(), { clientX: 120 }); zeiger('pointerover', karte('mathematik'), { clientX: 60 }); uhr(200);
    if (vorschau() !== 'mathematik') throw new Error('kommt nach dem Verlassen nicht wieder');
    // was sich nicht drücken lässt, behält sie beim Klicken
    zeiger('pointerdown', karte('mathematik')); if (vorschau() !== 'mathematik') throw new Error('erforschte Karte: weg beim Klicken');
    G('closeModal')();
  });
});
step('v120: Vorschau – auf dem iPad beim Halten; Loslassen forscht dann nicht, Tippen schon, Rollen zeigt nichts', () => {
  const S = griechenSpiel('basis'), p = S.players[S.cur], finger = { art: 'touch' };
  p.avail.mathematik = true; p.res.sci = 9;
  mitUhr(uhr => {
    G('techModal')();
    const knopf = () => karte('mathematik').querySelector('button');
    zeiger('pointerover', knopf(), finger); zeiger('pointerdown', knopf(), finger);
    uhr(300); if (vorschau()) throw new Error('zu früh');
    uhr(100); if (vorschau() !== 'mathematik') throw new Error('Halten: ' + vorschau());
    zeiger('pointermove', knopf(), { art: 'touch', clientX: 80 }); if (!vorschau()) throw new Error('weg beim Rutschen');
    const rollt = new window.Event('touchmove', { bubbles: true, cancelable: true }); knopf().dispatchEvent(rollt);
    const menue = zeiger('contextmenu', knopf(), finger);
    if (!rollt.defaultPrevented || !menue.defaultPrevented) throw new Error('beim Halten rollt es oder ein Menü geht auf');
    zeiger('pointerup', knopf(), finger); knopf().click();
    if (vorschau() || p.techs.mathematik) throw new Error('nach dem Loslassen: ' + vorschau() + ' / ' + p.techs.mathematik);
    // wegrutschen, bevor es ein Halten ist: rollen
    uhr(1000); zeiger('pointerdown', knopf(), finger); zeiger('pointermove', knopf(), { art: 'touch', clientX: 75 }); uhr(500);
    if (vorschau()) throw new Error('Rollen zeigt eine Vorschau');
    zeiger('pointercancel', knopf(), finger);
    // auch eine gesperrte Karte lässt sich halten
    const zu = $('ov-body').querySelector('.tk .tech.locked').parentElement;
    zeiger('pointerdown', zu, finger); uhr(400); if (vorschau() !== zu.dataset.tk) throw new Error('gesperrte Karte');
    zeiger('pointerup', zu, finger); uhr(1000);
    // Tippen wie immer
    zeiger('pointerdown', knopf(), finger); uhr(80); zeiger('pointerup', knopf(), finger); knopf().click();
    if (!p.techs.mathematik) throw new Error('Tippen forscht nicht mehr');
    G('closeModal')();
  });
  // die Zeilen unter „Fähigkeiten" und die Wahl einer kostenlosen Technologie haben sie auch
  const F = griechenSpiel('gratistech'), q = F.players[F.cur];
  G('abilSheet')(true);
  const zeile = $('sheet-body').querySelector('[data-act^="forschung:"]');
  if (!zeile || zeile.dataset.tk !== zeile.dataset.act.split(':')[1]) throw new Error('Freie Forschung ohne Vorschau');
  G('closeSheet')();
  G('addFreePick')(F, F.cur, { n: 1, why: 'Test' }); G('freePickModal')();
  if ($('ov-body').querySelectorAll('[data-tk]').length !== $('ov-body').querySelectorAll('[data-free]').length) throw new Error('kostenlose Technologie ohne Vorschau');
  q.freePicks = []; G('closeModal')();
});
step('v120: Nahrungsdefizit mit Massenmedien – das Nahrungsblatt bleibt offen, bis genug umgewandelt ist; alles andere wartet', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = S.players[pi], cap = G('capitalOf')(S, pi);
  p.techs.massenmedien = true; cap.pop = 40;
  G('beginTurn')(S); p.res.coins = 60;
  const fehlt = p.foodDeficit, n = Math.ceil(fehlt / G('FEED_COIN_RATE')), blatt = $('sheet'), gesperrt = () => window.document.body.classList.contains('blocked');
  G('humanTurnStart')();
  if (!fehlt || !blatt.classList.contains('open') || !blatt.classList.contains('zwang') || !gesperrt()) throw new Error('kein Blatt zu Zugbeginn');
  if (!$('sheet-body').textContent.includes(`Es fehlen ${fehlt}🌾 – erst decken.`)) throw new Error($('sheet-body').textContent);
  if (!/\.sheet\.zwang \.sheet-close,\.sheet\.zwang \.sheet-grip\{display:none\}/.test(fs.readFileSync(__dirname + '/css/style.css', 'utf8'))) throw new Error('✕ steht noch da');
  // ein Tipp auf die Karte führt zurück, das Zugende geht nicht
  G('closeSheet')(); G('tapHex')(cap.r, cap.c);
  if (!blatt.classList.contains('zwang') || $('sheet-body').querySelector('[data-label]')) throw new Error('die Karte öffnet ein anderes Blatt');
  const runde = S.round, wer = S.cur;
  $('a-end').onclick();
  if (S.cur !== wer || S.round !== runde || $('overlay').classList.contains('show')) throw new Error('Zug beendet');
  // der hervorgehobene Knopf deckt genau, was fehlt
  const vorn = $('sheet-body').querySelector('.opt.vorn');
  if (!vorn || +vorn.dataset.n !== n || vorn.querySelector('.cost').textContent !== `+${Math.min(n * G('FEED_COIN_RATE'), p.popFood)}🌾`) throw new Error('Vorschlag: ' + (vorn && vorn.outerHTML));
  if ($('sheet-body').querySelector('small, .sub')) throw new Error('noch Erklärungen im Blatt: ' + $('sheet-body').textContent);      // v122
  vorn.onclick();
  if (p.foodDeficit || p.res.coins !== 60 - n || blatt.classList.contains('zwang') || gesperrt()) throw new Error(`danach fehlt ${p.foodDeficit}, Münzen ${p.res.coins}`);
  G('closeSheet')(); G('tapHex')(cap.r, cap.c);
  if (!$('sheet-body').querySelector('[data-label="Bevölkerungswachstum"]')) throw new Error('danach geht es nicht weiter');
  G('closeSheet')();
  // zwei Quellen, von denen nur eine allein reicht: nur sie ist hervorgehoben; reicht keine, beide
  p.techs.gentechnik = true; G('beginTurn')(S);
  const vornBei = (coins, sci) => { p.res.coins = coins; p.res.sci = sci; G('foodSheet')(); return [...$('sheet-body').querySelectorAll('.opt.vorn')].map(b => b.dataset.k + b.dataset.n).join(); };
  const f2 = p.foodDeficit, n2 = Math.ceil(f2 / G('FEED_COIN_RATE'));
  if (vornBei(60, 5) !== 'coins' + n2 || vornBei(2, 5) !== 'coins2,sci5') throw new Error('hervorgehoben: ' + vornBei(60, 5) + ' / ' + vornBei(2, 5));
  delete p.techs.gentechnik;
  // im nächsten Zug ist davon nichts zurückzunehmen
  G('beginTurn')(S); p.res.coins = 60; G('foodSheet')();
  if ($('sheet-body').querySelector('[data-back]')) throw new Error('im nächsten Zug lässt sich etwas zurücknehmen');
  // Massenmedien mitten im Zug erforscht: gleich danach das Nahrungsblatt
  delete p.techs.massenmedien; G('beginTurn')(S); p.res = { sci: 99, food: 0, coins: 60 }; p.avail.massenmedien = true;
  G('closeSheet')(); G('techModal')();
  $('ov-body').querySelector('[data-tech="massenmedien"]').onclick();
  if ($('overlay').classList.contains('show') || !blatt.classList.contains('zwang')) throw new Error('nach dem Forschen kein Nahrungsblatt');
  p.foodDeficit = 0; G('closeSheet')();
  console.log(`       ${fehlt} 🌾 fehlen → ${n} Münzen · Karte, Leiste und Zugende gesperrt, danach frei`);
});
step('v120: Atomschlag – der Blitz der Technologie auch auf der Karte, über Feld und Umland; bei „Keine" eine Meldung', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = S.players[pi], cap = G('capitalOf')(S, pi), feind = S.players.findIndex((q, i) => i !== pi);
  p.techs.atomwaffen = true;
  const [r, c] = G('within')(cap.r, cap.c, 3).find(([a, b]) => G('isLand')(S, a, b) && !G('cityAt')(S, a, b));
  const zuenden = () => { G('tapHex')(r, c); $('sheet-body').querySelector('[data-label="Atomschlag auf dieses Feld"]').onclick(); };
  const armeen = () => { S.armies = [{ id: 7101, owner: feind, r, c, mp: 0, born: 0 }]; p.nuked = false; };
  armeen(); $('toast').classList.remove('show');
  mitAnimation(100000, () => mitUhr(uhr => {
    zuenden();
    const g = $('map').querySelector('.atom'), blitz = g && g.querySelector('.atom-blitz'), [x, y] = G('hexCenter')(r, c, G('HEX'));
    if (!blitz || +blitz.getAttribute('cx') !== x || +blitz.getAttribute('cy') !== y || +blitz.getAttribute('r') < 2.7 * G('HEX')) throw new Error('kein Blitz über dem Umland');
    if (S.armies.length || g.querySelectorAll('.atom-weg').length !== 1) throw new Error('die zerstörte Armee vergeht nicht');
    if ($('sheet').classList.contains('open') || $('toast').classList.contains('show')) throw new Error('Blatt oder Meldung liegt darüber');
    uhr(3000); if ($('map').querySelector('.atom')) throw new Error('bleibt stehen');
  }));
  armeen();
  zuenden();
  if ($('map').querySelector('.atom') || $('toast').textContent !== 'Atomschlag ausgeführt') throw new Error('bei „Keine": ' + $('toast').textContent);
  G('closeSheet')();
});

/* ====================================================================== v122
   Anweisungen des Autors: Aus seiner Liste entbehrlicher Texte gehen die Nummern 1–25, 27 und 28, kürzer werden 30, 31,
   33, 34 und 35; Grenzen nebeneinander, etwas breiter und nach innen auslaufend; Popups nach einer Forschung in der
   Farbe des Reichs; eine angewählte Armee lässt sich abwählen; Restbewegung reicht für ein Nachbarfeld; die
   Wissenschaft oben rechts öffnet den Bogen. */
step('v122: Grenzen – berühren sich zwei Reiche, stehen beide nebeneinander, jede ganz auf ihrer Seite', () => {
  const S = zweiMenschen(), HEX = G('HEX'), W = Math.sqrt(3) / 2 * HEX;
  S.map.rows = S.map.rows.map(z => z.replace(/./g, 'G'));
  const stadt = (id, owner, r, c) => ({ id, owner, r, c, pop: 1, cap: true, grown: 0, born: 0 });
  S.cities = [stadt(9991, 0, 5, 5), stadt(9992, 1, 5, 8)]; S.armies = [];      // Abstand 3; dazu ein einzelnes Feld jenseits des anderen Gebiets
  S.bought = { 0: [G('within')(5, 8, 2).find(([r, c]) => G('hexDistance')(r, c, 5, 8) === 2 && G('hexDistance')(r, c, 5, 5) > 3).join(',')] };
  G('redraw')();
  const reich = [0, 1].map(i => [...G('controlledTiles')(S, i)].concat(S.cities.filter(c => c.owner === i).map(c => c.r + ',' + c.c)));
  const mitte = k => G('hexCenter')(...k.split(',').map(Number), HEX);
  const imFeld = ([x, y], k) => { const [mx, my] = mitte(k), dx = Math.abs(x - mx), dy = Math.abs(y - my); return dx <= W + 0.2 && dx / Math.sqrt(3) + dy <= HEX + 0.2; };
  const halb = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nah = (a, b, d = 0.2) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= d;
  let n = 0;
  for (const i of [0, 1]) {
    const lagen = grenzLagen(i), farbe = G('civOf')(S.players[i]).color;
    if (lagen.length !== G('GRENZE_LAGEN') + 1 || lagen.some(l => l.getAttribute('fill') !== farbe)) throw new Error('Lagen oder Farbe: ' + lagen.length);
    if (+lagen[0].getAttribute('fill-opacity') !== 1 || lagen.slice(1).some(l => +l.getAttribute('fill-opacity') > 0.1)) throw new Error('außen nicht voll oder innen nicht hauchdünn');
    lagen.forEach((_, lage) => grenzStuecke(i, lage).forEach(ecken => {
      n++;
      if (ecken.length !== 4 || !reich[i].some(k => ecken.every(e => imFeld(e, k)))) throw new Error(`Reich ${i}, Lage ${lage}: ${ecken.join(' ')} liegt nicht in einem eigenen Feld`);
    }));
    // ringsum geschlossen: jedes Ende setzt ein anderes Stück fort, außen wie innen – keine Lücke in den Ecken
    lagen.forEach((_, lage) => {
      const enden = grenzStuecke(i, lage).flatMap(([p, q, r, s]) => [[p, s], [q, r]]);
      const lose = enden.filter((e, j) => !enden.some((f, l) => l !== j && nah(e[0], f[0], 0.3) && nah(e[1], f[1], 0.3)));
      if (enden.length < 20 || lose.length) throw new Error(`Reich ${i}, Lage ${lage}: ${lose.length} von ${enden.length} Enden offen`);
    });
  }
  // jede gemeinsame Kante: ein Stück von beiden, vom Rand GRENZE_FEST breit in voller Farbe zur eigenen Feldmitte hin
  let kanten = 0;
  for (const a of reich[0]) for (const b of reich[1]) {
    const [ma, mb] = [mitte(a), mitte(b)];
    if (!nah(ma, mb, 2 * W + 0.1)) continue;
    kanten++;
    for (const [i, m] of [[0, ma], [1, mb]]) {
      const kante = halb(ma, mb), f = G('GRENZE_FEST') / W, innen = [kante[0] + (m[0] - kante[0]) * f, kante[1] + (m[1] - kante[1]) * f];
      if (!grenzStuecke(i).some(([p, q, r, s]) => nah(halb(p, q), kante) && nah(halb(r, s), innen, 6) && Math.abs((innen[0] - kante[0]) * (r[0] - innen[0]) + (innen[1] - kante[1]) * (r[1] - innen[1])) < 1.5))
        throw new Error(`Kante ${a} | ${b}: nichts von Reich ${i}`);
    }
  }
  if (kanten < 3 || !reich[0].includes(S.bought[0][0])) throw new Error('nur ' + kanten + ' gemeinsame Kanten');
  if (!(G('GRENZE_FEST') > 1.75 && G('GRENZE_TIEF') < W - 9)) throw new Error('zu schmal oder bis unter die Stadtscheibe');   // bis v121: 3,5 mitten auf der Kante
  if ($('map').querySelector('line[stroke-width="3.5"]')) throw new Error('die alte Grenze steht noch da');
  console.log(`       ${kanten} gemeinsame Kanten, ${n} Trapeze, jedes im eigenen Feld`);
});
step('v122: ein Tipp auf die angewählte Armee wählt sie wieder ab – beim Ziehen und bei offenem Blatt; auch in einer Stadt', () => {
  const S = griechenSpiel('basis'), pi = S.cur, cap = G('capitalOf')(S, pi);
  const [r, c] = G('neighbors')(cap.r, cap.c).find(([a, b]) => G('isLand')(S, a, b) && !G('cityAt')(S, a, b));
  const a = { id: 7201, owner: pi, r, c, mp: 3, born: 0 }; S.armies = [a]; G('redraw')();
  const ring = () => $('map').querySelectorAll('polygon[stroke="#ffffff"]').length, ziele = () => $('map').querySelectorAll('polygon[stroke-dasharray="5 4"]').length;
  const offen = () => $('sheet').classList.contains('open'), waehlen = () => $('sheet-body').querySelector('[data-label="Armee bewegen"]').onclick();
  const meldung = () => $('toast').classList.contains('show') ? $('toast').textContent : '';
  $('toast').classList.remove('show');
  // das Blatt: auf, wieder zu, wieder auf
  G('tapHex')(r, c); if (!offen() || ring() !== 1) throw new Error('erster Tipp: kein Blatt');
  G('tapHex')(r, c); if (offen() || ring() || G('ui').sel) throw new Error('zweiter Tipp: noch angewählt');
  G('tapHex')(r, c); if (!offen()) throw new Error('dritter Tipp: kein Blatt');
  // zum Ziehen angewählt: dieselbe Armee antippen wählt ab – ohne Meldung, ohne Blatt, sie steht, wo sie stand
  waehlen(); if (offen() || G('ui').army !== a || !ziele() || meldung()) throw new Error('nicht angewählt oder Meldung: ' + meldung());
  G('tapHex')(r, c);
  if (G('ui').army || ziele() || ring() || offen() || meldung() || a.r !== r || a.c !== c || a.mp !== 3) throw new Error('nicht abgewählt: ' + meldung());
  // ein anderes Feld zieht wie immer; danach öffnet der erste Tipp ihr Blatt
  G('tapHex')(r, c); waehlen();
  const [zr, zc] = [...G('armyReach')(S, a).keys()][0].split(',').map(Number);
  G('tapHex')(zr, zc); if (a.r !== zr || a.c !== zc || G('ui').army) throw new Error('zieht nicht mehr');
  G('tapHex')(zr, zc); if (!offen()) throw new Error('nach dem Zug kein Blatt');
  // ein anderes Blatt zählt nicht als ihres
  $('a-power').onclick(); G('tapHex')(zr, zc); if (!offen() || !$('sheet-body').querySelector('[data-label="Armee bewegen"]')) throw new Error('nach „Macht" kein Armeeblatt');
  G('closeSheet')();
  // in der Stadt: abwählen, der nächste Tipp öffnet das Stadtblatt
  S.armies = [{ id: 7202, owner: pi, r: cap.r, c: cap.c, mp: 3, born: S.round }];
  G('tapHex')(cap.r, cap.c); waehlen(); G('tapHex')(cap.r, cap.c);
  if (G('ui').army || offen() || ziele()) throw new Error('in der Stadt nicht abgewählt');
  G('tapHex')(cap.r, cap.c); if (!$('sheet-body').querySelector('[data-label="Bevölkerungswachstum"]')) throw new Error('kein Stadtblatt');
  G('closeSheet')(); S.armies = [];
});
step('v122: Restbewegung – mit 0,1 Bewegung sind alle Nachbarfelder Ziele, der Zug dorthin braucht sie auf', () => {
  const S = griechenSpiel('basis'), pi = S.cur, cap = G('capitalOf')(S, pi);
  S.map.rows = S.map.rows.map(z => z.replace(/./g, 'G'));
  const [r, c] = G('within')(cap.r, cap.c, 4).find(([a, b]) => G('neighbors')(a, b).every(([x, y]) => G('terrainAt')(S, x, y) && !G('cityAt')(S, x, y)) && !G('cityAt')(S, a, b));
  const a = { id: 7203, owner: pi, r, c, mp: 0.1, born: 0 }; S.armies = [a]; G('redraw')();
  const ziele = () => $('map').querySelectorAll('polygon[stroke-dasharray="5 4"]').length;
  G('tapHex')(r, c); const text = $('sheet-body').querySelector('.sub').textContent; $('sheet-body').querySelector('[data-label="Armee bewegen"]').onclick();
  if (!/Bewegung 0,1$/.test(text) || ziele() !== 6) throw new Error(`${text}: ${ziele()} Ziele`);
  const [zr, zc] = G('neighbors')(r, c)[0];
  G('tapHex')(zr, zc); G('tapHex')(zr, zc);
  const knopf = $('sheet-body').querySelector('[data-label="Armee bewegen"]');
  if (a.r !== zr || a.c !== zc || a.mp !== 0 || !knopf.disabled) throw new Error(`steht auf ${a.r}/${a.c} mit ${a.mp}`);
  G('closeSheet')(); S.armies = [];
});
step('v122: die Wissenschaft oben rechts öffnet den Technologiebogen – wann immer „Forschen" es tut', () => {
  const S = griechenSpiel('basis'), offen = () => $('overlay').classList.contains('show') && $('overlay').classList.contains('tisch');
  const k = $('hud-tech');
  if (k.tagName !== 'BUTTON' || !k.contains($('hud-sci'))) throw new Error('kein Knopf um die Wissenschaft');
  k.onclick(); if (!offen() || !$('ov-body').querySelector('.tech-layout')) throw new Error('kein Bogen');
  G('closeModal')();
  // nicht im Zug eines anderen und nicht, solange etwas gesperrt ist
  $('a-tech').disabled = true; k.onclick(); $('a-tech').disabled = false; if (offen()) throw new Error('trotz gesperrtem „Forschen"');
  window.document.body.classList.add('blocked'); k.onclick(); window.document.body.classList.remove('blocked'); if (offen()) throw new Error('während eines Nachspiels');
  const pi = S.cur; zugEnde();
  if (S.cur !== pi) { k.onclick(); if (offen()) throw new Error('im Zug eines Bots'); let n = 0; while (G('ui').botLock && n++ < 10) $('bot-next').onclick(); }
});
step('v122: das Popup einer Forschung trägt die Farbe des Reichs – jedes Reich, auch die Erklärung im Ersten Spiel; die Vorschau nicht', () => {
  mitAnimation(100000, () => mitUhr(uhr => {
    const S = griechenSpiel('basis'), karte = $('fpop').querySelector('.fpop-karte'), gesehen = [];
    S.players.forEach((p, i) => {
      const A = Object.assign({}, S, G('animSnap')(S)); p.techs.schrift = true; const B = Object.assign({}, S, G('animSnap')(S));
      G('forschZeigen')(i, 'schrift', A, B);
      const farbe = G('civOf')(p).color, hauch = G('farbHauch')('#f5efdf', farbe, G('REICH_HAUCH'));
      if (!karte.classList.contains('reich') || karte.style.getPropertyValue('--reich') !== farbe || karte.style.getPropertyValue('--hauch') !== hauch) throw new Error(G('civOf')(p).n + ': ' + karte.getAttribute('style'));
      gesehen.push(hauch); uhr(5000);
    });
    if (new Set(gesehen).size !== S.players.length) throw new Error('gleiche Farben: ' + gesehen.join());
    const css = fs.readFileSync(__dirname + '/css/style.css', 'utf8');
    if (!/\.fpop-karte\.reich,\.lpop-karte\.reich\{border:3px solid var\(--reich\);background:var\(--hauch\)\}/.test(css) || !css.includes('--paper:#f5efdf')) throw new Error('Stil fehlt');
    G('techModal')(); G('vsZeigen')($('ov-body').querySelector('[data-tk="mathematik"]'));
    if ($('tinfo').hidden || $('tinfo').querySelector('.fpop-karte').classList.contains('reich')) throw new Error('die Vorschau ist auch gefärbt');
    G('vsWeg')(); G('closeModal')();
  }));
  // Erstes Spiel, Kapitel 2: erst die Erklärung des Kapitels (ohne Farbe), dann die der Technologie (in deiner)
  lehrStart(2);
  const farbig = () => $('lpop').querySelector('.lpop-karte').classList.contains('reich');
  if ($('lpop').hidden || farbig()) throw new Error('Kapitelanfang: ' + farbig());
  lehrWeg('start2'); lehrForsche('keramik');
  if ($('lpop').hidden || !farbig() || $('lpop').querySelector('.lpop-karte').style.getPropertyValue('--reich') !== G('civOf')(G('P')(G('S'))).color) throw new Error('Erklärung der Technologie nicht gefärbt');
  lehrWeg('tech:keramik'); G('closeModal')();
});
/* Die Texte: geprüft wird, was dasteht – alles, nicht nur, dass etwas fehlt. */
step('v122: weniger Text – Feld, Stadt, Fähigkeiten, Bogen, Straße und Auswahl', () => {
  const S = griechenSpiel('basis'), pi = S.cur, p = G('P')(S), cap = G('capitalOf')(S, pi), t = $('toast');
  const zeilen = () => [...$('sheet-body').querySelectorAll('.opt')].map(b => [b.dataset.label, b.querySelector('small') ? b.querySelector('small').textContent : '', b.querySelector('.cost').textContent].join('|'));
  const soll = (was, ist, wert) => { if (ist !== wert) throw new Error(`${was}: „${ist}" statt „${wert}"`); };
  S.map.rows = S.map.rows.map(z => z.replace(/./g, 'G'));
  p.techs = { dampfmaschine: true, sklaverei: true, rad: true }; p.res = { sci: 4, food: 30, coins: 5 }; cap.pop = 3; cap.born = 0; S.armies = [];
  t.classList.remove('show'); const still = was => { if (t.classList.contains('show')) throw new Error(was + ' meldet: ' + t.textContent); };
  // Stadt (10, 24, 30)
  G('tapHex')(cap.r, cap.c);
  soll('Stadt', $('sheet-body').querySelector('.sub').textContent, '🛡️ ' + G('defenseValue')(S, cap));
  soll('Stadtknöpfe', zeilen().join(' / '), 'Kostenlos wachsen|| / Bevölkerungswachstum||3🌾 3🪙 / Armee bauen||5🪙 / Bevölkerung opfern||+5🪙');
  $('sheet-body').querySelector('[data-label="Armee bauen"]').onclick();
  soll('Armee in der Stadt', zeilen().pop(), 'Armee bewegen||Bewegung 3');
  S.armies = []; p.res.coins = 40;
  // Gründungsmodus und Straße: keine Meldung (14, 18)
  G('closeSheet')(); $('a-found').onclick(); still('Gründungsmodus'); $('a-found').onclick();
  const [r, c] = G('neighbors')(cap.r, cap.c)[0];
  G('tapHex')(r, c); $('sheet-body').querySelector('[data-label="Straße bauen"]').onclick(); still('Straße');
  if (G('roadLevel')(S, r, c) !== 1) throw new Error('keine Straße gebaut');
  // Fähigkeiten: keine Überschriften über den Knöpfen, Meldung nur, wenn nicht alle wachsen konnten (11, 14, 34)
  $('a-abil').onclick();
  if ($('sheet-body').querySelector('.abil-h')) throw new Error('Überschrift: ' + $('sheet-body').querySelector('.abil-h').textContent);
  $('sheet-body').querySelector('[data-act="wachsen:gratis"]').onclick(); still('Alle Städte wachsen');
  if (cap.pop !== 4) throw new Error('nicht gewachsen');
  cap.pop = 60; cap.grown = 0; cap.freeUsed = 0; $('a-abil').onclick();
  soll('Nahrungsgrenze', $('sheet-body').querySelector('[data-act="wachsen:bezahlt"] small').textContent, 'Zu wenig Nahrungseinkommen.');
  // eine kostenlose Technologie: ihre Liste mit Überschrift steht unter den Knöpfen, die Zahl einmal (8)
  cap.pop = 3; G('addFreePick')(S, pi, { n: 2, why: 'Oxford' }); $('a-abil').onclick();
  const reihe = [...$('sheet-body').querySelectorAll('.opt, .abil-h')].map(e => e.className === 'abil-h' ? e.textContent : e.dataset.act.split(':')[0]).filter((x, i, l) => x !== l[i - 1]);
  soll('Reihenfolge', reihe.join(), 'wachsen,opfern,Kostenlose Technologie,wunder');
  soll('Rest', $('sheet-body').querySelector('.abil-h + .abil-note').textContent, 'Oxford · 2 gratis');
  G('closeSheet')(); G('freePickModal')();
  soll('Fenster', $('ov-title').textContent + '|' + $('ov-body').querySelector('.sub').textContent, 'Oxford|2 gratis');
  if ($('ov-body').querySelector('.tech .c')) throw new Error('„gratis" steht auf jeder Karte');
  p.freePicks = []; G('closeModal')();
  // Bogen (28, 31): der Titel ist, was sich ausgeben lässt – mit den Münzen
  G('techModal')(); soll('Bogen', $('ov-title').textContent, G('available')(S, pi, 'sci') + ' Wissenschaft insgesamt');
  if (!(G('available')(S, pi, 'sci') > p.res.sci) || $('ov-body').querySelector('.owner-legend, .tech-main > .sub')) throw new Error('Bogen: Münzen nicht mitgezählt oder Legende');
  G('closeModal')();
});
step('v122: weniger Text – Welt, Weltwunder, Nahrung, Blatt eines Bots, Legen zu zweit am Gerät, Fenster ohne Titel', () => {
  const soll = (was, ist, wert) => { if (ist !== wert) throw new Error(`${was}: „${ist}" statt „${wert}"`); };
  // Welt ohne Ereignisse und Weltwunder: nur die Reiche, bei Bots steht rechts nichts (1, 3, 13)
  let S = griechenSpiel('basis');
  $('hud-civ').onclick();
  soll('Welt', [...$('ov-body').children].map(e => e.className).join(), 'civ-list');
  soll('Fähigkeiten', [...$('ov-body').querySelectorAll('.civ-a')].map(e => e.textContent ? 1 : 0).sort().join(), '0,0,0,1');
  G('closeModal')();
  // Nahrung ohne Gentechnik und Massenmedien: nur die Rechnung (4)
  G('foodSheet')(); soll('Nahrung', [...$('sheet-body').children].map(e => e.className || e.tagName).join(), 'H3,foodcalc');
  // … mit beiden: nur Knöpfe darunter (5, 6, 19)
  let p = G('P')(S); p.techs.massenmedien = p.techs.gentechnik = true; G('capitalOf')(S, S.cur).pop = 20; G('beginTurn')(S); p.res = { sci: 0, food: 0, coins: 9 };
  G('foodSheet')(); soll('Nahrung mit Quellen', [...new Set([...$('sheet-body').children].slice(2).map(e => e.tagName))].join(), 'BUTTON');
  if ($('sheet-body').querySelector('small, .sub')) throw new Error('Nahrung: ' + $('sheet-body').textContent);
  // Blatt eines Bots: weder Runde noch der Name vor jeder Zeile (16)
  p.techs = {}; G('capitalOf')(S, S.cur).pop = 1; p.foodDeficit = 0; G('closeSheet')(); zugEnde();
  const b = S.players[S.cur], name = G('civOf')(b).n;
  if (!G('ui').botLock) throw new Error('kein Blatt eines Bots');
  soll('Kopf', $('sheet-body').querySelector('.bot-head').textContent, name + ' (Bot)Weiter');
  if ([...$('sheet-body').querySelectorAll('.logline, .lsum')].some(e => e.textContent.startsWith(name))) throw new Error('Name vor einer Zeile: ' + $('sheet-body').textContent.slice(0, 200));
  if (!S.log.some(l => l.m.startsWith(name + ':'))) throw new Error('das Protokoll selbst nennt das Reich nicht mehr');
  let n = 0; while (G('ui').botLock && n++ < 10) $('bot-next').onclick();
  // Welt mit beidem (2, 12, 23), Weltwunder bauen (7)
  SET('S', G('newGame')({ seed: 5, events: true, eventMode: 'easy', wonders: true, players: [{ civ: 'england', kind: 'human' }, { civ: 'russland', kind: 'human' }] }));
  G('startGameScreen')(); S = G('S'); p = G('P')(S); S.event = { k: null, round: S.round }; p.res.coins = 50;
  const welt = () => { $('hud-civ').onclick(); const x = [...$('ov-body').children].slice(1).map(e => e.className === 'karten' ? 'Karten ' + [...new Set([...e.querySelectorAll('.c')].map(k => k.textContent))].join() : e.textContent); G('closeModal')(); return x.join(' / '); };
  soll('Welt', welt(), 'Kein Ereignis in dieser Runde / Nächstes Wunder: 10🪙 / Karten 1 / Karten 2 / Karten 3');
  const cap = G('capitalOf')(S, S.cur);
  G('wonderSheet')(cap); soll('Weltwunder bauen', [...new Set([...$('sheet-body').children].map(e => e.tagName))].join(), 'H3,BUTTON'); G('closeSheet')();
  const w = G('poolOf')(S, 1)[0]; G('buildWonder')(S, S.cur, cap, w); p.freePicks = [];
  if (!welt().startsWith(`Kein Ereignis in dieser Runde / Nächstes Wunder: 20🪙 / ${G('WONDER_BY_KEY')[w].n} / Karten 1`)) throw new Error('eigenes Wunder: ' + welt());
  // Übergabe des Geräts vor dem Legen (35)
  $('m-new').onclick(); $('setup-mode').querySelector('[data-mode=duell]').onclick();
  for (const id of ['setup-events', 'setup-wonders']) { $(id).checked = false; $(id).onchange(); }
  [0, 1].forEach(i => $('setup-list').children[i].querySelector('[data-kind="human"]').onclick());
  $('setup-go').onclick(); if (!$('screen-place').classList.contains('show')) while ($('screen-draft').classList.contains('show')) $('dr-pool').querySelector('[data-ab]').onclick();
  const c = G('seatCiv')(G('placeSeatNow')());
  soll('Übergabe', $('ov-title').textContent + '|' + $('ov-body').textContent, `${G('SYM')[c.sym]} ${c.n}|Plättchen ansehen`);
  $('pl-gate').onclick(); $('pl-world').onclick();
  soll('Welt vor dem Legen', [...$('ov-body').children].map(e => e.className).join(), 'civ-list'); G('closeModal')();
  // Fenster und Bildschirme, die man eben geöffnet hat, sagen es nicht noch einmal (25)
  const kopf = () => $('ov-title').textContent + '|' + ($('overlay').classList.contains('ohne-titel') ? 'ohne Strich' : 'mit Strich');
  frischesSpiel(); $('g-menu').onclick(); soll('Spielmenü', kopf(), '|ohne Strich');
  $('mm-log').onclick(); soll('Protokoll', kopf(), 'Protokoll|mit Strich'); G('closeModal')();
  if ($('screen-setup').querySelector('.bar h2')) throw new Error('der Aufbau hat noch einen Titel');
});

/* ====================================================================== v123
   Anweisungen des Autors: gezeichnete Zeichen statt der Emojis für Wissenschaft, Nahrung und Münzen, die Macht oben
   rechts als Knopf, „Rückgängig" im Tutorial und die fünf Fenster vor Kapitel 3. (Die ausgegrauten, aber spielbaren
   Kapitel prüfen die Schritte zu v120 und v118 oben.) */
step('v123: keine Emojis mehr für Wissenschaft, Nahrung und Münzen – überall die Zeichen aus dem Gründungsmodus', () => {
  const seite = fs.readFileSync(__dirname + '/index.html', 'utf8');
  const dateien = ['index.html', 'css/style.css'].concat([...seite.matchAll(/<script src="([^"]+)">/g)].map(m => m[1]));
  const noch = dateien.filter(f => ZEICHEN.some(z => fs.readFileSync(__dirname + '/' + f, 'utf8').includes(z)));
  if (dateien.length < 30 || noch.length) throw new Error('noch Emojis in ' + noch.join(', '));
  // dieselbe Form wie auf der Karte, je einmal im Dokument; jeder Verweis findet sein Zeichen
  const formen = i => [...window.document.getElementById('zeichen-' + i).querySelectorAll('path')].map(e => e.getAttribute('d'));
  [0, 1, 2].forEach(i => { if (formen(i)[0] !== G('YIELD_FORM')[i].d) throw new Error('Zeichen ' + i + ' ist nicht das der Karte'); });
  frischesSpiel();
  const S = G('S'), pi = S.cur, cap = G('capitalOf')(S, pi);
  S.players[pi].res = { sci: 30, food: 30, coins: 60 }; G('redraw')();
  const verweise = () => [...window.document.querySelectorAll('svg.y')].map(z => {
    const ziel = z.querySelector('use').getAttribute('href');
    if (!window.document.querySelector(ziel) || ziel !== '#zeichen-' + z.dataset.y || !z.getAttribute('aria-label')) throw new Error('Verweis ' + z.outerHTML);
    return +z.dataset.y;
  });
  if (JSON.stringify([...$('screen-game').querySelectorAll('.hud-res .y')].map(z => +z.dataset.y)) !== '[0,1,2]') throw new Error('Kopfzeile: ' + $('screen-game').querySelector('.hud-res').textContent);
  let zahl = 0;
  for (const auf of [() => G('techModal')(), () => G('worldModal')(), () => G('rulesModal')(), () => G('tapHex')(cap.r, cap.c), () => G('powerSheet')(), () => G('foodSheet')(), () => G('abilSheet')()]) { auf(); zahl += verweise().length; G('closeModal')(); }
  G('closeSheet')();
  if (zahl < 60) throw new Error('nur ' + zahl + ' Zeichen gesehen');
  // auf Englisch heißen sie anders
  G('switchLang')('en');
  try { if (!/aria-label="Science"/.test(G('yIcon')(0)) || !/aria-label="Food"/.test(G('yIcon')(1)) || !/aria-label="Coins"/.test(G('yIcon')(2))) throw new Error('Name auf Englisch: ' + G('yIcon')(0)); }
  finally { G('switchLang')('de'); }
  console.log(`       ${dateien.length} Dateien ohne Emoji · ${zahl} Zeichen auf sieben Ansichten`);
});
step('v123: die Macht oben rechts öffnet ihr Blatt – wann immer „Macht" es tut; der Technologiebogen heißt „X total research"', () => {
  frischesSpiel();
  const S = G('S'), k = $('hud-macht'), offen = () => $('sheet').classList.contains('open') && !!$('sheet-body').querySelector('.sheet-now');
  G('closeSheet')();
  if (k.tagName !== 'BUTTON' || !k.contains($('hud-power'))) throw new Error('kein Knopf um die Macht');
  k.onclick(); if (!offen() || !G('ui').powerView) throw new Error('kein Blatt');
  G('closeSheet')();
  $('a-power').disabled = true; k.onclick(); $('a-power').disabled = false; if (offen()) throw new Error('trotz gesperrtem „Macht"');
  window.document.body.classList.add('blocked'); k.onclick(); window.document.body.classList.remove('blocked'); if (offen()) throw new Error('während eines Nachspiels');
  const pi = S.cur; zugEnde();
  if (S.cur !== pi) { k.onclick(); if (offen()) throw new Error('im Zug eines Bots'); let n = 0; while (G('ui').botLock && n++ < 10) $('bot-next').onclick(); }
  G('closeSheet')(); G('switchLang')('en');
  try {
    $('hud-tech').onclick();
    if ($('ov-title').textContent !== G('available')(S, S.cur, 'sci') + ' total research') throw new Error('Titel: ' + $('ov-title').textContent);
  } finally { G('closeModal')(); G('switchLang')('de'); }
});
/* „Rückgängig" (js/ui/lehrgang.js). Der Kern: vor jeder Aktion den Stand merken, danach Schritt für Schritt zurück – jeder
   Stand muss genau der von damals sein (ohne die Liste gezeigter Erklärungen) –, dann dasselbe noch einmal vorwärts: gleiche
   Würfel, gleicher Zug der KI. */
step('v123: Rückgängig – nur im Tutorial: der Pfeil links neben der Weltbevölkerung, Hinweis beim ersten Mal, das Blatt zeigt gleich den alten Stand', () => {
  const b = $('hud-undo'), offen = () => $('sheet').classList.contains('open');
  frischesSpiel();
  if (!b.hidden) throw new Error('auch im gewöhnlichen Spiel');
  if (b.nextElementSibling !== $('hud-pop') || b.textContent.trim() || b.title || !b.querySelector('svg path') || b.getAttribute('aria-label') !== 'Rückgängig') throw new Error('Knopf: ' + b.outerHTML);
  G('prefs').zurueck = false;
  let S = lehrStart(2);
  lehrWeg('start2');
  if (b.hidden || !b.disabled) throw new Error('vor der ersten Aktion: ' + [b.hidden, b.disabled]);
  const pi = S.cur, cap = G('capitalOf')(S, pi);
  S.players[pi].res = { sci: 5, food: 9, coins: 20 }; G('redraw')(); G('tapHex')(cap.r, cap.c);
  if (lehrOffen()) lehrWeg(lehrOffen());
  const preis = () => $('sheet-body').querySelector('[data-label="Bevölkerungswachstum"] .cost').textContent, davor = preis(), pop = cap.pop;
  const wachsen = () => $('sheet-body').querySelector('[data-label="Bevölkerungswachstum"]').onclick();
  wachsen();
  if (cap.pop !== pop + 1 || b.disabled) throw new Error('nach dem Wachsen gesperrt');
  b.onclick();
  if (lehrOffen() !== 'zurueck' || lehrText() !== 'Rückgängig machen geht nur im Tutorial.' || G('S').cities[0].pop !== pop + 1) throw new Error('Hinweis: ' + lehrOffen() + ' ' + lehrText());
  lehrWeg('zurueck');
  S = G('S');
  const jetzt = G('capitalOf')(S, pi);
  if (jetzt.pop !== pop || S.players[pi].res.food !== 9 || S.players[pi].res.coins !== 20 || !b.disabled) throw new Error('nicht zurück: ' + jetzt.pop + ' ' + JSON.stringify(S.players[pi].res));
  if (!offen() || preis() !== davor) throw new Error('Blatt: ' + offen() + ' ' + (offen() && preis()) + ' statt ' + davor);
  if (!JSON.parse(window.localStorage.getItem('hochciv.prefs')).zurueck) throw new Error('Hinweis nicht gemerkt');
  if (JSON.parse(window.localStorage.getItem('hochciv.save')).cities[0].pop !== pop) throw new Error('nicht gespeichert');
  wachsen(); b.onclick();
  if (lehrOffen() || G('capitalOf')(G('S'), pi).pop !== pop) throw new Error('beim zweiten Mal: ' + lehrOffen());
  // danach fragt „Zug beenden" wieder nach, und der Bogen kennt nur die Zeitalter, die es dann gibt
  wachsen(); $('a-end').onclick(); $('end-back').onclick();
  if (!G('ui').confirmedEnd) throw new Error('„Zug beenden" hat nicht gefragt');
  b.onclick();
  if (G('ui').confirmedEnd) throw new Error('fragt danach nicht wieder');
  S = G('S'); const t = G('researchable')(S, pi).find(t => t.age === 0);
  G('techModal')(); G('doResearch')(S, pi, t.k); G('redraw')(); G('techModal')(); G('closeModal')();
  const alter = () => G('bogenAlter')(G('S').players[pi]).sort().join(), gemerkt = () => [...G('ui').bogen[pi]].sort().join();
  const mit = gemerkt(); b.onclick(); while (lehrOffen()) $('lpop-ok').onclick();
  if (mit === alter() || gemerkt() !== alter()) throw new Error('Bogen: ' + gemerkt() + ' statt ' + alter());
  // eine misslungene Aktion zählt nicht, und eine neue Partie beginnt leer
  G('S').players[pi].res = { sci: 0, food: 0, coins: 0 };
  if (typeof G('growCity')(G('S'), pi, G('capitalOf')(G('S'), pi), 'paid') !== 'string' || !b.disabled || (G('ui').zurueck || []).length) throw new Error('misslungene Aktion gemerkt');
  // Defizit zu decken: zurück in genau diesen Zwang
  S = G('S'); const p = S.players[pi]; p.techs.gentechnik = true; G('capitalOf')(S, pi).pop = 30; G('beginTurn')(S); p.res.sci = 60; G('humanTurnStart')();
  if (!$('sheet').classList.contains('zwang')) throw new Error('kein Zwang zu versorgen');
  const fehlt = p.foodDeficit;
  $('sheet-body').querySelector('.opt.vorn').onclick();
  if ($('sheet').classList.contains('zwang')) throw new Error('noch immer Zwang');
  b.onclick();
  if (!offen() || !$('sheet').classList.contains('zwang') || G('S').players[pi].foodDeficit !== fehlt) throw new Error('zurück ins Defizit: ' + G('S').players[pi].foodDeficit);
  // … auch wenn das Blatt da schon zu war
  $('sheet-body').querySelector('.opt.vorn').onclick(); G('closeSheet')(); b.onclick();
  if (!offen() || !$('sheet').classList.contains('zwang')) throw new Error('zurück ins Defizit, aber kein Blatt');
  // auf dem Analysebrett steht er nicht da – das blättert selbst
  S = lehrStart(1); lehrWeg('start1'); S.players[S.cur].res = { sci: 0, food: 40, coins: 0 };
  const platz = S.map.rows.flatMap((z, r) => [...z].map((_, c) => [r, c])).find(([r, c]) => !G('canFound')(S, S.cur, r, c));
  G('foundCity')(S, S.cur, ...platz); lehrEnde(false);
  if (b.hidden || b.disabled) throw new Error('nach dem Ende: ' + [b.hidden, b.disabled]);
  $('go-analyse').onclick(); if (!G('anAktiv')() || !b.hidden) throw new Error('auf dem Analysebrett');
  $('an-schliessen').onclick(); G('closeModal')();
  frischesSpiel();
  if (!b.hidden || G('ui').zurueck) throw new Error('nach dem Tutorial noch da');
});
step('v123: Rückgängig – Schritt für Schritt bis zum Anfang, auch über „Zug beenden" und den Zug der KI; dasselbe noch einmal gibt dieselben Würfel', () => {
  G('prefs').zurueck = true;
  // der Stand ohne die gezeigten Erklärungen – die stehen auch im Startstand der Aufzeichnung – und ohne den Spieltipp am
  // Ende, den das Spiel frei auslost
  const ohneGezeigtes = o => { delete o.lehr.gesehen; delete o.tip; if (o.hist) o.hist.start = JSON.stringify(ohneGezeigtes(JSON.parse(o.hist.start))); return o; };
  const b = $('hud-undo'), kern = () => JSON.stringify(ohneGezeigtes(JSON.parse(JSON.stringify(G('S')))));
  const popups = () => { for (let n = 0; lehrOffen() && n < 40; n++) $('lpop-ok').onclick(); G('closeModal')(); G('closeSheet')(); };
  const protokoll = []; let ende = 0;
  const beginnen = stufe => {
    lehrStart(stufe); popups();
    if (stufe < 4) return;
    const st = G('placeState');                               // Kapitel 4: erst legen
    st.cell = G('placeOptions')(st.plan, G('placeSeatNow')(), st.o).findIndex(Boolean);
    G('drawPlace')(); G('placeConfirm')(); popups();
  };
  for (const stufe of [1, 2, 3, 4]) {
    beginnen(stufe);
    const me = G('S').cur, stapel = () => (G('ui').zurueck || []).length, schritte = [], zug = [0];
    const tun = (art, fn) => {
      const vor = kern(), n = stapel();
      fn(); popups();
      if (stapel() === n) return false;
      if (stapel() !== n + 1) throw new Error(art + ' zählt ' + (stapel() - n) + '-mal');
      schritte.push({ art, fn, vor, nach: kern() });
      return true;
    };
    const X = () => G('S'), p = () => X().players[me];
    for (let runde = 0; runde < (stufe < 4 ? 7 : 4) && !X().over; runde++) {
      if (stufe >= 3) {                                      // zuerst, sonst bleibt nichts dafür
        if (runde % 2 && p().res.coins >= G('powerPrice')(X(), me)) tun('Macht', () => { G('buyPower')(X(), me, 1); G('redraw')(); });
        if (G('available')(X(), me, 'coins') >= G('armyCost')(X(), me)) tun('Armee', () => { G('buildArmy')(X(), me, G('capitalOf')(X(), me)); G('redraw')(); });
        X().armies.map(a => a.id).forEach(id => {
          const a = X().armies.find(a => a.id === id); if (a.owner !== me || a.mp <= 0) return;
          const ziel = [...G('armyReach')(X(), a).keys()][0]; if (ziel) tun('Ziehen', () => { const a = X().armies.find(a => a.id === id); G('moveArmy')(X(), a, ...G('unkey')(ziel)); G('redraw')(); });
        });
      }
      for (let i = 0; i < 2; i++) {
        const t = G('researchable')(X(), me).find(t => G('techCost')(X(), me, t) <= G('available')(X(), me, 'sci'));
        if (t) tun('Forschen', () => { G('doResearch')(X(), me, t.k); G('redraw')(); });
      }
      const felder = X().map.rows.flatMap((z, r) => [...z].map((_, c) => [r, c]));
      const platz = felder.find(([r, c]) => !G('canFound')(X(), me, r, c));
      if (platz) tun('Gründen', () => { G('foundCity')(X(), me, ...platz); G('redraw')(); });
      if (stufe > 1) { const c = G('citiesOf')(X(), me).findIndex(c => !G('canGrowPaid')(X(), me, c)); if (c >= 0) tun('Wachsen', () => { G('growCity')(X(), me, G('citiesOf')(X(), me)[c], 'paid'); G('redraw')(); }); }
      if (!tun('Zug beenden', () => { zugEnde(); if (!b.disabled) throw new Error('im Zug der KI nicht gesperrt'); bisMenschDran(); if (G('ui').botLock) $('bot-next').onclick(); })) throw new Error('„Zug beenden" zählt nicht');
    }
    if (!X().over && X().cur !== me) throw new Error('nicht wieder am Zug');
    if (X().over) { ende++; if (b.disabled) throw new Error('nach dem Ende gesperrt'); }          // auch das Ende lässt sich zurücknehmen
    const alle = schritte.length, arten = [...new Set(schritte.map(x => x.art))];
    for (let i = alle - 1; i >= 0; i--) {
      if (b.disabled) throw new Error(`Kapitel ${stufe}, Schritt ${i}: gesperrt`);
      b.onclick(); popups();
      if (kern() !== schritte[i].vor) throw new Error(`Kapitel ${stufe}, zurück vor ${schritte[i].art} (${i + 1}/${alle}): anderer Stand`);
    }
    if (!b.disabled || stapel()) throw new Error('am Anfang nicht leer');
    // … und dasselbe noch einmal
    schritte.forEach((x, i) => { x.fn(); popups(); if (kern() !== x.nach) throw new Error(`Kapitel ${stufe}, noch einmal ${x.art} (${i + 1}/${alle}): anderes Ergebnis`); });
    // die Aufzeichnung fürs Analysebrett stimmt danach auch
    const H = G('histStand')(X().hist), teil = Y => JSON.stringify([Y.round, Y.cur, Y.cities, Y.armies, Y.players.map(q => [q.res, q.power, q.techs, q.avail])]);
    if (teil(H) !== teil(X())) throw new Error('Aufzeichnung weicht ab');
    protokoll.push(`Kapitel ${stufe}: ${alle} Schritte (${arten.join(', ')})`);
  }
  if (!protokoll[2].includes('Ziehen') || !protokoll[2].includes('Macht')) throw new Error('zu wenig ausprobiert: ' + protokoll.join(' · '));
  // nicht mehr als LEHR_ZURUECK_MAX merken
  lehrStart(3); popups();
  const me = G('S').cur;
  G('ui').zurueck = Array(G('LEHR_ZURUECK_MAX')).fill('alt'); G('S').players[me].res.coins = 9;
  G('buyPower')(G('S'), me, 1);
  if (G('ui').zurueck.length !== G('LEHR_ZURUECK_MAX') || G('ui').zurueck[0] !== 'alt' || G('ui').zurueck[G('LEHR_ZURUECK_MAX') - 1] === 'alt') throw new Error('Vorrat an Ständen');
  console.log('       ' + protokoll.join(' · ') + ` · ${ende} beendete Partien zurückgenommen`);
});
/* Die Fenster vor Kapitel 1 bis 3 (js/ui/lehrfenster.js, js/ui/lehrkapitel.js). „Animationen: Keine" zeigt gleich das Ende
   jedes Schritts – daran lässt sich prüfen, was zu sehen ist; die Bewegung selbst mit Bildern von Hand. */
const lfSichtbar = e => { for (let x = e; x && x.getAttribute; x = x.parentNode) if (x.getAttribute('opacity') != null && +x.getAttribute('opacity') < 0.01) return false; return true; };
// Was auf einem Bild zu sehen ist; ohne `wo` auf dem gerade gezeigten
const lfBild = wo => {
  const svg = wo || $('lpop').querySelector('.lf-buehne svg'), S = G('S'), me = S.cur, farbe = [me, 1 - me].map(i => G('civOf')(S.players[i]).color), zeichen = [me, 1 - me].map(i => G('SYM')[G('civOf')(S.players[i]).sym]);
  const texte = [...svg.querySelectorAll('text')].filter(lfSichtbar), formen = [...svg.querySelectorAll('path')].filter(lfSichtbar), karten = [...svg.querySelectorAll('rect')].filter(lfSichtbar);
  const art = (fill, stroke) => karten.filter(r => r.getAttribute('fill') === fill && r.getAttribute('stroke') === stroke);
  return {
    armeen: [0, 1].map(i => texte.filter(t => t.textContent === zeichen[i] && t.getAttribute('fill') === farbe[i]).length),
    staedte: texte.filter(t => t.dataset.pop).map(t => (farbe.indexOf(t.getAttribute('fill')) ? 'er' : 'ich') + t.dataset.pop),
    werte: texte.map(t => t.textContent).filter(t => /^(⚔️|🛡️) |^[>≤]$|^−\d/.test(t)).join(' '),
    belagert: formen.filter(p => /^M-4\.1,4\.1 L4\.4/.test(p.getAttribute('d'))).length,
    gold: formen.filter(p => p.getAttribute('stroke') === '#b8860b').length,
    texte: texte.map(t => t.textContent),
    zeichen: [0, 1, 2].map(i => formen.filter(p => p.getAttribute('d') === G('YIELD_FORM')[i].d && p.getAttribute('fill') === G('YIELD_CHIP')[i]).length),
    karten: { da: art('#d9e6c3', '#6d8a46').length, frei: art('#e6d3a0', '#9d3b2f').length, aus: karten.filter(r => r.getAttribute('stroke-dasharray') === '3 2.4').length,
      offen: art('#e6d3a0', '#8a7443').filter(r => r.parentNode.getAttribute('opacity') === '1.000').length, zu: art('#e6d3a0', '#8a7443').filter(r => r.parentNode.getAttribute('opacity') === '0.380').length },
  };
};
// Ein Schritt zu einem Zeitpunkt (Anteil seiner Dauer oder, ab 2, in ms)
const lfBei = (s, t) => { const [g, dauer, zeichne] = lfRechnen(s); zeichne(t < 2 ? t * dauer : t); return lfBild(g); };
/* Ein Kapitel von vorn bis hinten: je Schritt genau eine Sprechblase und ihr Bild, ihre Spitze darin, unten der Stand;
   jedes Bild rechnet zu jeder Zeit mit Zahlen. `soll`: je Schritt der Wortlaut und eine Prüfung dessen, was am Ende dasteht. */
const lfKapitel = (n, fenster, soll) => {
  lehrStart(n);
  const box = $('lpop'), F = G('ui').lehr.offen.schritte;
  if (fenster.map((_, f) => F.filter(s => s.fenster === f).length).join() !== fenster.join() || F.length !== soll.length) throw new Error('Fenster: ' + F.map(s => s.fenster).join());
  F.forEach((s, i) => {
    const blasen = box.querySelectorAll('.lf-blase'), text = box.querySelector('.lf-blase').textContent, [wort, pruefe] = soll[i];
    const fehlt = was => { throw new Error(`Kapitel ${n}, Schritt ${i} („${text}“): ${was}`); };
    if (blasen.length !== 1 || text !== s.text || !wort.test(text) || text.length > 101) fehlt('Text');
    if (box.querySelector('.lpop-inhalt').children.length !== 1 || box.querySelector('.lpop-titel').textContent) fehlt('mehr als die Sprechblase');
    pruefe(lfBild(), was => fehlt(was + ': ' + JSON.stringify(lfBild())), s);
    const [g, dauer, zeichne] = lfRechnen(s);
    if (!(dauer >= 1000 && dauer < 5000)) fehlt('Dauer ' + dauer);
    for (let k = 0; k <= 20; k++) { zeichne(dauer * k / 20); if (/NaN|undefined|Infinity/.test(g.innerHTML)) fehlt('kein Bild bei ' + k / 20 + ': ' + g.innerHTML.match(/.{60}(NaN|undefined|Infinity)/)[0]); }
    // die Spitze liegt im Bild, die Striche unten zeigen den Schritt in seinem Fenster
    const [x, y] = ['--x', '--y'].map(v => parseFloat(box.querySelector('.lf-buehne').style.getPropertyValue(v)));
    if (!(x > 8 && x < 92 && y > 20 && y < 88)) fehlt(`Spitze bei ${x}/${y}`);
    // über dem Bogen ist Platz: dort darf die Sprechblase breiter werden, damit sie auf einem Telefon nicht über das Bild ragt
    const breit = box.querySelector('.lf-buehne').style.getPropertyValue('--blase');
    if (breit !== (lfBild().texte[0] === G('FIELDS')[0] ? '90%' : '')) fehlt('Breite „' + breit + '“');
    const gruppen = [...box.querySelectorAll('.lf-stand span')], strich = box.querySelector('.lf-stand i.ist');
    if (gruppen.length !== fenster.length || gruppen.indexOf(strich.parentNode) !== s.fenster || box.querySelectorAll('.lf-stand i.war').length !== i) fehlt('Striche');
    if ($('lpop-ok').textContent !== (i < F.length - 1 ? 'Weiter' : 'OK') || $('lpop-zurueck').disabled !== !i) fehlt('Knöpfe');
    // „Weiter" oder ein Tipp auf das Bild
    if (i < F.length - 1) (i % 2 ? box.querySelector('.lf-buehne') : $('lpop-ok')).onclick();
  });
  console.log(`       ${F.length} Schritte, längster Text ${Math.max(...F.map(s => s.text.length))} Zeichen`);
  return F;
};
const gleich = (ist, soll) => JSON.stringify(ist) === JSON.stringify(soll);
// Was die sechs Felder um [r, c] auf der Karte von Kapitel 1 und 2 von sich aus bringen – ohne die Rechnung der Fenster
const lfRingsum = (r, c) => G('neighbors')(r, c).map(([a, b]) => G('TERRAIN')[G('LF_KARTEN')[3][a][b]]);
const lfErtrag = (r, c) => lfRingsum(r, c).reduce((s, t) => s.map((n, i) => n + t.yield[i]), [0, 0, 0]);
// Zahlen, die allein in einem Text stehen – so liest man die Kästchen des Vorrats
const lfZahlen = b => b.texte.filter(t => /^\d+$/.test(t)).map(Number);
step('v124: Kapitel 1 beginnt mit fünf Fenstern in Schritten statt der Popups – Zahlen aus den Regeln', () => {
  const heim = [3, 1], platz = [3, 4], hier = lfErtrag(...heim), dort = lfErtrag(...platz), weg = G('hexDistance')(...heim, ...platz), preis = 1 + weg;
  const waelder = [heim, platz].reduce((n, f) => n + lfRingsum(...f).filter(t => t.key === 'W').length, 0), leiste = () => [...$('screen-game').querySelectorAll('.actionbar button')].filter(b => !b.hidden).map(b => b.textContent.trim());
  lfKapitel(1, [2, 3, 3, 2, 2], [
    [/^Du bist das Oberhaupt .* und führst dein Volk von der Steinzeit bis zur Singularität\.$/, (b, f) => { if (!gleich(b.texte.slice(1, 6), G('AGES').concat('Singularität')) || !b.texte.includes('✦') || !gleich(b.staedte, ['ich1'])) f('der Weg'); }],
    [/bekommst du, was die sechs Felder um deine Stadt bringen\.$/, (b, f, s) => {
      if (!gleich(b.texte.slice(-6), ['Wissenschaft', hier[0], 'Nahrung', hier[1], 'Münzen', hier[2]].map(String))) f('Ertrag ' + hier);
      if (!gleich(lfBei(s, 0).texte.slice(-6), ['Wissenschaft', '0', 'Nahrung', '0', 'Münzen', '0'])) f('fängt nicht bei 0 an');
    }],
    [/^„Stadt gründen“ zeigt, was jedes Feld bringt und was eine Stadt dort kostet\.$/, (b, f, s) => {
      const da = $('lpop').querySelector(`[data-found][data-rc="${platz.join('/')}"]`);
      if (!da || da.nextSibling.textContent !== String(preis) || da.getAttribute('data-found') !== 'ja' || !$('lpop').querySelector('[data-found=knapp]')) f('Preise');
      if (!gleich(b.texte.slice(-3).sort(), leiste().sort()) || lfBei(s, 0).zeichen.join() !== '0,0,0') f('Leiste ' + leiste());
    }],
    [/^Die zweite Stadt kostet 1 Nahrung, dann 3,\u00a06,\u00a010\u00a0… – und dazu die Schritte ab der Hauptstadt\.$/, (b, f) => { if (!['1', '2', '3', '+ ' + weg, '= ' + preis, String(preis)].every(t => b.texte.includes(t)) || weg !== 3) f('Rechnung'); }],
    [/^Ab dem nächsten Zug bringt auch sie den Ertrag ihrer sechs Felder\.$/, (b, f, s) => {
      if (!gleich(b.staedte, ['ich1', 'ich1', 'ich1'])) f('Städte');                                // zwei nach dem Gründen über der einen davor
      if (lfBei(s, 1).zeichen.join() !== [0, 1, 2].map(i => 2 * hier[i] + dort[i]).join() && !gleich(b.zeichen, [0, 1, 2].map(i => 2 * lfRingsum(...heim).filter(t => t.yield[i]).length + lfRingsum(...platz).filter(t => t.yield[i]).length))) f('Zeichen');
      if (!lfBei(s, 600).werte.includes('−') && !lfBei(s, 600).texte.includes('−' + preis)) f('der Preis geht nicht ab');
    }],
    [/^Technologien steigern deine Erträge – hier jeden Wald um 1 Wissenschaft\.$/, (b, f, s) => {
      const berge = [heim, platz].reduce((n, x) => n + lfRingsum(...x).filter(t => t.yield[0]).length, 0);
      if (!waelder || b.zeichen[0] !== berge + waelder || lfBei(s, 0).zeichen[0] !== berge || b.karten.da !== 1 || !b.texte.includes(G('TECH_BY_KEY').mathematik.n)) f(waelder + ' Wälder, ' + berge + ' mit Wissenschaft');
    }],
    [/^Deine erste Technologie eines Zeitalters öffnet das nächste – in ihrer Spalte\.$/, (b, f, s) => {
      const vor = lfBei(s, 0).karten, alles = [0, 1].reduce((n, x) => n + G('techsIn')(x, 1, G('S')).length, 0);
      if (b.karten.da !== 1 || b.karten.offen !== 3 || b.karten.zu !== alles - 3 || vor.da || vor.offen || vor.zu !== alles) f('vorher ' + JSON.stringify(vor));
    }],
    [/^Ein Würfel entscheidet, was dort verfügbar ist: etwa die Hälfte, mindestens eine\.$/, (b, f, s) => {
      const augen = [...$('lpop').querySelectorAll('.lf-buehne svg circle[r="1.25"]')].filter(c => c.getAttribute('visibility') === 'visible').length, davor = lfBei(s, 0).karten;
      if (augen !== 5 + 2 + 4 || b.karten.frei - davor.frei !== 2 || b.karten.aus - davor.aus !== 1 || b.karten.offen) f(augen + ' Augen');   // ab 4 verfügbar
    }],
    [/^Fehlt Nahrung oder Wissenschaft, springen Münzen ein: 2 für 1\.$/, (b, f, s) => {
      // vier Nahrung mit zwei im Vorrat: zwei Nahrung und vier Münzen, wie costPaid rechnet (im Bild von rechts nach links)
      const kurs = G('rates')(G('S'), G('S').cur);
      if (!gleich(lfZahlen(b).slice(-4), [0, 1, 4, 2]) || !gleich(lfZahlen(lfBei(s, 0)).slice(-3), [2, 5, 4]) || kurs.coinsToFood !== 2 || kurs.coinsToSci !== 2) f('bezahlt');
    }],
    [/^Was am Ende deines Zugs übrig ist, verfällt\. Der nächste bringt neues Einkommen\.$/, (b, f, s) => {
      if (!gleich(lfZahlen(b).slice(-3), hier) || !gleich(lfZahlen(lfBei(s, 0)).slice(-3), [1, 0, 1]) || !gleich(lfZahlen(lfBei(s, 1300)).slice(-3), [0, 0, 0]) || !b.texte.includes('Zug beenden')) f('Vorrat');
    }],
    [/^Je eine Technologie der Moderne pro Spalte, dann die Singularität: Du gewinnst!$/, (b, f, s) => { if (b.karten.da !== 9 || !b.texte.includes('✦') || !lfBei(s, 0).texte.includes(String(G('techCost')(G('S'), G('S').cur, G('SINGULARITY'))))) f('Karten'); }],
    [/^Gründe als Erstes eine zweite Stadt\.$/, (b, f) => { if (!gleich(b.texte.slice(-3).sort(), leiste().sort())) f('Leiste'); }],
  ]);
  $('lpop-ok').onclick();
  if (lehrOffen() || !G('S').lehr.gesehen.start1) throw new Error('OK schließt nicht');
});
step('v124: Kapitel 2 beginnt mit vier Fenstern in Schritten – Wachsen, sein Preis, die Nahrungsgrenze, der Wirtschaftssieg am Rundenende', () => {
  const hier = lfErtrag(3, 1), je = G('CITY_YIELD'), mit = pop => hier.map((n, i) => n + pop * je[i]), grenze = hier[1];          // je Bevölkerung eine Nahrung
  lfKapitel(2, [2, 2, 2, 1], [
    [/^Deine Städte können jetzt wachsen: jede einmal je Zug um 1 Bevölkerung\.$/, (b, f, s) => {
      const pop = t => lfBei(s, t).texte.filter(x => /^\d$/.test(x)).slice(-2).join();
      if (pop(0) !== '1,1' || pop(700) !== '2,2' || pop(1) !== '3,3' || !b.texte.includes('Zug beenden')) f([pop(0), pop(700), pop(1)].join(' '));
    }],
    [/^Jede Bevölkerung bringt 1 Wissenschaft und 1 Münze, isst aber 1 Nahrung\.$/, (b, f, s) => {
      const kasten = t => lfZahlen(lfBei(s, t)).slice(-7, -4).join() + '|' + lfZahlen(lfBei(s, t)).join();
      if (!gleich(je, [1, -1, 1]) || !lfZahlen(b).join().includes(mit(3).join()) || !lfZahlen(lfBei(s, 0)).join().includes(mit(2).join())) f(kasten(0) + ' → ' + kasten(1) + ' statt ' + mit(2) + ' → ' + mit(3));
    }],
    [/^Wachsen kostet je Bevölkerung, die schon da ist, 1 Nahrung und 1 Münze\.$/, (b, f) => {
      const S = G('S'), p = n => G('growPrice')(S, S.cur, { pop: n });
      if (!gleich(lfZahlen(b).slice(-10), [1, 2, 3, 4].concat([1, 2, 3].flatMap(n => [p(n).food, p(n).coins])))) f('Preise');
    }],
    [/^Fiele dein Nahrungseinkommen unter 0, wächst keine Stadt mehr\.$/, (b, f, s) => {
      if (!b.texte.includes('0') || !b.texte.includes('Zu wenig Nahrungseinkommen.') || !b.texte.includes(String(grenze)) || !lfBei(s, 0).texte.includes('+' + (grenze - 1))) f('Grenze bei ' + grenze);
    }],
    [/^Du gewinnst mit mehr als 4\/5 der Weltbevölkerung\.$/, (b, f, s) => {
      const S = G('S'), teil = x => { const [m, w] = x.texte.find(t => /^\d+\/\d+$/.test(t) && t !== '4/5').split('/').map(Number); return m / w; }, o = G('victoryOption')(S, S.players[S.cur]);
      if (!b.texte.includes(o.label) || !(teil(b) > o.frac) || teil(lfBei(s, 0)) > o.frac) f(o.label + ': ' + teil(lfBei(s, 0)) + ' → ' + teil(b));
    }],
    [/^Gezählt wird am Rundenende – nach dem Zug deines Gegners\.$/, (b, f, s) => {
      const teil = x => { const [m, w] = x.texte.find(t => /^\d+\/\d+$/.test(t) && t !== '4/5').split('/').map(Number); return m / w; };
      if (!(teil(lfBei(s, 0)) > 0.8) || teil(b) > 0.8 || !b.texte.includes('✕') || lfBei(s, 0).texte.includes('✕') && lfBei(s, 0).werte.includes('✕')) f(teil(lfBei(s, 0)) + ' → ' + teil(b));
      if (lfBei(s, 0).gold !== 1 || b.gold !== 0) f('wer am Zug ist');
    }],
    [/^Unter „Forschen“ warten neue Technologien – probiere sie aus\.$/, (b, f) => {
      const neu = [0, 1].flatMap(x => G('techsIn')(x, 0, G('S'))).filter(t => G('LEHR_OHNE').includes(t.k));
      if (b.karten.frei !== neu.length || !neu.length || !neu.every(t => b.texte.includes(t.n))) f(neu.map(t => t.n).join());
    }],
  ]);
  $('lpop-ok').onclick();
  if (lehrOffen() || !G('S').lehr.gesehen.start2) throw new Error('OK schließt nicht');
});
step('v123: Kapitel 3 beginnt mit fünf Fenstern in Schritten – je eine Sprechblase und ihr Bild; Zahlen und Ausgang aus den Regeln', () => {
  // die Sprechblase misst sich selbst – das geht erst, wenn das Popup zu sehen ist
  const schmal = G('lfSchmal'); let gemessen = null;
  SET('lfSchmal', p => { gemessen = [$('lpop').hidden, p.textContent]; });
  try { lehrStart(3); } finally { SET('lfSchmal', schmal); }
  if (!gemessen || gemessen[0] || !gemessen[1]) throw new Error('gemessen, bevor es zu sehen ist: ' + gemessen);
  const box = $('lpop'), M = G('MOVE_BASE');
  if (!/\.lf-blase\{[^}]*max-width:var\(--blase,62%\)/.test(fs.readFileSync(__dirname + '/css/style.css', 'utf8'))) throw new Error('Stil der Sprechblase');
  // was am Ende jedes Schritts zu sehen ist: [Wortlaut, Armeen du/er, Städte, Werte, Belagerung, Goldfelder]
  const soll = [
    [/^Armeen baust du in deinen Städten\.$/, '1,0', 'ich2', '−5', 0, 0],
    [new RegExp(`bis zu ${M} Felder`), '1,0', 'ich2', '', 0, 0],
    [/jede Armee die Stadt verlassen/, '2,0', 'ich2', '', 0, 0],
    [/gegenüberliegenden Seiten/, '2,1', '', '', 0, 1],
    [/^Endet ein Zug, greifen alle Armeen dieses Reichs von selbst an – hier mit Macht 4 gegen 2\.$/, '2,1', '', '⚔️ 4 🛡️ 2 >', 0, 1],
    [/zerstört/, '2,0', '', '⚔️ 4 🛡️ 2 >', 0, 0],
    [/^Eine Armee neben einer gegnerischen Stadt greift am Ende deines Zugs die Stadt an\.$/, '1,0', 'er3,er4', '', 0, 1],
    [/Macht zählt gegen ihre Bevölkerung: 4 gegen 3/, '1,0', 'er3,er4', '⚔️ 4 🛡️ 3 >', 0, 1],
    [/belagert\. Es zählen nur erfolgreiche Angriffe – zwei in Folge erobern sie/, '1,0', 'er3,er4', '⚔️ 4 🛡️ 3 >', 1, 1],
    [/der Gegner in seinem Zug eine Armee neben die Stadt/, '1,1', 'er3,er4', '', 1, 0],
    [/Verteidigung dazu: 3 \+ 2 = 5/, '1,1', 'er3,er4', '🛡️ 5', 1, 0],
    [/^Die Belagerung bleibt\. Gebrochen ist sie erst, wenn dein nächster Angriff nicht höher als 5 ist\.$/, '1,1', 'er3,er4', '⚔️ ? 🛡️ 5 >', 1, 0],
    [/2 × 4 = 8/, '2,1', 'er3,er4', '⚔️ 8 🛡️ 5 >', 1, 1],
    [/2 × 5 = 10/, '2,1', 'er3,er4', '⚔️ 10 🛡️ 5 >', 1, 1],
    [/^Dein Zug endet: der zweite erfolgreiche Angriff in Folge\. Die Stadt gehört dir!$/, null, 'er3,er4,ich3,er4', '⚔️ 10 🛡️ 5 >', 0, 0],
    [/^Sie wird geplündert und verliert dabei 2 Bevölkerung\.$/, '2,1', 'ich3,er4', '−2', 0, 0],
    [/^Eine Stadt mit höchstens 2 Bevölkerung wird dabei zerstört\.$/, '2,1', 'er4', '⚔️ 10 🛡️ 4 >', 0, 0],
    [/gegnerische Hauptstadt, gewinnst du/, '2,1', 'ich1,er4', '', 0, 1],
  ];
  const F = lfKapitel(3, [3, 3, 3, 3, 6], soll.map(([wort, armeen, staedte, werte, belagert, gold]) => [wort, (b, f) => {
    if ((armeen && b.armeen.join() !== armeen) || b.staedte.join() !== staedte || b.werte !== werte || b.belagert !== belagert || b.gold !== gold) f('statt ' + [armeen, staedte, werte, belagert, gold].join(' | '));
  }]));
  /* v124 (Anweisung des Autors): Die Belagerung steht vom ersten Erfolg bis zur Eroberung ohne Unterbrechung – auch
     während der Verteidiger seine Armee dazustellt –, und jeder Kampf beginnt mit „Zug beenden“ */
  for (let i = 9; i < 14; i++) for (let k = 0; k <= 10; k++) if (lfBei(F[i], k / 10).belagert !== 1) throw new Error(`Schritt ${i} bei ${k / 10}: Belagerung nicht zu sehen`);
  if (lfBei(F[14], 0).belagert !== 1 || F.some(s => /ist gebrochen/.test(s.text))) throw new Error('Belagerung gebrochen');
  for (const i of [4, 6, 14]) if (!lfBei(F[i], 0).texte.includes('Zug beenden')) throw new Error(`Schritt ${i}: kein „Zug beenden“`);
  // Plünderung und Zerstörung, wie captureCity rechnet: 3 → 1, und wo nur 2 sind, bleibt nichts – auch kein Gebiet
  const pop = t => lfBei(F[15], t).texte.filter(x => /^\d$/.test(x)).pop();
  if (pop(0) !== '3' || pop(1) !== '1' || !lfBei(F[16], 0).staedte.join().includes('er2')) throw new Error('Plünderung: ' + pop(0) + ' → ' + pop(1));
  // zurück, und am Ende schließt „OK"; gezeigt ist gezeigt
  $('lpop-zurueck').onclick(); $('lpop-zurueck').onclick();
  if (box.querySelector('.lf-blase').textContent !== F[15].text) throw new Error('zurück: ' + box.querySelector('.lf-blase').textContent);
  $('lpop-ok').onclick(); $('lpop-ok').onclick();
  if (lehrOffen() !== 'start3' || G('S').lehr.gesehen.start3) throw new Error('zu früh zu');
  $('lpop-ok').onclick();
  if (lehrOffen() || !G('S').lehr.gesehen.start3) throw new Error('OK schließt nicht');
  // ✕ überspringt den Rest; ein gewöhnliches Popup hat danach weder ✕ noch Striche
  lehrStart(3); $('lpop-ok').onclick(); $('lpop-zu').onclick();
  if (lehrOffen() || !G('S').lehr.gesehen.start3) throw new Error('✕ überspringt nicht');
  lehrStart(4);
  if (box.classList.contains('fenster') || $('lpop-ok').textContent !== 'OK') throw new Error('gewöhnliches Popup: ' + box.className);
  if (!/\.lpop:not\(\.fenster\) \.lf-stand,\.lpop:not\(\.fenster\) #lpop-zurueck,\.lpop:not\(\.fenster\) \.lpop-zu\{display:none\}/.test(fs.readFileSync(__dirname + '/css/style.css', 'utf8'))) throw new Error('Stil fehlt');
  lehrWeg('platz4');
});
step('v123: die fünf Fenster laufen – Bild für Bild, dann von vorn; Weiterblättern beendet den alten Lauf, ein Doppeltipp überspringt nichts', () => {
  const echt = [window.requestAnimationFrame, window.cancelAnimationFrame, G('LEHR_RUHE_MS')], liste = new Map(); let nr = 0;
  window.requestAnimationFrame = f => { liste.set(++nr, f); return nr; };
  window.cancelAnimationFrame = id => { liste.delete(id); };
  const bild = t => { const jetzt = [...liste.values()]; liste.clear(); jetzt.forEach(f => f(t)); };
  try {
    mitAnimation(100000, () => mitUhr(uhr => {
      lehrStart(3);
      const box = $('lpop'), armee = () => +(box.querySelector('.lf-buehne svg > g:last-child').lastElementChild.previousElementSibling.getAttribute('transform').match(/scale\(([\d.]+)\)/)[1]);
      if (liste.size !== 1) throw new Error(liste.size + ' Läufe');
      bild(1000); if (armee() !== 0) throw new Error('am Anfang steht die Armee schon da');
      bild(1000 + 1300); if (armee() !== 1) throw new Error('am Ende: ' + armee());
      bild(1000 + 1300 + G('LF_HALT') - 10); if (armee() !== 1) throw new Error('das Ende steht nicht');
      bild(1000 + 1300 + G('LF_HALT') + 20); if (armee() !== 0) throw new Error('beginnt nicht von vorn');
      // zwei Tipps kurz nacheinander sind einer
      G('__set')('LEHR_RUHE_MS', 250);
      uhr(300); $('lpop-ok').onclick(); $('lpop-ok').onclick();
      if (G('ui').lehr.schritt !== 1 || liste.size !== 1) throw new Error('Doppeltipp: Schritt ' + G('ui').lehr.schritt + ', ' + liste.size + ' Läufe');
      uhr(300); $('lpop-ok').onclick();
      if (G('ui').lehr.schritt !== 2) throw new Error('danach geht es weiter');
      // ein Zug: dieselbe Armee, erst in der Stadt, dann drei Felder weiter
      uhr(300); $('lpop-zurueck').onclick();
      const ort = () => box.querySelector('.lf-buehne svg > g:last-child').lastElementChild.getAttribute('transform').match(/translate\(([\d.]+),([\d.]+)\)/).slice(1).map(Number);
      bild(5000); const a = ort(); bild(5000 + 500 + 480 * 3 + 100); const b = ort();
      if (Math.abs(b[0] - a[0] - 3 * Math.sqrt(3) * G('HEX')) > 0.1) throw new Error('zieht nicht drei Felder: ' + a + ' → ' + b);
      uhr(300); $('lpop-zu').onclick();
      if (liste.size) throw new Error('läuft nach dem Schließen weiter');
    }));
  } finally { [window.requestAnimationFrame, window.cancelAnimationFrame] = echt; SET('LEHR_RUHE_MS', echt[2]); }
});

step('v124: der Technologiebogen einer Partie beginnt unter der Kopfzeile – kein anderes Fenster; ihre Zahlen und Knöpfe gehen weiter', () => {
  const S = griechenSpiel('basis'), p = G('P')(S), ov = $('overlay'), unter = () => ov.classList.contains('unter');
  const offen = () => ov.classList.contains('show') && !!$('ov-body').querySelector('.tech-layout');
  G('techModal')();
  if (!offen() || !unter()) throw new Error('Bogen: ' + ov.className);
  const css = fs.readFileSync(__dirname + '/css/style.css', 'utf8');
  if (!/\.overlay\.unter\{top:calc\(var\(--safe-t\) \+ var\(--hud-h,54px\)\);padding-top:0\}/.test(css) || css.indexOf('.overlay.unter{') < css.indexOf('.overlay{position:fixed;inset:0')) throw new Error('Stil');
  // Geforscht: die Zahl oben sinkt gleich, der Bogen bleibt offen
  p.avail.schrift = true; p.res = { sci: 30, food: 0, coins: 0 }; G('redraw')(); G('techModal')();
  const vorher = +$('hud-sci').textContent;
  $('ov-body').querySelector('[data-tech="schrift"]').onclick();
  if (!p.techs.schrift || +$('hud-sci').textContent !== p.res.sci || p.res.sci >= vorher || !offen() || !unter()) throw new Error('nach dem Forschen: ' + vorher + ' → ' + $('hud-sci').textContent + ', ' + ov.className);
  // Wissenschaft: zu und wieder auf · Macht und Nahrung: ihr Blatt statt des Bogens – es läge sonst darunter
  $('hud-tech').onclick(); if (ov.classList.contains('show') || unter()) throw new Error('Wissenschaft schließt nicht: ' + ov.className);
  $('hud-tech').onclick(); if (!offen() || !unter()) throw new Error('Wissenschaft öffnet nicht');
  $('hud-macht').onclick(); if (ov.classList.contains('show') || !$('sheet').classList.contains('open') || !G('ui').powerView) throw new Error('Macht: ' + ov.className);
  G('closeSheet')(); G('techModal')();
  $('hud-feed').onclick(); if (ov.classList.contains('show') || !$('sheet').classList.contains('open')) throw new Error('Nahrung: ' + ov.className);
  G('closeSheet')();
  // Welt und Menü kommen an seine Stelle – wie jedes andere Fenster über allem
  for (const k of ['hud-civ', 'hud-pop', 'g-menu']) {
    G('techModal')(); $(k).onclick();
    if (!ov.classList.contains('show') || offen() || unter()) throw new Error(k + ': ' + ov.className);
  }
  G('bogenFenster')('Test', G('techBoardHTML')(S, S.cur, { plain: true }), { S, pi: S.cur });          // Legephase, Fähigkeitswahl
  if (unter() || !ov.classList.contains('tisch')) throw new Error('Bogen ohne Kopfzeile: ' + ov.className);
  G('closeModal')();
});
step('v124: Rückgängig im Tutorial bei offenem Technologiebogen – er bleibt offen und zeigt den Stand davor', () => {
  const S0 = lehrStart(1); lehrWeg('start1');
  G('prefs').zurueck = true;
  const p = G('P')(S0); p.avail.mathematik = true; p.res = { sci: 9, food: 0, coins: 0 };
  G('techModal')(); $('ov-body').querySelector('[data-tech="mathematik"]').onclick();
  while (lehrOffen()) $('lpop-ok').onclick();
  if (!G('P')(G('S')).techs.mathematik || $('hud-undo').disabled) throw new Error('Voraussetzung');
  $('hud-undo').onclick();
  const jetzt = G('P')(G('S')), karte = $('ov-body').querySelector('[data-tech="mathematik"]');
  if (jetzt.techs.mathematik || jetzt.res.sci !== 9 || !G('bogenOffen')() || !karte || !karte.classList.contains('afford')) throw new Error('nach „Rückgängig": ' + $('overlay').className);
  G('closeModal')();
});

/* ====================================================================== v125
   Anweisung des Autors: „Make settling a city … an animation where the city appears instantly and then the borders expand
   outward from there, with non linear speed but slightly slowing toward the end"; ebenso für ein beanspruchtes Feld, mit einer
   kleinen schwarzen Fahne statt der Stadt, die verblasst, wenn die Grenze ankommt; eine Peitsche auf der Stadt, die opfert;
   Armeen ziehen ihren Weg entlang, erst schneller, am Ende langsamer; alles nur bei „Langsam" und „Schnell".
   Ein Takt ist bei „Langsam" das 1,5-Fache von ANIM_MS – hier 150 s, damit kein echter Zeitgeber dazwischenkommt. */
const TAKT = 150000;
// Ein Spiel auf lauter Grasland: Griechenland (Mensch, Hauptstadt 6/4) gegen England (6/14)
const wiese = (kind, mehr) => {
  const S = G('newGame')(Object.assign({ seed: 5, players: [{ civ: 'griechenland', kind: 'human' }, { civ: 'england', kind: kind || 'human' }] }, mehr));
  SET('S', S); G('uiZuruecksetzen')();
  S.map.rows = S.map.rows.map(z => z.replace(/./g, 'G'));
  const ich = S.players.findIndex(p => p.civ === 'griechenland');
  S.cities.forEach(c => { c.r = 6; c.c = c.owner === ich ? 4 : 14; });
  S.armies = []; S.bought = {}; S.roads = {}; S.cur = ich;
  S.players.forEach(p => { p.res = { sci: 0, food: 200, coins: 200 }; });
  G('show')('screen-game'); G('closeModal')(); G('closeSheet')(); G('redraw')();
  return { S, ich, er: 1 - ich, cap: G('capitalOf')(S, ich) };
};
const knopf = label => { const b = $('sheet-body').querySelector(`[data-label="${label}"]`); if (!b) throw new Error('kein Knopf „' + label + '"'); return b; };
const mitte = (r, c) => G('hexCenter')(r, c, G('HEX'));
const sichtbar = el => { for (let x = el; x && x.getAttribute && x.id !== 'map'; x = x.parentNode) { const o = x.getAttribute('opacity'); if (o != null && +o < 0.02) return false; } return true; };
// Die volle Farbe jeder Grenze eines Reichs, die gerade zu sehen ist: ihre Stücke [außen, außen, innen, innen], als Text sortiert
const grenzeJetzt = pi => [...$('map').querySelectorAll(`[data-reich="${pi}"][fill-opacity="1"]`)].filter(sichtbar)
  .flatMap(el => el.getAttribute('d').split('Z').filter(Boolean)).sort();
const ecken = stueck => stueck.slice(1).split('L').map(p => p.split(',').map(Number));
// Wie weit reicht, was um (r, c) herum wächst? Der Teil der Grenze, der sich bewegt, liegt nicht auf den Ecken der Felder
const waechstBis = (r, c, pi) => {
  const [x, y] = mitte(r, c), g = $('map').querySelector('.bw-grenze');
  if (!g) return null;
  const teile = [...g.children].slice(1).filter(sichtbar).flatMap(t => [...t.querySelectorAll('[fill-opacity="1"]')]);
  return Math.max(0, ...teile.flatMap(el => el.getAttribute('d').split('Z').filter(Boolean).flatMap(t => ecken(t).slice(0, 2)))
    .map(([a, b]) => Math.hypot(a - x, b - y)));
};
const wieNeuGezeichnet = pi => { const ist = grenzeJetzt(pi).join(); G('redraw')(); const soll = grenzeJetzt(pi).join(); return ist === soll; };
const nurFallend = l => l.every((x, i) => !i || x < l[i - 1] + 1e-6);

step('v125: Stadt gründen – die Stadt steht sofort, ihre Grenze wächst aus ihr heraus, gegen Ende langsamer; danach steht genau die gewohnte Karte', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich } = wiese(), ort = [6, 9];                      // frei: berührt das eigene Gebiet nicht
    const davor = grenzeJetzt(ich);
    G('tapHex')(...ort); knopf('Stadt gründen').onclick();
    const st = G('cityAt')(S, ...ort), scheiben = () => [...$('map').querySelectorAll('circle[r="15"]')].filter(k => nahBei([+k.getAttribute('cx'), +k.getAttribute('cy')], mitte(...ort))).length;
    if (!st || scheiben() !== 1 || ![...$('map').querySelectorAll('[data-name]')].some(t => t.dataset.name === String(st.id))) throw new Error('die Stadt steht nicht gleich da');
    if ($('sheet').classList.contains('open') || G('ui').sel || $('map').querySelector('polygon[stroke="#ffffff"]')) throw new Error('Blatt oder Auswahl liegen darüber');
    // erst nur die Stadt: was wächst, liegt noch unter ihrer Scheibe; das alte Gebiet bleibt, wie es war
    bild(0.05 * TAKT); if (waechstBis(...ort, ich) > 16.2) throw new Error('wächst schon: ' + waechstBis(...ort, ich));
    if (davor.some(x => !grenzeJetzt(ich).includes(x))) throw new Error('die alte Grenze hat sich verändert');
    // dann in gleichen Zeitschritten: immer weiter, jeder Schritt kleiner als der davor
    const von = 0.12, bis = 0.97, weit = [];
    for (let i = 0; i <= 10; i++) { bild((von + (bis - von) * i / 10) * TAKT - (i === 10 ? 1 : 0)); weit.push(waechstBis(...ort, ich)); }
    const schritte = weit.slice(1).map((w, i) => w - weit[i]);
    if (!nurFallend(schritte) || schritte[9] <= 0 || schritte[9] > schritte[0] / 4 || schritte[7] < schritte[0] / 6) throw new Error('Tempo: ' + schritte.map(x => x.toFixed(1)).join(' '));
    if (Math.abs(weit[10] - Math.hypot(77.942, 15)) > 0.3) throw new Error('Ziel: ' + weit[10]);
    // die Stadt selbst bewegt sich dabei nicht, und am Ende läuft nichts mehr
    if (scheiben() !== 1) throw new Error('die Stadt ist fort');
    if (bild(1.0 * TAKT) || !wieNeuGezeichnet(ich) || $('map').querySelector('.bw-grenze')) throw new Error('am Ende steht nicht die gewohnte Grenze');
    console.log('       Halbmesser ' + weit.map(x => x.toFixed(0)).join(' → '));
  }));
});
step('v125: Gründen neben eigenem Gebiet – die Grenzen treffen sich und verschmelzen; auf und neben eigenen Ansprüchen ebenso', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich } = wiese(), ort = [6, 7];                      // Abstand 3: die Umländer berühren sich
    const vorher = grenzeJetzt(ich);
    G('tapHex')(...ort); knopf('Stadt gründen').onclick();
    bild(0.98 * TAKT);                                             // gerade angekommen: beide Seiten der Naht stehen noch
    const treffen = grenzeJetzt(ich).length;
    bild(1.25 * TAKT);
    const eins = grenzeJetzt(ich).length;
    if (treffen <= eins || eins >= vorher.length + 18 || !wieNeuGezeichnet(ich)) throw new Error('verschmelzen nicht: ' + [vorher.length, treffen, eins]);
    // auf einem beanspruchten Feld, ein zweites im Umland
    const zwei = wiese(), T = zwei.S; T.bought[zwei.ich] = ['6,9', '6,10', '2,2']; G('redraw')();
    G('tapHex')(6, 9); knopf('Stadt gründen').onclick();
    if (G('ui').lauf.liste[0].neu.size !== 5) throw new Error('neu sind ' + G('ui').lauf.liste[0].neu.size + ' Felder statt 5');
    for (let i = 0; i <= 25; i++) { bild((1.25 + i * 0.05) * TAKT); if (/NaN|undefined/.test($('map').innerHTML)) throw new Error('kein Bild'); }
    if (bild(2.6 * TAKT) || !wieNeuGezeichnet(zwei.ich)) throw new Error('auf einem Anspruch: am Ende nicht die gewohnte Grenze');
  }));
});
step('v125: Feld beanspruchen – eine schwarze Fahne springt in der Mitte auf, die Grenze wächst um das eine Feld, die Fahne verblasst dabei; auch Venedig', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const pruefe = ({ S, ich }, ort, ab) => {
      const [x, y] = mitte(...ort), n = G('claimsLeft')(S, ich);
      G('tapHex')(...ort); knopf('Feld beanspruchen').onclick();
      if (G('claimsLeft')(S, ich) !== n - 1 || $('sheet').classList.contains('open') || G('ui').sel) throw new Error('Blatt oder Auswahl stehen noch');
      const fahnen = () => [...$('map').querySelectorAll('.bw-feld')].filter(g => nahBei(g.getAttribute('transform').match(/[\d.]+/g).map(Number), [x, y]));
      const f = fahnen()[0], gross = () => +f.firstChild.getAttribute('transform').match(/scale\(([\d.]+)\)/)[1], da = () => +f.getAttribute('opacity');
      if (fahnen().length !== 1 || G('cityAt')(S, ...ort)) throw new Error('keine Fahne in der Mitte');
      const tuch = f.querySelector('path:last-child').getAttribute('fill');
      if ([1, 3, 5].some(i => parseInt(tuch.slice(i, i + 2), 16) > 40)) throw new Error('nicht schwarz: ' + tuch);
      const t = k => { const r = bild((ab + k) * TAKT); return [gross(), da(), waechstBis(...ort, ich), r]; };
      const klein = t(0.03), auf = t(0.12), steht = t(0.2), halb = t(0.5), kurz = t(0.8), an = t(0.85);
      if (!(klein[0] < 0.5 && auf[0] > 1.05 && Math.abs(steht[0] - 1) < 0.01)) throw new Error('springt nicht auf: ' + [klein[0], auf[0], steht[0]]);
      if (!(steht[1] === 1 && halb[1] === 1 && kurz[1] > 0.02 && kurz[1] < 0.5 && an[1] === 0)) throw new Error('verblasst nicht mit der Ankunft: ' + [steht[1], halb[1], kurz[1], an[1]]);
      if (!(steht[2] < 1 && halb[2] > 10 && halb[2] < 28 && kurz[2] > halb[2])) throw new Error('Grenze: ' + [steht[2], halb[2], kurz[2]]);
      const weit = [0, 1, 2, 3, 4, 5].map(i => { bild((ab + 0.2 + 0.13 * i) * TAKT - (i === 5 ? 1 : 0)); return waechstBis(...ort, ich); });
      if (!nurFallend(weit.slice(1).map((w, i) => w - weit[i])) || Math.abs(weit[5] - 30) > 0.3) throw new Error('Tempo oder Ziel: ' + weit.map(w => w.toFixed(1)));
      if (bild((ab + 1.1) * TAKT)) throw new Error('läuft weiter');
      return tuch;
    };
    const A = wiese(); A.S.players[A.ich].techs.kolonialismus = true; G('redraw')();
    const tuch = pruefe(A, [6, 6], 0);                              // neben eigenem Gebiet
    if (!wieNeuGezeichnet(A.ich)) throw new Error('am Ende nicht die gewohnte Grenze');
    // zwei kurz nacheinander: die erste läuft weiter, als die zweite beginnt
    G('tapHex')(2, 8); knopf('Feld beanspruchen').onclick();
    bild((1.1 + 0.5) * TAKT); const erste = waechstBis(2, 8, A.ich);
    G('tapHex')(2, 9); knopf('Feld beanspruchen').onclick();
    if ($('map').querySelectorAll('.bw-feld').length !== 2 || Math.abs(G('ui').lauf.liste.length - 2) > 0) throw new Error('die erste ist fort');
    if (![...$('map').querySelectorAll('.bw-grenze [fill-opacity="1"]')].some(el => ecken(el.getAttribute('d').split('Z')[0]).some(e => Math.abs(Math.hypot(e[0] - mitte(2, 8)[0], e[1] - mitte(2, 8)[1]) - erste) < 0.2))) throw new Error('die erste fängt von vorn an');
    bild(4 * TAKT); if (!wieNeuGezeichnet(A.ich)) throw new Error('zwei auf einmal: am Ende nicht die gewohnte Grenze');
    const V = expSpiel([['venedig', 'basis'], ['russland', 'basis']]), vi = V.cur, gebiet = G('reichsFelder')(V);
    const frei = V.map.rows.flatMap((z, r) => [...z].map((_, c) => [r, c])).find(([r, c]) => !G('claimSiteError')(V, r, c, gebiet) && !G('armyAt')(V, r, c));
    pruefe({ S: V, ich: vi }, frei, 4);
    console.log('       Tuch ' + tuch + ' · Griechenland mit Kolonialismus und Venedig');
  }));
});
step('v125: Sklaverei – über jeder Stadt, die opfert, knallt eine Peitsche, sonst nirgends; die Scheibe zuckt; „In allen Städten opfern" trifft alle', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich, cap } = wiese(), p = S.players[ich];
    p.techs.sklaverei = true; cap.pop = 4;
    const stadt = (id, r, c, pop) => ({ id, owner: ich, r, c, pop, cap: false, grown: 0, born: 0 });
    S.cities.push(stadt(801, 2, 3, 3), stadt(802, 9, 0, 2), stadt(803, 9, 9, 1)); G('redraw')();
    const peitschen = () => [...$('map').querySelectorAll('.bw-peitsche')].map(g => g.getAttribute('transform').match(/[\d.]+/g).map(Number));
    // wo die Spitze gerade ist: der Riemen läuft zu ihr hin und wieder zurück, sie liegt also in der Mitte seiner Punkte
    const spitze = (n = 0) => {
      const g = $('map').querySelectorAll('.bw-peitsche')[n], links = /scale\(-1,1\)/.test(g.firstChild.getAttribute('transform') || ''), pkt = ecken(g.querySelector('path[fill="#4a3220"]').getAttribute('d').replace('Z', ''));
      const [x, y] = pkt[pkt.length / 2]; return [links ? -x : x, y];
    };
    G('tapHex')(cap.r, cap.c); knopf('Bevölkerung opfern').onclick();
    if (cap.pop !== 3 || peitschen().length !== 1 || !nahBei(peitschen()[0], mitte(cap.r, cap.c))) throw new Error('keine Peitsche an der Hauptstadt: ' + JSON.stringify(peitschen()));
    if (!$('sheet').classList.contains('open')) throw new Error('das Stadtblatt ist zu');
    const ruht = () => /^translate\(-?0\.00,-?0\.00\)$/.test($('map').querySelector('.bw-stadt').getAttribute('transform')), e = G('ui').lauf.liste[0], t = k => bild(e.ab - 5e6 + k * TAKT);
    t(0.1); const holt = Math.hypot(...spitze()); if (!ruht()) throw new Error('zuckt vor dem Knall');
    t(0.4); const trifft = Math.hypot(...spitze());
    t(0.44); if (ruht()) throw new Error('die Stadt zuckt nicht');
    if (!(holt > 60 && trifft < 24)) throw new Error('trifft nicht: Spitze erst ' + holt.toFixed(0) + ', beim Knall ' + trifft.toFixed(0) + ' von der Stadt');
    if (t(0.86) || +$('map').querySelector('.bw-peitsche').getAttribute('opacity') !== 0 || !ruht()) throw new Error('vergeht nicht');
    // alle Städte: jede, in der es geht – die mit 1 Bevölkerung und die, die schon geopfert hat, nicht –, dicht nacheinander
    G('closeSheet')(); $('a-abil').onclick(); knopf('In allen Städten opfern').onclick();
    const alle = G('ui').lauf.liste;
    if (alle.map(x => x.id).join() !== '801,802' || alle.some(x => x.art !== 'peitsche') || !(alle[1].ab > alle[0].ab && alle[1].ab - alle[0].ab < 0.2 * TAKT)) throw new Error('alle: ' + JSON.stringify(alle));
    // am linken Kartenrand kommt sie von rechts, sonst wäre die Hand außerhalb der Karte
    bild(alle[1].ab - 5e6 + 0.1 * TAKT);
    if (!(spitze(0)[0] < 0 && spitze(1)[0] > 0)) throw new Error('Seite: ' + spitze(0) + ' / ' + spitze(1));
    // Wachsen und Bauen knallen nicht
    G('closeSheet')(); bild(9 * TAKT); G('tapHex')(cap.r, cap.c); knopf('Bevölkerungswachstum').onclick(); knopf('Armee bauen').onclick();
    if (G('ui').lauf || $('map').querySelector('.bw-peitsche')) throw new Error('Peitsche ohne Opfer');
    console.log(`       Spitze ${holt.toFixed(0)} → ${trifft.toFixed(0)} Einheiten von der Stadtmitte (Scheibe 15) · dann 2 Städte auf einmal`);
  }));
});
step('v125: Opfern in einer Stadt, die das Blatt verdeckt – es weicht aus, bis die Peitsche verklungen ist, und kommt wieder; verdeckt es sie nicht, bleibt es stehen', () => {
  mitAnimation(100000, () => mitUhr(uhr => mitFilm(bild => {
    const { S, ich, cap } = wiese(), blatt = $('sheet'), weg = () => blatt.classList.contains('weg');
    S.players[ich].techs.sklaverei = true; cap.pop = 9;
    const opfern = () => { cap.sacrificed = 0; G('tapHex')(cap.r, cap.c); knopf('Bevölkerung opfern').onclick(); return G('ui').lauf.liste.slice(-1)[0]; };
    // hier misst jedes Element gleich groß – das Blatt liegt also über allem
    const e = opfern(), ende = e.ab - 5e6 + 0.85 * TAKT;
    if (!weg() || !blatt.classList.contains('open') || e.ab - 5e6 !== G('BW_BLATT_MS')) throw new Error('weicht nicht aus: ' + blatt.className);
    uhr(ende - 1); if (!weg()) throw new Error('kommt zu früh wieder');
    uhr(1); if (weg() || !blatt.classList.contains('open') || !knopf('Bevölkerung opfern').disabled) throw new Error('kommt nicht wieder: ' + blatt.className);
    // wer inzwischen etwas anderes antippt, hat dessen Blatt; geschlossen bleibt geschlossen
    bild(2 * TAKT); opfern(); if (!weg()) throw new Error('weicht nicht noch einmal aus');
    G('tapHex')(2, 9); if (weg() || !knopf('Stadt gründen')) throw new Error('das neue Blatt ist nicht da');
    uhr(3 * TAKT); if (weg() || !knopf('Stadt gründen')) throw new Error('danach: ' + blatt.className);
    bild(4 * TAKT); opfern(); G('closeSheet')(); uhr(3 * TAKT); if (weg() || blatt.classList.contains('open')) throw new Error('geht wieder auf');
    // daneben bleibt es, wo es ist
    bild(6 * TAKT); blatt.getBoundingClientRect = () => ({ left: 2000, top: 0, width: 300, height: 300 });
    try { opfern(); if (weg() || !blatt.classList.contains('open')) throw new Error('weicht ohne Grund aus'); } finally { delete blatt.getBoundingClientRect; }
    if (!/\.sheet\.open\.weg\{transform:translateY\(130%\)/.test(fs.readFileSync(__dirname + '/css/style.css', 'utf8'))) throw new Error('Stil fehlt');
  })));
});
step('v125: eine Armee zieht ihren Weg Feld für Feld – erst schneller, dann langsamer, um ein Hindernis herum; danach steht sie wie immer', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich } = wiese(), a = { id: 7301, owner: ich, r: 9, c: 6, mp: 11, born: 0 };
    S.map.rows = S.map.rows.map((z, r) => r > 5 ? z.slice(0, 8) + 'M' + z.slice(9) : z);      // ein Meerarm von unten bis Zeile 6
    S.armies = [a]; G('redraw')();
    const ziel = [9, 10], weg = G('armyPath')(S, a, ...ziel);
    if (!weg || weg.length < 8) throw new Error('kein Umweg: ' + JSON.stringify(weg));
    G('tapHex')(9, 6); knopf('Armee bewegen').onclick(); G('tapHex')(...ziel);
    if (a.r !== 9 || a.c !== 10 || armeeGezeichnet(...ziel, ich) || armeeGezeichnet(9, 6, ich)) throw new Error('steht zusätzlich still');
    if (!nahBei(armeeZieht()[0], mitte(9, 6)) || $('map').querySelector('.anim-spur')) throw new Error('beginnt nicht, wo sie stand, oder zieht eine Spur');
    const dauer = G('ui').lauf.liste[0].dauer, N = 60, orte = [];
    for (let i = 0; i <= N; i++) { bild(dauer * TAKT * i / N); orte.push(armeeZieht()[0]); }
    // jedes Feld des Wegs, in dieser Reihenfolge, und nie eines daneben
    const feld = ([x, y]) => S.map.rows.flatMap((z, r) => [...z].map((_, c) => [r, c])).reduce((b, f) => { const d = Math.hypot(...mitte(...f).map((v, j) => v - [x, y][j])); return d < b.d ? { d, f } : b; }, { d: 1e9 }).f.join('/');
    const besucht = orte.map(feld).filter((f, i, l) => !i || f !== l[i - 1]);
    if (besucht.join(' ') !== weg.map(f => f.join('/')).join(' ')) throw new Error('Weg: ' + besucht.join(' ') + ' statt ' + weg.map(f => f.join('/')).join(' '));
    // Tempo: bis zur Mitte immer schneller, danach immer langsamer
    const v = orte.slice(1).map((o, i) => Math.hypot(o[0] - orte[i][0], o[1] - orte[i][1])), glatt = [0, 1, 2, 3, 4, 5].map(i => v.slice(i * 10, i * 10 + 10).reduce((x, y) => x + y));
    if (!(glatt[0] < glatt[1] && glatt[1] < glatt[2] && glatt[3] > glatt[4] && glatt[4] > glatt[5]) || v[0] > 1 || v[N - 1] > 1) throw new Error('Tempo: ' + glatt.map(x => x.toFixed(0)).join(' '));
    if (!nahBei(orte[N], mitte(...ziel)) || bild(dauer * TAKT + 1)) throw new Error('kommt nicht an');
    // der Punkt für übrige Bewegung zieht mit; nach dem nächsten Zeichnen steht sie wie jede Armee
    if (a.mp <= 0 || !$('map').querySelector('.anim-armee circle')) throw new Error('der Punkt fehlt');
    G('redraw')(); if (armeeZieht().length || !armeeGezeichnet(...ziel, ich)) throw new Error('nach dem Zeichnen');
    console.log('       ' + besucht.join(' → ') + ' · je Sechstel der Zeit ' + glatt.map(x => x.toFixed(0)).join(' '));
  }));
});
step('v125: weiterziehen, bevor sie da ist – von dort, wo sie gerade ist; ein Zeichnen zwischendurch ändert nichts; über einer Stadt liegt sie oben', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich } = wiese(), a = { id: 7302, owner: ich, r: 2, c: 2, mp: 6, born: 0 };
    S.armies = [a]; G('redraw')();
    const ziehen = (r, c) => { G('ui').army = a; G('tapHex')(r, c); };
    ziehen(2, 5); const e = G('ui').lauf.liste[0];
    bild(0.5 * e.dauer * TAKT); const hier = armeeZieht()[0];
    G('redraw')(); G('tapHex')(9, 9); if (!nahBei(armeeZieht()[0], hier)) throw new Error('springt beim Zeichnen');
    ziehen(4, 6);
    if (!nahBei(armeeZieht()[0], hier, 2) || armeeZieht().length !== 1 || a.r !== 4) throw new Error('springt beim Weiterziehen: ' + hier + ' → ' + armeeZieht()[0]);
    if (bild(4 * TAKT) || !nahBei(armeeZieht()[0], mitte(4, 6))) throw new Error('kommt nicht am zweiten Ziel an');
    // Luftwaffe über eine fremde Stadt hinweg: über deren Scheibe gezeichnet, sonst darunter
    const oben = () => { const g = $('map').querySelector('.anim-armee'), k = [...$('map').querySelectorAll('circle[r="15"]')].pop(); return !!(k.compareDocumentPosition(g) & 4); };
    a.r = 6; a.c = 12; a.mp = 9; G('redraw')(); ziehen(6, 11); if (oben()) throw new Error('liegt über den Städten');
    bild(6 * TAKT); a.r = 6; a.c = 12; a.mp = 9; S.players[ich].techs.luftwaffe = true; G('redraw')(); ziehen(6, 16);
    if (!oben() || !G('ui').lauf.liste[0].weg.some(([r, c]) => r === 6 && c === 14)) throw new Error('fliegt nicht über der Stadt');
  }));
});
step('v125: „Schnell" braucht zwei Drittel der Zeit; bei „Keine", reduzierter Bewegung und auf dem Analysebrett steht gleich das Ergebnis, wie bis v124', () => {
  // gründen, beanspruchen, opfern, ziehen – und nach jeder Aktion, was sich bewegt und wie lange
  const alles = () => {
    const { S, ich, cap } = wiese(), p = S.players[ich], out = [];
    p.techs.kolonialismus = p.techs.sklaverei = true; cap.pop = 3; S.armies = [{ id: 7303, owner: ich, r: 2, c: 2, mp: 3, born: 0 }]; G('redraw')();
    const merke = () => { const L = G('ui').lauf; out.push(L ? L.liste.map(e => e.art + ':' + Math.round(e.takt * e.dauer / 1000)).join() : ''); };
    G('tapHex')(6, 9); knopf('Stadt gründen').onclick(); merke(); G('ui').lauf = null;
    G('tapHex')(1, 12); knopf('Feld beanspruchen').onclick(); merke(); const blatt = $('sheet').classList.contains('open'); G('ui').lauf = null;
    G('tapHex')(cap.r, cap.c); knopf('Bevölkerung opfern').onclick(); merke(); G('ui').lauf = null;
    G('tapHex')(2, 2); knopf('Armee bewegen').onclick(); G('tapHex')(2, 5); merke();
    const still = !$('map').querySelector('.bw-grenze, .bw-feld, .bw-peitsche, .anim-armee'), da = armeeGezeichnet(2, 5, ich) && !!G('cityAt')(S, 6, 9) && S.bought[ich].includes('1,12') && cap.pop === 2;
    G('closeSheet')(); G('ui').lauf = null;
    return { out, still, da, blatt };
  };
  const lauf = (stufe, ms = 100000) => mitAnimation(ms, () => mitFilm(alles), stufe);
  const langsam = lauf('langsam'), schnell = lauf('schnell'), zahl = o => o.out.map(x => +x.split(':')[1]);
  if (langsam.out.map(x => x.split(':')[0]).join() !== 'stadt,feld,peitsche,zug' || langsam.still || langsam.blatt) throw new Error('langsam: ' + JSON.stringify(langsam));
  if (zahl(langsam).some((n, i) => Math.abs(n / zahl(schnell)[i] - 1.5) > 0.02)) throw new Error('schnell: ' + schnell.out + ' statt zwei Drittel von ' + langsam.out);
  // in Sekunden beim echten ANIM_MS (900): alles zwischen 0,7 und 1,6 s – zu merken, aber nicht zum Warten
  if (zahl(langsam).some(n => n * 9 < 700 || n * 9 > 1700)) throw new Error('Dauer: ' + zahl(langsam).map(n => n * 9 + ' ms'));
  const ruhig = o => o.still && o.da && o.blatt && o.out.every(x => !x);
  if (!ruhig(lauf('aus'))) throw new Error('„Keine": ' + JSON.stringify(lauf('aus')));
  const mm = window.matchMedia;
  window.matchMedia = q => ({ matches: /reduce/.test(q) });
  try { if (!ruhig(lauf('langsam'))) throw new Error('reduzierte Bewegung'); } finally { window.matchMedia = mm; }
  const an = G('AN');
  SET('AN', {}); try { if (!mitAnimation(100000, () => !G('bwAn')())) throw new Error('auf dem Analysebrett'); } finally { SET('AN', an); }
  console.log('       in Millisekunden bei „Langsam": ' + langsam.out.map(x => x.split(':')[0] + ' ' + x.split(':')[1] * 9).join(', '));
});
step('v125: der Zug einer KI – dieselben Bewegungen in ihren Szenen, die Szene wartet darauf; Spur entlang des Wegs, kein Gold über der wachsenden Grenze', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich, er } = wiese('bot'), echt = G('botTurn'), heim = G('capitalOf')(S, er), p = S.players[er];
    p.techs.kolonialismus = p.techs.sklaverei = true; heim.pop = 4;
    S.armies = [{ id: 7304, owner: er, r: 6, c: 14, mp: 0, born: 0 }];         // steht in der Hauptstadt, Bewegung erst im Zug
    SET('botTurn', (X, i) => {
      if (i !== er) return;
      G('foundCity')(X, i, 6, 11); G('claimTile')(X, i, 2, 9); G('sacrifice')(X, i, heim);
      const a = X.armies.find(q => q.id === 7304); a.mp = 3; G('moveArmy')(X, a, 9, 14);
    });
    const takte = [], zeitgeber = window.setTimeout;
    window.setTimeout = (f, ms) => { if (f === G('animNext')) takte.push(ms / TAKT); return 0; };
    let zeit = 0;
    try {
      zugEnde(); if (!G('ui').anim) zugEnde();
      const L = G('ui').anim; if (!L || S.cur !== er) throw new Error('kein Nachspiel');
      if (L.szenen.map(s => s.art).join() !== 'gruenden,feld,opfer,zug') throw new Error('Szenen: ' + L.szenen.map(s => s.art));
      const da = q => $('map').querySelectorAll(q).length;
      // gründen: die Grenze wächst, weder Gold noch Ring; ein Zeichnen dazwischen setzt fort
      if (!da('.bw-grenze') || goldFelder() || da('.anim-ring')) throw new Error('gründen');
      bild(0.5 * TAKT); const w = waechstBis(6, 11, er); G('redraw')(); if (Math.abs(waechstBis(6, 11, er) - w) > 0.1 || !(w > 20 && w < 79)) throw new Error('nach dem Zeichnen: ' + w);
      zeit = 2; bild(zeit * TAKT); G('animNext')();
      if (da('.bw-feld') !== 1 || goldFelder()) throw new Error('beanspruchen: keine Fahne');
      zeit = 4; bild(zeit * TAKT); G('animNext')();
      if (da('.bw-peitsche') !== 1 || da('.bw-stadt') !== 1 || $('map').querySelector('.anim-marke').textContent !== '−1' || goldFelder() !== 1) throw new Error('opfern: keine Peitsche');
      zeit = 6; bild(zeit * TAKT); G('animNext')();
      const spur = () => $('map').querySelector('.anim-spur').getAttribute('points').split(' ').length;
      const weg = G('ui').anim.szenen[3].lauf.liste[0].weg; if (weg.length !== 4 || spur() > 2) throw new Error('ziehen: ' + JSON.stringify(weg));
      bild((zeit + 0.4) * TAKT); const halb = spur(); bild((zeit + 2) * TAKT);
      if (!(halb > 2 && spur() > halb) || !nahBei(armeeZieht()[0], mitte(9, 14)) || goldFelder() !== 1) throw new Error('die Spur folgt nicht: ' + [halb, spur()]);
      // jede Szene dauert, bis ihre Bewegung vorbei ist und noch etwas dazu
      const L2 = L.szenen.map(s => G('bwDauer')(s.lauf));
      if (takte.length !== 4 || takte.some((x, i) => x < L2[i] + 0.19) || Math.abs(takte[3] - 1.4) > 0.01) throw new Error('Takt: ' + takte.map(x => x.toFixed(2)) + ' zu ' + L2.map(x => x.toFixed(2)));
      G('endAnim')();
      if (G('ui').anim || $('map').querySelector('.anim-armee, .bw-feld, .bw-peitsche, .bw-grenze')) throw new Error('danach steht noch etwas');
      if (S.cur !== ich) throw new Error('nicht wieder dran');
      console.log('       Takte je Szene ' + takte.map(x => x.toFixed(2)).join(' ') + ' (bis v124: 1 1 1 1.4)');
    } finally { window.setTimeout = zeitgeber; SET('botTurn', echt); }
  }));
});
step('v125: „Zug beenden", eine neue Partie und „Rückgängig" beenden, was sich noch bewegt; das Fenster von Kapitel 1 zeigt das Gründen wie das Spiel', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich } = wiese(), a = { id: 7305, owner: ich, r: 2, c: 2, mp: 3, born: 0 };
    S.armies = [a]; G('ui').army = a; G('tapHex')(2, 5);
    if (!armeeZieht().length) throw new Error('Voraussetzung');
    G('ui').confirmedEnd = true; $('a-end').onclick();
    if (G('ui').lauf || armeeZieht().length || S.cur === ich) throw new Error('nach „Zug beenden"');
    // eine neue Partie, während sich noch etwas bewegt
    const B = wiese(); G('tapHex')(6, 9); knopf('Stadt gründen').onclick(); wiese(); if (G('ui').lauf || $('map').querySelector('.bw-grenze') || bild(0.1 * TAKT)) throw new Error('nach einer neuen Partie');
    // Rückgängig tauscht den Spielstand aus
    G('prefs').zurueck = true;
    const S1 = lehrStart(1); lehrWeg('start1');
    S1.players[S1.cur].res = { sci: 0, food: 40, coins: 0 }; G('redraw')();
    const platz = S1.map.rows.flatMap((z, r) => [...z].map((_, c) => [r, c])).find(([r, c]) => !G('canFound')(S1, S1.cur, r, c));
    G('tapHex')(...platz); knopf('Stadt gründen').onclick(); if (!G('ui').lauf) throw new Error('Voraussetzung 2');
    $('hud-undo').onclick();
    if (G('ui').lauf || $('map').querySelector('.bw-grenze') || G('cityAt')(G('S'), ...platz)) throw new Error('nach „Rückgängig"');
    // Kapitel 1: erst die Stadt, dann ihre Grenze
    lehrStart(1); while (!/bringt auch sie den Ertrag/.test(G('ui').lehr.offen.schritte[G('ui').lehr.schritt || 0].text)) $('lpop-ok').onclick();
    const [g, dauer, zeichne] = lfRechnen(G('ui').lehr.offen.schritte[G('ui').lehr.schritt]);
    const weite = t => { zeichne(t); const el = [...g.querySelectorAll('.bw-grenze > g:not(:first-child) [fill-opacity="1"]')].filter(sichtbar), x = mitte(3, 4); return Math.max(0, ...el.flatMap(e => e.getAttribute('d').split('Z').filter(Boolean).flatMap(q => ecken(q))).map(q => Math.hypot(q[0] - x[0], q[1] - x[1]))); };
    zeichne(100); const vorher = lfBild(g).staedte.length; zeichne(230); const gleichDa = lfBild(g).staedte.length;
    if (vorher !== 1 || gleichDa !== 3 || !(weite(250) < 17 && weite(500) > 30 && weite(500) < 75 && weite(800) > weite(500))) throw new Error('Fenster: ' + [vorher, gleichDa, weite(250), weite(500), weite(800)]);
    G('lehrAus')();
  }));
  frischesSpiel();
});

/* ====================================================================== v126
   Anweisung des Autors: „Make some animations for the wonders please, where each wonder (upon being built) briefly appears as
   being constructed (in the city), then it fades out. Each animation specific to the wonder"; dazu „Make sure not to add any
   ui texts/explanations i didn't ask for". Und gemeldet: Der Ertrag des nächsten Zugs rechnete mit dem Ereignis von jetzt. */
// Auf der Wiese, mit Weltwundern: `pool` gibt es zu bauen; `bauen` geht den Weg über die Karte und die Blätter
const wunderWiese = (pool, kind) => {
  const W = wiese(kind, { wonders: true }), { S, ich, cap } = W;
  S.players[ich].res.coins = 900; cap.pop = 3; S.wpool = { 1: pool, 2: [], 3: [] };
  const zweite = { id: 811, owner: ich, r: 9, c: 9, pop: 2, cap: false, grown: 0, born: 0 };
  S.cities.push(zweite); G('redraw')();
  const bauen = (k, ort = cap) => {
    G('tapHex')(ort.r, ort.c); knopf('Weltwunder bauen').onclick();
    const b = $('sheet-body').querySelector(`[data-w="${k}"]`); if (!b || b.disabled) throw new Error(k + ' ist nicht zu bauen');
    b.onclick(); if (!S.wonders.some(w => w.k === k && w.cityId === ort.id)) throw new Error(k + ' steht nicht');
  };
  return Object.assign(W, { zweite, bauen });
};
const amBau = () => [...$('map').querySelectorAll('.bw-wunder')].filter(sichtbar).map(g => g.dataset.k).join();
const deckt = q => [...$('map').querySelectorAll(q)].map(g => +g.getAttribute('opacity'));
// Wie viele Formen einer Zeichnung gerade zu sehen sind
const formen = g => [...g.querySelectorAll('path, rect, circle, ellipse')].filter(el => {
  for (let x = el; x !== g; x = x.parentNode) if (x.tagName === 'defs' || x.getAttribute('display') === 'none' || +(x.getAttribute('opacity') || 1) < 0.02) return false;
  return true;
}).length;
// Alles, was auf der Seite zu lesen ist, auch was vorgelesen wird
const allerText = () => [window.document.body.textContent, ...[...window.document.querySelectorAll('[title],[aria-label]')].map(el => el.getAttribute('title') + '|' + el.getAttribute('aria-label'))].join('¶').replace(/\s+/g, ' ');

step('v126: jedes Weltwunder hat seine eigene Zeichnung – erst wenig, dann mehr, dann ganz; in keinem Augenblick ein kaputter Wert, nirgends Schrift', () => {
  const alle = G('WONDERS').map(w => w.k), BAU = G('WUNDER_BAU'), fertig = new Set(), wachsen = [];
  if (Object.keys(BAU).sort().join() !== alle.slice().sort().join()) throw new Error('gezeichnet: ' + Object.keys(BAU));
  for (const k of alle) {
    const g = G('svgEl')('g'), b = G('wuBaukasten')(g), n = []; BAU[k](b);
    for (let i = 0; i <= 66; i++) {
      b.setze(i / 40, i / 40 * 1.5); n.push(formen(g));
      const falsch = [...g.querySelectorAll('*')].flatMap(el => [...el.attributes]).find(a => /NaN|undefined|Infinity|null/.test(a.value));
      if (falsch) throw new Error(`${k} bei ${i / 40}: ${falsch.name}="${falsch.value}"`);
      if (i === 40) fertig.add(g.innerHTML.replace(/wu-\d+/g, ''));
    }
    if (!(n[2] < n[20] && n[20] < n[40])) throw new Error(`${k} entsteht nicht: ${n[2]} → ${n[20]} → ${n[40]} Formen`);
    if (g.querySelector('text, title, desc, image')) throw new Error(k + ': Schrift oder Bild darin');
    wachsen.push(`${k} ${n[2]}/${n[20]}/${n[40]}`);
  }
  if (fertig.size !== alle.length) throw new Error('zwei Wunder sehen gleich aus');
  console.log('       Formen am Anfang/zur Hälfte/fertig: ' + wachsen.join(', '));
});
step('v126: ein Weltwunder bauen – es entsteht in seiner Stadt, steht, verblasst; Scheibe, Name und Auswahl machen ihm Platz und sind danach wieder da; kein Wort dazu', () => {
  const bau = (stufe, ms) => mitAnimation(100000, () => mitFilm(bild => {
    const { cap, bauen } = wunderWiese(['zeus']); $('toast').textContent = ''; $('toast').classList.remove('show'); bauen('zeus');
    if (ms != null) bild(ms * TAKT);
    if ($('toast').textContent || $('toast').classList.contains('show')) throw new Error('eine Meldung: ' + $('toast').textContent);
    return { cap, bild, text: allerText(), karte: [...$('map').querySelectorAll('text')].map(t => t.textContent).join() };
  }), stufe);
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich, cap, bauen } = wunderWiese(['zeus', 'mauer']);
    S.armies = [{ id: 7306, owner: ich, r: cap.r, c: cap.c, mp: 1, born: 0 }, { id: 7307, owner: ich, r: 2, c: 2, mp: 1, born: 0 }]; bauen('zeus');
    const g = $('map').querySelector('.bw-wunder'), [x, y] = g.getAttribute('transform').match(/translate\((-?[\d.]+),(-?[\d.]+)\)/).slice(1).map(Number), m = mitte(cap.r, cap.c);
    if ($('map').querySelectorAll('.bw-wunder').length !== 1 || g.dataset.k !== 'zeus' || !nahBei([x, y - 15], m)) throw new Error('nicht in der Stadt: ' + [x, y] + ' statt ' + m);
    if (amBau() || deckt('.bw-weicht').join() !== '1,1,1,1') throw new Error('steht schon: ' + deckt('.bw-weicht'));      // Armee, Scheibe, Name, Auswahl
    const symbol = G('SYM')[G('civOf')(S.players[ich]).sym], sterne = q => [...$('map').querySelectorAll(q)].filter(t => t.textContent === symbol).length;
    if (sterne('.bw-weicht text') !== 2 || sterne('text') !== 4) throw new Error('die Armee in der Stadt weicht nicht, oder eine andere auch: ' + [sterne('.bw-weicht text'), sterne('text')]);      // je Umriss und Füllung
    if (!$('map').querySelector('.bw-weicht circle[r="15"]') || !$('map').querySelector('.bw-weicht [data-name]') || !$('map').querySelector('.bw-weicht polygon[stroke="#ffffff"]')) throw new Error('was Platz macht, fehlt');
    const da = () => +g.getAttribute('opacity'), ab = G('ui').lauf.liste[0].ab - 5e6, zeig = t => bild(ab + t * TAKT);      // erst weicht das Blatt aus
    zeig(0.12); if (amBau() !== 'zeus' || da() !== 1 || deckt('.bw-weicht').some(o => o)) throw new Error('beginnt nicht: ' + deckt('.bw-weicht'));
    // im Bau wird es mehr; ein Zeichnen dazwischen setzt fort, was zu sehen war; gesperrt ist nichts
    const bild1 = () => $('map').querySelector('.bw-wunder').innerHTML.replace(/wu-\d+/g, '');
    const wenig = formen(g); zeig(0.8); const mitten = bild1(), halb = formen(g); G('redraw')(); if (bild1() !== mitten) throw new Error('springt beim Zeichnen');
    G('tapHex')(2, 9); if (bild1() !== mitten || !knopf('Stadt gründen')) throw new Error('sperrt die Karte');
    G('tapHex')(cap.r, cap.c); zeig(1.5); const ganz = formen($('map').querySelector('.bw-wunder')); if (!(wenig < halb && halb < ganz) || bild1() === mitten || amBau() !== 'zeus') throw new Error('wächst nicht: ' + [wenig, halb, ganz]);
    // es steht noch fast ein Drittel der Zeit, dann verblasst es, und die Stadt kommt wieder
    const w = $('map').querySelector('.bw-wunder'), sicht = t => { const weiter = zeig(t); return [+w.getAttribute('opacity'), deckt('.bw-weicht')[0], weiter]; };
    if (sicht(2.05).join() !== '1,0,true') throw new Error('steht nicht: ' + sicht(2.05));
    const [a, b] = sicht(2.275); if (!(a > 0.4 && a < 0.6 && Math.abs(a + b - 1) < 0.01)) throw new Error('verblasst nicht: ' + [a, b]);
    if (sicht(2.45).join() !== '0,1,false' || deckt('.bw-weicht').some(o => o !== 1)) throw new Error('am Ende: ' + sicht(2.45) + ' ' + deckt('.bw-weicht'));
    G('redraw')(); if ($('map').querySelector('.bw-wunder, .bw-weicht') || G('ui').lauf) throw new Error('nach dem Zeichnen noch da');
    // ein Bau, der nicht geht, zeigt nichts
    S.players[S.cur].res = { sci: 0, food: 50, coins: 0 }; G('mitBewegung')(() => G('buildWonder')(S, S.cur, cap, 'mauer')); if (G('ui').lauf) throw new Error('ohne Bau');
  }));
  // kein Wort: alles Lesbare der Seite ist mit und ohne Animation dasselbe – mitten im Bau und danach
  const ohne = bau('aus');
  for (const ms of [0.8, 1.8, 3]) { const mit = bau('langsam', ms); if (mit.text !== ohne.text || mit.karte !== ohne.karte) throw new Error('andere Texte bei ' + ms + ' Takten'); }
});
step('v126: am Kartenrand rückt das Wunder ganz herein; auf kleinen Bildschirmen wird es größer, aber nicht beliebig', () => {
  mitAnimation(100000, () => mitFilm(() => {
    const { S, ich, cap } = wunderWiese([]), [px, py, pb, ph] = G('BW_WUNDER_PLATZ'), svg = $('map').querySelector('svg') || $('map'), box = Object.getPrototypeOf(svg).getBoundingClientRect;
    const [breite, hoehe] = ($('map').querySelector('#world').ownerSVGElement).getAttribute('viewBox').split(' ').slice(2).map(Number);
    const stellen = (r, c) => {
      S.wonders = []; G('ui').lauf = null; cap.r = r; cap.c = c; G('mitBewegung')(() => { S.wonders.push({ k: 'taj', lvl: 2, owner: ich, cityId: cap.id, r, c }); }); G('redraw')();
      const [x, y, s] = $('map').querySelector('.bw-wunder').getAttribute('transform').match(/-?[\d.]+/g).map(Number); return { x, y, s, kasten: [x + px * s, y + py * s, x + (px + pb) * s, y + (py + ph) * s] };
    };
    const H = S.map.rows.length - 1, B = S.map.rows[0].length - 1, orte = [[0, 0], [0, B], [H, 0], [H, B], [5, 9]];
    for (const [r, c] of orte) { const { kasten: [a, b, e, f] } = stellen(r, c); if (a < -0.2 || b < -0.2 || e > breite + 0.2 || f > hoehe + 0.2) throw new Error(`auf ${r}/${c} ragt es hinaus: ` + [a, b, e, f].map(Math.round) + ` von ${breite}×${hoehe}`); }
    if (!nahBei([stellen(5, 9).x, stellen(5, 9).y - 15], mitte(5, 9))) throw new Error('in der Mitte sitzt es nicht über der Stadt');
    // Maßstab: so groß wie gewünscht, solange es zwischen den Grenzen liegt
    const vorher = window.Element.prototype.getBoundingClientRect, s = [];
    try { for (const k of [2, 0.8, 0.3]) { window.Element.prototype.getBoundingClientRect = () => ({ width: breite * k, height: hoehe * k, left: 0, top: 0 }); s.push(stellen(5, 9).s); } } finally { window.Element.prototype.getBoundingClientRect = vorher; }
    const [klein, gross] = G('BW_WUNDER_GROSS'); if (s[0] !== klein || !(s[1] > klein && s[1] < gross) || s[2] !== gross) throw new Error('Maßstab: ' + s);
    console.log('       Maßstab ' + s.join(' / ') + ' bei 2 / 0,8 / 0,3 Bildpunkten je Einheit');
  }));
});
step('v126: das Blatt macht dem Wunder Platz und kommt wieder; eine kostenlose Technologie wird erst danach gewählt, und nur, solange es noch derselbe Zug ist', () => {
  const titel = () => $('overlay').classList.contains('show') ? $('ov-title').textContent : '';
  mitAnimation(100000, () => mitUhr(uhr => mitFilm(bild => {
    const blatt = $('sheet'), weg = () => blatt.classList.contains('weg');
    // hier misst jedes Element gleich groß – das Blatt liegt also über allem
    let W = wunderWiese(['bibliothek', 'zeus']); W.bauen('bibliothek');
    const e = G('ui').lauf.liste[0], ende = e.ab - 5e6 + 2.45 * TAKT;
    if (e.ab - 5e6 !== G('BW_BLATT_MS') || !weg() || !blatt.classList.contains('open') || titel()) throw new Error('weicht nicht aus: ' + [e.ab - 5e6, blatt.className, titel()]);
    if (!/Athen/.test($('sheet-body').querySelector('h3').textContent)) throw new Error('nicht das Blatt der Stadt');
    uhr(ende - 1); if (!weg() || titel()) throw new Error('zu früh: ' + titel());
    uhr(1); if (weg() || titel() !== G('WONDER_BY_KEY').bibliothek.n) throw new Error('danach: ' + [blatt.className, titel()]);
    if (!G('freePick')(W.S.players[W.ich])) throw new Error('nichts zu wählen');
    G('closeModal')();
    // Ist gerade ein anderes Fenster offen, wartet die Wahl, bis es zu ist
    bild(3 * TAKT); W = wunderWiese(['bibliothek']); W.bauen('bibliothek'); G('worldModal')(); const welt = titel();
    uhr(2.6 * TAKT); if (titel() !== welt) throw new Error('legt sich über ein anderes Fenster: ' + titel());
    G('closeModal')(); uhr(400); if (titel() !== G('WONDER_BY_KEY').bibliothek.n) throw new Error('kommt danach nicht: ' + titel());
    G('closeModal')();
    // Ist der Zug vorbei, fragt niemand mehr – schon gar nicht den nächsten Spieler
    bild(8 * TAKT); W = wunderWiese(['bibliothek']); W.bauen('bibliothek'); G('ui').confirmedEnd = true; $('a-end').onclick();
    G('addFreePick')(W.S, W.er, { n: 1, unlockedOnly: true, why: 'Test' });
    if (W.S.cur !== W.er || !G('freePick')(W.S.players[W.er])) throw new Error('Voraussetzung: der Zug endet, und auch der Nächste hat eine Wahl'); G('closeModal')(); uhr(2.6 * TAKT);
    if (titel()) throw new Error('fragt den nächsten Spieler: ' + titel());
    // Verdeckt das Blatt es nicht, bleibt es stehen
    bild(14 * TAKT); W = wunderWiese(['zeus']); blatt.getBoundingClientRect = () => ({ left: 2000, top: 0, width: 300, height: 300 });
    try { W.bauen('zeus'); if (weg() || !blatt.classList.contains('open')) throw new Error('weicht ohne Grund aus'); } finally { delete blatt.getBoundingClientRect; }
    G('closeSheet')();
  })));
  // ohne Animation wie bis v125: die Wahl gleich
  mitAnimation(100000, () => { wunderWiese(['bibliothek']).bauen('bibliothek'); if (titel() !== G('WONDER_BY_KEY').bibliothek.n || $('sheet').classList.contains('weg')) throw new Error('„Keine": ' + titel()); G('closeModal')(); G('closeSheet')(); }, 'aus');
});
step('v126: der Zug einer KI oder eines Bots – auch dort entsteht das Wunder, ohne Ring und Gold, und die Szene wartet, bis es verblasst ist', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    const { S, ich, er } = wiese('bot', { wonders: true }), echt = G('botTurn'), heim = G('capitalOf')(S, er), takte = [], zeitgeber = window.setTimeout;
    S.wpool = { 1: ['koloss'], 2: [], 3: [] };
    SET('botTurn', (X, i) => { if (i === er) G('buildWonder')(X, i, heim, 'koloss', { free: true, noEffect: true }); });
    window.setTimeout = (f, ms) => { if (f === G('animNext')) takte.push(ms / TAKT); return 0; };
    try {
      zugEnde(); if (!G('ui').anim) zugEnde();
      const L = G('ui').anim; if (!L || L.szenen.map(s => s.art).join() !== 'wunder') throw new Error('Szenen: ' + (L && L.szenen.map(s => s.art)));
      bild(0.7 * TAKT);
      if (amBau() !== 'koloss' || goldFelder() || $('map').querySelector('.anim-ring')) throw new Error('im Bau: ' + [amBau(), goldFelder()]);
      const jetzt = $('map').querySelector('.bw-wunder').innerHTML.length; G('redraw')(); if ($('map').querySelector('.bw-wunder').innerHTML.length !== jetzt) throw new Error('springt beim Zeichnen');
      if (takte.length !== 1 || Math.abs(takte[0] - 2.65) > 0.01) throw new Error('die Szene dauert ' + takte);
      G('endAnim')(); if ($('map').querySelector('.bw-wunder') || S.cur !== ich) throw new Error('danach');
    } finally { window.setTimeout = zeitgeber; SET('botTurn', echt); }
    // bei reduzierter Bewegung steht alles gleich da, mit Ring und Gold wie bisher – und nichts wird auf „unendlich lange her" gesetzt
    const mm = window.matchMedia, s = { vor: Object.assign(G('animSnap')(S), { wonders: [] }), nach: G('animSnap')(S), pi: er };
    s.vor.bought = Object.assign({}, s.nach.bought, { [er]: [] }); s.nach.bought = Object.assign({}, s.nach.bought, { [er]: ['2,9'] });
    window.matchMedia = q => ({ matches: /reduce/.test(q) });
    try {
      G('animDetails')(s); s.lauf = G('bwSzene')(s); if (s.lauf.liste.map(e => e.art).join() !== 'feld,wunder') throw new Error('Voraussetzung: ' + s.lauf.liste.map(e => e.art));
      const world = G('drawMap')($('map'), S.map, { state: Object.assign({}, S, s.nach), turn: -1, anim: s, lauf: s.lauf }); G('bwSpielen')(s.lauf);
      if (world.querySelector('.bw-wunder, .bw-weicht, .bw-feld') || !world.querySelector('.anim-ring') || goldFelder() !== 2 || /NaN|Infinity/.test(world.innerHTML)) throw new Error('reduziert: ' + [goldFelder(), /NaN|Infinity/.test(world.innerHTML)]);
    } finally { window.matchMedia = mm; G('bwSpielen')(null); }
    // was mit einer Stadt den Besitzer wechselt, ist nicht gebaut
    const nach = G('animSnap')(S); nach.wonders = nach.wonders.map(w => Object.assign({}, w, { owner: ich }));
    if (G('bwListe')(G('animSnap')(S), nach, ich, TAKT, 0).some(e => e.art === 'wunder')) throw new Error('erobert ist nicht gebaut');
  }));
});
step('v126: „Schnell" braucht zwei Drittel der Zeit; bei „Keine", reduzierter Bewegung und auf dem Analysebrett steht das Wunder gleich', () => {
  const lauf = (stufe, davor = () => { }) => mitAnimation(100000, () => mitFilm(() => { const W = wunderWiese(['zeus']); davor(); W.bauen('zeus'); const L = G('ui').lauf, out = L && L.liste.map(e => Math.round(e.takt * e.dauer)).join(); const da = !!$('map').querySelector('.bw-wunder, .bw-weicht'); G('closeSheet')(); G('ui').lauf = null; return [out, da]; }), stufe);
  const [langsam] = lauf('langsam'), [schnell] = lauf('schnell');
  if (Math.abs(langsam / schnell - 1.5) > 0.01) throw new Error(langsam + ' / ' + schnell);
  // in Sekunden beim echten ANIM_MS (900, hier 100000): kurz – zwischen zwei und dreieinhalb
  if (schnell * 9 / 1e6 < 2 || langsam * 9 / 1e6 > 3.5) throw new Error('Dauer: ' + [langsam, schnell]);
  if (lauf('aus').join() !== ',false') throw new Error('„Keine": ' + lauf('aus'));
  const mm = window.matchMedia; window.matchMedia = q => ({ matches: /reduce/.test(q) });
  try { if (lauf('langsam').join() !== ',false') throw new Error('reduzierte Bewegung'); } finally { window.matchMedia = mm; }
  const an = G('AN');
  try { if (mitAnimation(100000, () => { SET('AN', {}); return G('bwAn')(); })) throw new Error('auf dem Analysebrett'); } finally { SET('AN', an); }
  console.log(`       ${(langsam * 9 / 1e6).toFixed(1)} s bei „Langsam", ${(schnell * 9 / 1e6).toFixed(1)} s bei „Schnell"`);
});
step('v126: zwei Wunder – in zwei Städten entstehen beide, in einer löst das zweite das erste ab; mit der Peitsche zusammen; „Zug beenden" und eine neue Partie räumen ab', () => {
  mitAnimation(100000, () => mitFilm(bild => {
    let W = wunderWiese(['zeus', 'mauer', 'koloss']); W.bauen('zeus'); bild(0.5 * TAKT); W.bauen('mauer', W.zweite);
    bild(1 * TAKT); if (amBau() !== 'zeus,mauer') throw new Error('zwei Städte: ' + amBau());
    bild(2.5 * TAKT); if (amBau() !== 'mauer') throw new Error('das erste steht noch: ' + amBau());
    W = wunderWiese(['zeus', 'mauer', 'koloss']); bild(4 * TAKT); W.bauen('zeus'); bild(4.6 * TAKT); W.bauen('mauer');
    bild(5 * TAKT); if (amBau() !== 'mauer' || $('map').querySelectorAll('.bw-weicht').length !== 3) throw new Error('eine Stadt: ' + amBau());
    // die Peitsche über einer Stadt, in der gerade gebaut wird: beides, und die Stadt bleibt solange fort
    W.S.players[W.ich].techs.sklaverei = true; G('tapHex')(W.cap.r, W.cap.c); knopf('Bevölkerung opfern').onclick(); bild(5.3 * TAKT);
    if (amBau() !== 'mauer' || !$('map').querySelector('.bw-peitsche') || !$('map').querySelector('.bw-weicht > .bw-stadt') || deckt('.bw-weicht').some(o => o)) throw new Error('mit der Peitsche');
    G('ui').confirmedEnd = true; $('a-end').onclick(); if (G('ui').lauf || $('map').querySelector('.bw-wunder')) throw new Error('nach „Zug beenden"');
    W = wunderWiese(['zeus']); W.bauen('zeus'); wiese(); if (G('ui').lauf || $('map').querySelector('.bw-wunder') || bild(6 * TAKT)) throw new Error('nach einer neuen Partie');
  }));
  frischesSpiel();
});
step('v126: Erträge während eines Ereignisses – „Ertrag nächster Zug", die Welt, Siedelplatz, Karte und das Popup nach dem Forschen wie ohne es: Es gilt nur in seiner Runde', () => {
  const { S, ich, er, cap } = wiese('human', { events: true, eventMode: 'easy', wonders: true }), p = S.players[ich];
  // Meer ringsum beide Hauptstädte und um den Siedelplatz 2/9
  S.startPlayer = ich; p.techs.fischerei = S.players[er].techs.fischerei = true;
  const meer = new Set([[cap.r, cap.c], [6, 14], [2, 9]].flatMap(([r, c]) => G('neighbors')(r, c).slice(0, 4).map(([a, b]) => a + '/' + b)));
  S.map.rows = S.map.rows.map((z, r) => [...z].map((t, c) => meer.has(r + '/' + c) ? 'M' : t).join(''));
  const alles = () => {
    G('redraw')(); $('a-tech').onclick();
    const reihen = [...$('ov-body').querySelectorAll('.yield-panel .yrow')].map(r => r.textContent.replace(/\s+/g, ' ').trim()); G('closeModal')();
    G('worldModal')(); const welt = [...$('ov-body').querySelectorAll('.civ-row')].map(r => r.querySelector('.civ-y').textContent.replace(/\s+/g, ' ').trim()); G('closeModal')();
    G('tapHex')(2, 9); const platz = $('sheet-body').querySelector('.gewinn').textContent; G('closeSheet')();
    G('toggleFoundMode')(); const karte = [...$('map').querySelectorAll('[data-yield]')].map(z => z.dataset.rc + ':' + z.dataset.yield + z.lastChild.textContent).join(' '); G('toggleFoundMode')();
    const vor = G('animSnap')(S); p.techs.segeln = true; const buehne = window.document.createElement('div');
    const popup = ['balken', 'feld'].map(art => { SET('FORSCH_ART', art); G('forschBuehne')(window.document.createElement('div'), buehne, ich, 'segeln', Object.assign({}, S, vor), S, { timer: [], raf: 0, seit: 0 }, true); return buehne.textContent.replace(/\s+/g, ' '); }).join(' | '); SET('FORSCH_ART', null);
    delete p.techs.segeln;
    return { reihen, welt, platz, karte, popup };
  };
  S.event = { k: null, round: S.round }; const ruhig = alles(), meeresfeld = ruhig.reihen.find(z => /^🌊/.test(z));
  if (!/🌾/.test(meeresfeld) || !/2\/|\/8:1/.test(ruhig.karte)) throw new Error('Voraussetzung: ' + meeresfeld);
  S.event = { k: 'piraterie', round: S.round }; const sturm = alles();
  if (G('income')(S, ich).food === G('nextIncome')(S, ich).food) throw new Error('das Ereignis wirkt in dieser Runde nicht');
  for (const k of ['reihen', 'platz', 'karte', 'popup']) if (JSON.stringify(sturm[k]) !== JSON.stringify(ruhig[k])) throw new Error(`${k}: ${JSON.stringify(sturm[k]).slice(0, 300)} statt ${JSON.stringify(ruhig[k]).slice(0, 300)}`);
  // in der Welt: das eigene Reich wie sonst; England zieht noch in dieser Runde und bekommt weniger
  if (sturm.welt[0] !== ruhig.welt[0] || sturm.welt[1] === ruhig.welt[1]) throw new Error('Welt: ' + sturm.welt.join(' | ') + ' statt ' + ruhig.welt.join(' | '));
  console.log('       ' + meeresfeld + ' · ' + ruhig.platz + ' · Welt ' + ruhig.welt.join(' | ') + ' → ' + sturm.welt.join(' | '));
  frischesSpiel();
});

step('kein abgefangener Fehler im Zugablauf', () => {
  const f = G('UI_ERRORS');
  if (f.length) throw new Error(f.join(' | '));
});

say(errors.length ? `smoke  ${errors.length} failed · ${passed} passed` : `smoke  ${passed} passed`);
process.exit(errors.length ? 1 : 0);
