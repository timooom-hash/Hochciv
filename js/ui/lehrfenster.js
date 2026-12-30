// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* js/ui/lehrfenster.js – die Fenster, mit denen Kapitel 1 bis 3 beginnen: wie sie laufen und womit sie zeichnen
   (Kapitel 3 seit v123, Kapitel 1 und 2 seit v124, Anweisungen des Autors; davor Popups mit Text). Was sie zeigen,
   steht in js/ui/lehrkapitel.js. Teil der Oberfläche; alle Skripte teilen einen globalen Gültigkeitsbereich, die
   Reihenfolge steht in index.html (die einzige Liste).

   Jedes Fenster geht in Schritten: eine Sprechblase mit so wenig Text wie möglich, ihre Spitze an dem, worum es geht,
   darunter die Animation dazu. „Weiter" oder ein Tipp auf das Bild blättert, der Pfeil geht zurück, ✕ überspringt den
   Rest. Ein Bild läuft, steht kurz und beginnt von vorn; bei „Animationen: Keine" und reduzierter Bewegung steht gleich
   das Ende.

   Gezeichnet ist die Karte des Spiels (drawMap) mit einem kleinen Spielstand (lfStand) und darauf, was es im Spiel auch
   gibt: goldene Felder, Werte und Plaketten eines Kampfs (fightMarks), die Zeichen und Preise des Gründungsmodus, der
   Vorrat von oben rechts, die Knöpfe von unten, die Karten des Technologiebogens – was hier zu sehen ist, sieht im Spiel
   genauso aus. */
const LF_B = 336, LF_H = 189, LF_X0 = 26, LF_Y0 = 43;       // der Ausschnitt der Karte, in ihren Einheiten (16:9)
const LF_HALT = 2200;                                      // so lange steht das Ende, bevor das Bild von vorn läuft
const LF_MACHT = [4, 2];                                   // du, der Gegner
const LF_TINTE = '#2a2721', LF_ROT = '#9d3b2f', LF_GRUEN = '#56713f', LF_PAPIER = '#f5efdf', LF_RAND = '#c9bb98', LF_KREIDE = '#f7f1e0';

/* ------------------------------------------------------------------ Zeit */
const lfOrt = (r, c) => { const [x, y] = hexCenter(r, c, HEX); return [x - LF_X0, y - LF_Y0]; };
const lfTeil = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));      // wie weit ist t zwischen a und b?
const lfSanft = k => k * k * (3 - 2 * k);
const lfHops = k => k < 0.6 ? 1.2 * lfSanft(k / 0.6) : 1.2 - 0.2 * lfSanft((k - 0.6) / 0.4);      // springt auf
const lfStoss = (k, um = 0.18) => 1 + um * Math.sin(Math.PI * k);      // kurz größer, wenn etwas ankommt – Breites weniger

/* ------------------------------------------------------------------ Spielstand */
/* Städte [Besitzer, Zeile, Spalte, Bevölkerung, Hauptstadt], Armeen [Besitzer, Zeile, Spalte]; 0 bist du. Stufe und
   Duell sind die der Partie – die Zahlen in den Fenstern rechnen dieselben Regeln wie sie. */
function lfStand(karte, staedte, armeen = [], vorrat = {}) {
  const wir = [S.players[lehrIch()], S.players[1 - lehrIch()]];
  return {
    map: { rows: LF_KARTEN[karte] }, round: 2, cur: 0, log: [], logSeq: 0, nextId: 200, roads: {}, sieges: {}, bought: {}, wonders: [],
    lehr: { stufe: S.lehr.stufe, gesehen: {} }, duel: S.duel,
    players: wir.map((p, i) => Object.assign({}, p, { power: LF_MACHT[i], techs: {}, res: Object.assign({ sci: 0, food: 0, coins: 0 }, vorrat) })),
    cities: staedte.map(([owner, r, c, pop, cap], i) => ({ id: i + 1, owner, r, c, pop, cap: !!cap, grown: 0, born: 0 })),
    armies: armeen.map(([owner, r, c], i) => ({ id: 101 + i, owner, r, c, mp: MOVE_BASE })),
  };
}
const lfKopie = (X, aendern) => { const Y = JSON.parse(JSON.stringify(X)); if (aendern) aendern(Y); return Y; };
// Dein Zugende: der Stand danach und der Kampf, wie die Regelmaschine ihn rechnet
function lfKampf(X) {
  const Y = lfKopie(X), rec = [];
  combatPhase(Y, 0, rec);
  return [Y, rec[0]];
}

/* ------------------------------------------------------------------ Zeichnen
   `p`: wohin. Was sich bewegt, gibt eine Funktion zurück, die es je Bild neu setzt. */
/* Die Karte zu diesem Stand; `ohne`: Armeen, die das Bild selbst bewegt, `reichweite`: Felder, die eine Armee erreicht,
   `gruenden`: wie nach „Stadt gründen", `lauf`: was sich wie im Spiel auf ihr bewegt (js/ui/bewegung.js), gesetzt vom Schritt */
function lfKarte(p, X, { ohne = [], reichweite = null, gruenden = false, lauf = null } = {}) {
  const blatt = svgEl('svg'), Y = Object.assign({}, X, { armies: X.armies.filter(a => !ohne.includes(a.id)) });
  drawMap(blatt, X.map, Object.assign({ state: Y, names: false, highlight: reichweite, lauf }, gruenden ? { yields: 0, found: 0 } : null));
  const g = blatt.firstChild;
  g.removeAttribute('id');
  g.setAttribute('transform', `translate(${-LF_X0},${-LF_Y0})`);
  return p.appendChild(g);
}
// Etwas Bewegliches: gezeichnet um 0/0, je Bild neu gesetzt – Ort, Größe, Deckkraft
function lfDing(p, zeichnen) {
  const g = p.appendChild(svgEl('g'));
  zeichnen(g);
  return (x, y, s = 1, o = 1) => {
    g.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${s.toFixed(3)})`);
    g.setAttribute('opacity', o.toFixed(3));
  };
}
const lfDeckkraft = (el, o) => el.setAttribute('opacity', o.toFixed(3));
function lfRechteck(p, x, y, b, h, attrs) {
  return p.appendChild(svgEl('rect', Object.assign({ x, y, width: b, height: h, rx: 5.5, fill: LF_PAPIER, stroke: LF_RAND }, attrs)));
}
// Schrift wie in der Oberfläche; `art`: sans, serif oder mono (die Schriften aus css/style.css)
function lfText(p, text, x, y, gr, { art = 'sans', dick = 700, farbe = LF_TINTE, anker = 'middle', kursiv = false } = {}) {
  const t = svgEl('text', { x, y, 'text-anchor': anker, 'font-size': gr, 'font-weight': dick, fill: farbe, style: `font-family:var(--${art})${kursiv ? ';font-style:italic' : ''}` });
  t.textContent = text;
  return p.appendChild(t);
}
// Schrift auf der Karte, mit hellem Rand
function lfSchrift(p, text, gr, farbe) {
  const t = svgEl('text', { y: gr * 0.35, 'text-anchor': 'middle', 'font-size': gr, 'font-weight': 700, fill: farbe,
    stroke: LF_KREIDE, 'stroke-width': gr / 4, 'stroke-linejoin': 'round', 'paint-order': 'stroke' });
  t.textContent = text;
  return p.appendChild(t);
}
// Ein Ring, der sich ausbreitet und dabei vergeht: `k` von 0 bis 1, seine Größe von `von` bis `bis`
function lfRing(p, farbe, r = 20) {
  const ring = lfDing(p, g => g.appendChild(svgEl('circle', { r, fill: 'none', stroke: farbe, 'stroke-width': r / 5 })));
  return (x, y, k, von = 0.7, bis = 1.7) => ring(x, y, von + (bis - von) * k, k > 0 ? 1 - k : 0);
}
/* Eine Marke wie „+1" oder „−4" bei (x, y): sie erscheint bei t0, steigt um `hoch` (oder fällt, wenn es negativ ist) und
   vergeht – oder `bleibt` stehen */
const lfSchwebt = (ding, t, t0, x, y, hoch, bleibt) =>
  ding(x, y - hoch * lfSanft(lfTeil(t, t0, t0 + 700)), 1, Math.min(lfTeil(t, t0, t0 + 120), bleibt ? 1 : 1 - lfTeil(t, t0 + 600, t0 + 850)));
// Der Stern der Singularität
const lfStern = (p, gr) => lfDing(p, g => lfText(g, '✦', 0, gr * 0.32, gr, { art: 'serif', farbe: '#c79a2b' }));
/* Alle `je` ms ein Stand weiter, ab t0 bis zum letzten: der wievielte gerade gilt und seit wann */
const lfTakt = (t, t0, je, letzter) => { const n = Math.min(letzter, t < t0 ? 0 : 1 + Math.floor((t - t0) / je)); return [n, t0 + je * (n - 1)]; };

/* Ein Tipp auf (x, y): eine Fingerkuppe kommt ab t0, drückt und geht. Gibt je Bild zurück, wie weit sie drückt – ganz
   nach LF_TIPP ms, dann wirkt der Tipp. */
const LF_TIPP = 420;
function lfFinger(p, x, y, t0) {
  const ring = lfDing(p, g => g.appendChild(svgEl('circle', { r: 8, fill: 'none', stroke: '#fff', 'stroke-width': 2 })));
  const kuppe = lfDing(p, g => g.appendChild(svgEl('circle', { r: 8, fill: 'rgba(42,39,33,.45)', stroke: '#fff', 'stroke-width': 1.8 })));
  return t => {
    const kommt = lfSanft(lfTeil(t, t0, t0 + LF_TIPP - 90)), druck = Math.sin(Math.PI * lfTeil(t, t0 + LF_TIPP - 130, t0 + LF_TIPP + 150)), geht = lfTeil(t, t0 + LF_TIPP + 60, t0 + LF_TIPP + 420);
    kuppe(x, y, 1.7 - 0.7 * kommt - 0.15 * druck, kommt * (1 - geht));
    ring(x, y, 1 + 1.3 * geht, geht > 0 ? 1 - geht : 0);
    return druck;
  };
}
/* Ein Knopf wie in der Leiste unten, seine Mitte bei (x, y), `b` breit; `rot` wie „Zug beenden". Mit t0 wird er dann
   angetippt. */
function lfKnopf(p, text, x, y, b, rot, t0) {
  const knopf = lfDing(p, g => {
    lfRechteck(g, -b / 2, -9.5, b, 22, { fill: 'rgba(42,39,33,.22)', stroke: 'none' });
    lfRechteck(g, -b / 2, -11, b, 22, rot ? { fill: LF_ROT, stroke: LF_ROT } : null);
    lfText(g, text, 0, 3.4, 9.6, { dick: 500, farbe: rot ? '#fdf7e8' : LF_TINTE });
  });
  knopf(x, y);
  if (t0 == null) return () => { };
  const finger = lfFinger(p, x, y + 5, t0);
  return t => { const druck = finger(t); knopf(x, y + 0.9 * druck, 1 - 0.06 * druck); };
}
// „Zug beenden" rechts unten, wie im Spiel
function lfZugende(p, t0) {
  const b = 72;
  return lfKnopf(p, T('Zug beenden'), LF_B - 8 - b / 2, LF_H - 20, b, true, t0);
}
/* Die Leiste des Spiels über die ganze Breite, wie die Stufe sie zeigt (redraw, js/ui/game.js); `tipp`: der Knopf, der ab
   t0 angetippt wird. */
function lfLeiste(p, X, tipp, t0) {
  const R = lehrRegel(X), namen = ['Forschen', 'Stadt gründen'].concat(R && !R.militaer ? [] : 'Macht', R && !R.wachstum ? [] : 'Fähigkeiten', 'Zug beenden');
  const luft = 5, b = (LF_B - luft * (namen.length + 1)) / namen.length, y = LF_H - 16, mitte = i => luft + b / 2 + i * (b + luft);
  lfRechteck(p, -2, LF_H - 32, LF_B + 4, 40, { rx: 0 });
  namen.forEach((n, i) => { if (n !== tipp) lfKnopf(p, T(n), mitte(i), y, b, i === namen.length - 1); });
  return lfKnopf(p, T(tipp), mitte(namen.indexOf(tipp)), y, b, tipp === 'Zug beenden', t0);
}

/* Wissenschaft, Nahrung und Münzen, je ein Kästchen wie oben rechts im Spiel – hier untereinander, die Mitte des ersten
   bei (x, y), auf Wunsch mit ihren Namen. Gibt je Ertrag zurück, wie es gesetzt wird, und wo sein Zeichen steht. */
function lfVorrat(p, x, y, welche = [0, 1, 2], namen = false) {
  const kasten = {}, b = namen ? 122 : 60, links = -b / 2 + 16;
  welche.forEach((i, j) => {
    let zahl = null;
    const oy = y + 28 * j, ding = lfDing(p, g => {
      lfRechteck(g, -b / 2, -12.5, b, 25, { fill: '#efe6ce' });
      yieldMark(g, links, -0.5, i, '', 1.05);
      if (namen) lfText(g, T(YIELD_NAME[i]), links + 14, 3.5, 9.8, { dick: 500, anker: 'start' });
      zahl = lfText(g, '', namen ? b / 2 - 13 : 11, 5.2, 15, { art: 'mono' });
    });
    kasten[i] = { ort: [x + links, oy], setze: (n, s = 1, o = 1) => { zahl.textContent = n; ding(x, oy, namen ? 1 + (s - 1) / 3 : s, o); } };
  });
  return kasten;
}
// Die sechs Felder um eine Stadt und die Ertragszeichen auf ihnen, wie auf der Karte des Gründungsmodus
const lfUmland = (X, [r, c]) => neighbors(r, c).filter(([a, b]) => { const t = terrainAt(X, a, b); return t && !isOff(t); });
const lfErtraege = (X, felder) => felder.flatMap(([r, c]) => yieldPlaces(X, 0, r, c).map(z => ({ i: z.i, n: z.n, k: z.k, feld: key(r, c), ort: [z.x - LF_X0, z.y - LF_Y0] })));
// … und gezeichnet: gleich da oder ab t0 eines nach dem anderen
function lfZeichen(p, liste) {
  const dinge = liste.map(z => lfDing(p, g => yieldMark(g, 0, 0, z.i, z.n, z.k)));
  return (t, t0) => dinge.forEach((setze, j) => setze(...liste[j].ort, t0 == null ? 1 : lfHops(lfTeil(t, t0 + 70 * j, t0 + 70 * j + 350))));
}
/* Die Felder bringen ihren Ertrag: ab t0 löst sich von jedem Zeichen eine Kopie, fliegt in ihr Kästchen (lfVorrat) und
   zählt es hoch, von `start` aus. Gibt das Ende zurück und was die Kästchen zeigen. */
const LF_FLUG = 560, LF_FLUG_ABSTAND = 105;
function lfErnte(p, zeichen, kasten, start, t0) {
  const fluege = zeichen.map((z, j) => ({ z, ab: t0 + LF_FLUG_ABSTAND * j, ding: lfDing(p, g => yieldMark(g, 0, 0, z.i, z.n, z.k)) }));
  return [t0 + LF_FLUG_ABSTAND * (fluege.length - 1) + LF_FLUG, t => {
    const da = start.slice(), zuletzt = {};
    fluege.forEach(({ z, ab, ding }) => {
      const k = lfTeil(t, ab, ab + LF_FLUG), f = lfSanft(k), [x0, y0] = z.ort, [x1, y1] = kasten[z.i].ort;
      ding(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f - 16 * Math.sin(Math.PI * k), 1, k > 0 && k < 1 ? 1 : 0);
      if (k === 1) { da[z.i] += z.n; zuletzt[z.i] = ab + LF_FLUG; }
    });
    Object.keys(kasten).forEach(i => kasten[i].setze(da[i], i in zuletzt ? lfStoss(lfTeil(t, zuletzt[i], zuletzt[i] + 180)) : 1));
  }];
}

// Eine Stadtscheibe über der auf der Karte; gesetzt werden ihre Bevölkerung und ihre Größe
function lfScheibe(p, civ, stadt, [x, y]) {
  const g = p.appendChild(svgEl('g'));
  let da = null;
  return (pop, s = 1) => {
    if (da !== pop) { g.innerHTML = ''; fxStadt(g, 0, 0, civ, pop, stadt.cap); da = pop; }
    g.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${s.toFixed(3)})`);
  };
}
/* Eine Zeile wie im Blatt eines Felds (.opt): links, was es tut, darunter klein, warum es nicht geht, rechts der Preis
   [[Zahl, Ertrag], …]. (x, y): ihre Ecke. */
function lfZeile(p, x, y, b, name) {
  const h = 26, rand = p.appendChild(svgEl('g'));
  lfRechteck(rand, -b / 2, -h / 2, b, h, { fill: '#efe6ce' });
  const g = rand.appendChild(svgEl('g')), titel = lfText(g, name, -b / 2 + 9, 3.4, 9.8, { dick: 500, anker: 'start' });
  const sub = lfText(g, '', -b / 2 + 9, 8.6, 7.4, { dick: 400, anker: 'start', farbe: '#6f6551' }), preis = g.appendChild(svgEl('g'));
  let stand = '';
  return (kosten, grund, an, s = 1) => {
    if (stand !== (stand = JSON.stringify(kosten))) {
      preis.innerHTML = '';
      let rechts = b / 2 - 9;
      kosten.slice().reverse().forEach(([n, i]) => { const w = fxWertBreite(n, i, 12); fxWert(preis, rechts - w / 2, 4.2, n, i, { gr: 12 }); rechts -= w + 7; });
    }
    sub.textContent = grund; titel.setAttribute('y', grund ? -1.4 : 3.4);
    rand.setAttribute('transform', `translate(${x + b / 2},${y + h / 2}) scale(${s.toFixed(3)})`);
    lfDeckkraft(g, an ? 1 : 0.45);
  };
}
/* Eigene Bevölkerung / Weltbevölkerung mit dem Balken bis zur Siegschwelle, wie oben rechts im Spiel, nur größer.
   Gesetzt werden der Stand, der davor, und wie weit der Balken vom einen zum anderen ist. */
const LF_WELT_B = 132, lfWeltStrich = (schwelle, x) => x - LF_WELT_B / 2 + LF_WELT_B * schwelle.frac;       // wo die Schwelle steht
function lfWelt(p, civ, schwelle, x, y) {
  const g = p.appendChild(svgEl('g', { transform: `translate(${x},${y})` })), b = LF_WELT_B;
  lfRechteck(g, -b / 2 - 12, -23, b + 24, 47, { rx: 8 });
  lfText(g, '👥', -b / 2 + 8, 2, 15);
  const zahl = lfText(g, '', -8, 3, 19, { art: 'mono' });
  lfRechteck(g, -b / 2, 11.5, b, 6, { rx: 3, fill: LF_RAND, stroke: 'none' });
  const balken = lfRechteck(g, -b / 2, 11.5, 0, 6, { rx: 3, fill: civ.color, stroke: 'none' }), xs = lfWeltStrich(schwelle, 0);
  g.appendChild(svgEl('line', { x1: xs, x2: xs, y1: 7.5, y2: 21.5, stroke: LF_TINTE, 'stroke-width': 2.4, 'stroke-linecap': 'round' }));
  lfText(g, schwelle.label, xs, 3, 10, { art: 'mono' });
  return (X, davor, k) => {
    const teil = Y => popOf(Y, 0) / worldPop(Y);
    zahl.textContent = popOf(X, 0) + '/' + worldPop(X);
    balken.setAttribute('width', (b * (teil(davor) + (teil(X) - teil(davor)) * k)).toFixed(2));
  };
}

/* Ein Weg über `orte`: nach k Feldern steht man hier, und das ist die Spur bis dorthin. `ausStadt`: sie beginnt am Rand
   der Stadtscheibe, vor dem ersten Stück ist keine da – sonst stünde dort schon ihr rundes Ende. */
function lfWeg(orte, ausStadt) {
  const n = orte.length - 1, rand = ausStadt ? 18 / (Math.sqrt(3) * HEX) : 0, auf = (i, f) => orte[i].map((v, j) => v + (orte[i + 1][j] - v) * f), start = auf(0, rand);
  return (k, weich = lfSanft) => {
    const i = Math.min(n - 1, Math.floor(k)), f = weich(k - i), hier = auf(i, f);
    return [hier, i === 0 && f <= rand ? [] : [start].concat(orte.slice(1, i + 1), [hier])];
  };
}
/* Eine Armee zieht über `felder` (das erste ist ihr Start), `je` ms je Feld, mit der Spur des Nachspielens (bwArmeen).
   `ab`: so hoch über der Stadtscheibe steht sie, wenn sie gerade gebaut ist – ihre Spur beginnt dann am Rand der
   Scheibe; `zahlen`: die Felder zählen mit. */
function lfZug(e, civ, felder, t0, je, { ab = 0, zahlen = false } = {}) {
  const orte = felder.map(f => lfOrt(...f)), n = orte.length - 1, weg = lfWeg(orte, !!ab), spur = lfSpur(e, civ.color);
  const zahl = zahlen ? orte.slice(1).map((_, i) => lfDing(e, g => lfSchrift(g, i + 1, 13, LF_TINTE))) : [];
  const armee = lfDing(e, g => fxArmee(g, 0, 0, civ));
  return [t0 + n * je, (t, s = 1) => {
    const k = Math.min(n, Math.max(0, (t - t0) / je)), [[x, y], punkte] = weg(k);
    spur(punkte);
    zahl.forEach((z, j) => z(orte[j + 1][0], orte[j + 1][1] - 19, lfHops(lfTeil(k, j + 0.8, j + 1.15))));
    armee(x, y - ab * (1 - lfTeil(k, 0, 0.5)), s);
  }];
}
// Die gestrichelte Spur dazu: gesetzt werden ihre Punkte
function lfSpur(p, farbe) {
  const spur = p.appendChild(svgEl('polyline', { fill: 'none', stroke: farbe, 'stroke-width': 3.5, 'stroke-dasharray': '6 5', 'stroke-linecap': 'round', opacity: 0.85 }));
  return punkte => spur.setAttribute('points', punkte.map(q => q.map(v => v.toFixed(1)).join(',')).join(' '));
}
/* Wie beim Nachspielen eines Kampfs (fightMarks): das Kampffeld golden, die Felder des Angreifers in seiner Farbe
   umrandet, darüber ⚔️ Angriff und 🛡️ Verteidigung, dazwischen der Vergleich. Jeder Teil lässt sich je Bild setzen.
   Das Gold spart die Stadtscheibe aus, damit ihre Bevölkerung kräftig bleibt; eine Armee zeichnen die Schritte darüber. */
function lfGold(e, [r, c], stadt) {
  const p = e.appendChild(svgEl('g')), [x, y] = lfOrt(r, c), k = 17, sechseck = `M${hexPath(HEX).replace(/ /g, 'L')}Z`, wo = `translate(${x},${y})`;
  p.appendChild(svgEl('path', { d: sechseck + (stadt ? `M${-k},0A${k},${k} 0 1 0 ${k},0A${k},${k} 0 1 0 ${-k},0Z` : ''), 'fill-rule': 'evenodd', transform: wo, fill: 'rgba(255,214,102,.30)' }));
  p.appendChild(svgEl('path', { d: sechseck, transform: wo, fill: 'none', stroke: '#b8860b', 'stroke-width': 4, 'stroke-linejoin': 'round' }));
  return o => lfDeckkraft(p, o);
}
function lfKampffeld(e, X, k) {
  const farbe = civOf(X.players[0]).color, g = e.appendChild(svgEl('g'));
  k.von.forEach(([r, c]) => {
    const [x, y] = lfOrt(r, c);
    g.appendChild(svgEl('polygon', { points: hexPath(HEX - 3), transform: `translate(${x},${y})`, fill: 'none', stroke: farbe, 'stroke-width': 4, 'stroke-linejoin': 'round' }));
  });
  lfGold(g, [k.r, k.c], k.art === 'stadt');
  return o => lfDeckkraft(g, o);
}
const LF_WERTE_Y = 74;                                     // Mitte der Werte: ein Feld über der Kampfreihe
function lfWerte(e, x, X, y = LF_WERTE_Y) {
  const plakette = (seite, farbe, zeichen) => {
    const g = e.appendChild(svgEl('g')), box = g.appendChild(svgEl('rect', { y: -13, height: 26, rx: 8.5, fill: farbe, stroke: LF_KREIDE, 'stroke-width': 2.2 }));
    const t = g.appendChild(svgEl('text', { y: 5.6, 'text-anchor': 'middle', 'font-size': 15.5, 'font-weight': 700, fill: '#fff' }));
    return (n, s = 1, o = 1) => {
      const w = 44 + 9.5 * String(n).length;
      t.textContent = zeichen + ' ' + n;
      box.setAttribute('x', -w / 2); box.setAttribute('width', w);
      g.setAttribute('transform', `translate(${(x + seite * (12 + w / 2)).toFixed(2)},${y}) scale(${s.toFixed(3)})`);
      lfDeckkraft(g, o);
    };
  };
  const a = plakette(-1, civOf(X.players[0]).color, '⚔️'), d = plakette(1, civOf(X.players[1]).color, '🛡️');
  let text = null;
  const z = lfDing(e, g => { text = lfSchrift(g, '', 20, LF_TINTE); });
  return { a, d, z: (zeichen, s = 1, o = 1) => { text.textContent = zeichen; z(x, y, s, o); } };
}
// Eine Zahl löst sich aus einer Armee oder Stadt und fliegt zu ihrem Wert; danach ist sie darin aufgegangen
function lfFlug(e, text, farbe, von, nach, t0, t1) {
  const ding = lfDing(e, g => lfSchrift(g, text, 18, farbe));
  return t => {
    const k = lfTeil(t, t0, t1), f = lfSanft(k);
    ding(von[0] + (nach[0] - von[0]) * f, von[1] - 14 + (nach[1] - von[1] + 14) * f, lfHops(lfTeil(t, t0 - 200, t0)), k < 1 && t > t0 - 200 ? 1 : 0);
  };
}

/* Der Technologiebogen im Kleinen: Papier, zwei Felder nebeneinander, darin die Karten nur mit Name und Preis. Zustände
   und Farben wie .tech in css/style.css: zu (das Zeitalter ist noch nicht offen), offen (noch nicht ausgewürfelt), frei
   (erforschbar), aus (nicht verfügbar), da (erforscht). */
const LF_SPALTE = [14, 172], LF_SPALTE_B = 150;
const LF_KARTENART = {
  zu: { fill: '#e6d3a0', stroke: '#8a7443', o: 0.38 }, offen: { fill: '#e6d3a0', stroke: '#8a7443', o: 1 },
  frei: { fill: '#e6d3a0', stroke: LF_ROT, dick: 2.2, o: 1 }, aus: { fill: 'none', stroke: 'rgba(42,39,33,.55)', strich: '3 2.4', o: 0.6 },
  da: { fill: '#d9e6c3', stroke: '#6d8a46', o: 1 },
};
function lfBogen(p, X) {
  lfRechteck(p, 0, 0, LF_B, LF_H, { rx: 0, stroke: 'none' });
  felderVon(X).forEach((f, i) => lfText(p, f, LF_SPALTE[i] + LF_SPALTE_B / 2, 57, 10.5, { art: 'serif' }));
}
// Ein Zeitalter: sein Name zwischen zwei Strichen; y: seine Mitte
function lfZeitalter(p, a, y) {
  const w = AGES[a].length * 2.3 + 7;
  for (const [x1, x2] of [[LF_SPALTE[0], LF_B / 2 - w], [LF_B / 2 + w, LF_SPALTE[1] + LF_SPALTE_B]])
    p.appendChild(svgEl('line', { x1, x2, y1: y, y2: y, stroke: LF_RAND, 'stroke-width': 0.8 }));
  lfText(p, AGES[a], LF_B / 2, y + 2.8, 8.6, { art: 'serif', dick: 400, kursiv: true });
}
/* Die Karte einer Technologie, ihre Mitte bei (x, y), mit `wirkung` darunter; gesetzt werden ihr Zustand und beim
   Umdrehen, wie schmal sie gerade ist */
function lfTech(p, t, preis, x, y, b, h, wirkung) {
  const g = p.appendChild(svgEl('g')), zeile = wirkung ? -h / 2 + 12 : 3.1, gr = wirkung ? 10.5 : 9;
  const rand = lfRechteck(g, -b / 2, -h / 2, b, h, { rx: wirkung ? 5 : 3.5 });
  const titel = lfText(g, t.n, -b / 2 + 6, zeile, gr, { art: 'serif', anker: 'start' });
  const ecke = lfText(g, preis, b / 2 - 6, zeile, gr - 0.4, { art: 'mono', anker: 'end' });
  if (wirkung) lfText(g, wirkung, -b / 2 + 6, zeile + 11.5, 8, { dick: 400, anker: 'start', farbe: '#5a5140' });
  return (zustand, schmal = 1, s = 1) => {
    const z = LF_KARTENART[zustand];
    rand.setAttribute('fill', z.fill); rand.setAttribute('stroke', z.stroke); rand.setAttribute('stroke-width', z.dick || 1.2);
    rand.setAttribute('stroke-dasharray', z.strich || 'none');
    titel.setAttribute('text-decoration', zustand === 'aus' ? 'line-through' : 'none');
    ecke.textContent = zustand === 'da' ? '✓' : preis;
    ecke.setAttribute('fill', zustand === 'da' ? '#4c6a2b' : LF_TINTE);
    g.setAttribute('transform', `translate(${x},${y}) scale(${(schmal * s).toFixed(3)},${s.toFixed(3)})`);
    lfDeckkraft(g, z.o);
  };
}
// Eine Technologie in der Spalte ihres Felds f, ohne Wirkung, y: ihre Mitte
const lfSpalte = f => LF_SPALTE[f] + LF_SPALTE_B / 2;
const lfFach = (p, X, t, f, y, h) => lfTech(p, t, techCost(X, 0, t), lfSpalte(f), y, LF_SPALTE_B, h);
// Umdrehen zwischen a und b: vorher `alt`, auf der Kante wechselt der Zustand (wie karte-dreht im Stilblatt)
const lfDreht = (karte, alt, neu, t, a, b) => { const k = lfTeil(t, a, b); karte(k < 0.5 ? alt : neu, Math.max(0.02, Math.abs(1 - 2 * k))); };
// Ein Würfel mit seinen Augen; gesetzt werden Augen und Größe
const LF_AUGEN = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function lfWuerfel(p, x, y) {
  let augen = [];
  const ding = lfDing(p, g => {
    lfRechteck(g, -6.5, -6.5, 13, 13, { rx: 3, fill: '#fffdf6', stroke: LF_TINTE, 'stroke-width': 1.1 });
    augen = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => g.appendChild(svgEl('circle', { cx: (i % 3 - 1) * 3.5, cy: (Math.floor(i / 3) - 1) * 3.5, r: 1.25, fill: LF_TINTE })));
  });
  return (n, s = 1, o = 1) => { augen.forEach((a, i) => a.setAttribute('visibility', LF_AUGEN[n - 1].includes(i) ? 'visible' : 'hidden')); ding(x, y, s, o); };
}

/* ------------------------------------------------------------------ Im Popup (lehrZeigen, lehrOk in js/ui/lehrgang.js)
   Ein Schritt: { fenster, text, an: Spitze der Sprechblase in Einheiten des Ausschnitts, breit: ihre größte Breite in
   Prozent (sonst wie im Stilblatt), bild(Grund, Ebene) → [Dauer, zeichne(t)] }. Der Grund steht, die Ebene darüber ist alles, was sich bewegt – nur sie verblasst vor der Wiederholung. */
function lfSchritt(n) {
  const L = lehrL(), alle = L.offen.schritte, s = alle[n], box = $('lpop'), still = box.classList.contains('still');
  lehrBildAus(L);
  L.schritt = n; L.seit = Date.now(); L.lauf = { timer: [], raf: 0 };
  const inhalt = box.querySelector('.lpop-inhalt');
  inhalt.innerHTML = `<div class="lf-buehne" style="--x:${(100 * s.an[0] / LF_B).toFixed(1)}%;--y:${(100 * s.an[1] / LF_H).toFixed(1)}%${s.breit ? `;--blase:${s.breit}%` : ''}">` +
    `<div class="lf-blase" aria-live="polite"><p>${esc(s.text)}</p></div></div>`;
  const buehne = inhalt.firstChild, svg = svgEl('svg', { viewBox: `0 0 ${LF_B} ${LF_H}`, 'aria-hidden': 'true' });
  buehne.prepend(svg);
  buehne.onclick = lehrOk;
  lfSchmal(buehne.lastChild.firstChild);
  const grund = svg.appendChild(svgEl('g')), ebene = svg.appendChild(svgEl('g'));
  lfAbspielen(L.lauf, ebene, still, ...s.bild(grund, ebene));
  // Fußzeile: zurück, je Fenster eine Gruppe von Strichen – ein Strich je Schritt –, weiter
  $('lpop-zurueck').disabled = !n;
  $('lpop-ok').textContent = T(n < alle.length - 1 ? 'Weiter' : 'OK');
  const gruppen = [];
  alle.forEach((x, i) => (gruppen[x.fenster] = gruppen[x.fenster] || []).push(`<i class="${i < n ? 'war' : i === n ? 'ist' : ''}"></i>`));
  box.querySelector('.lf-stand').innerHTML = gruppen.map(g => `<span>${g.join('')}</span>`).join('');
}
/* Die Sprechblase so schmal wie möglich, ohne dass eine Zeile dazukommt – sonst bliebe neben umbrochenem Text Leere.
   Gemessen wird die Layoutgröße (offset…): sie stimmt auch gedreht und vergrößert. */
function lfSchmal(p) {
  const hoehe = p.offsetHeight;
  let zu = 0, gut = p.offsetWidth + 1;                     // gerundet: eins mehr, sonst bricht schon die volle Breite um
  while (gut - zu > 2) {
    const w = Math.round((zu + gut) / 2);
    p.style.width = w + 'px';
    if (p.offsetHeight > hoehe || p.scrollWidth > w) zu = w; else gut = w;
  }
  p.style.width = gut + 'px';
}
function lfAbspielen(lauf, ebene, still, dauer, zeichne) {
  zeichne(still ? dauer : 0);
  if (still) return;
  const tempo = prefs.anim === 'schnell' ? 1.5 : 1, runde = dauer + LF_HALT * tempo;
  let start = null;
  const bild = jetzt => {
    if (lauf.aus) return;
    if (start == null) start = jetzt;
    const t = (jetzt - start) * tempo, u = t % runde;
    zeichne(Math.min(u, dauer));
    // vor der Wiederholung kurz verblassen und wieder erscheinen
    lfDeckkraft(ebene, u > runde - 250 ? (runde - u) / 250 : t > runde && u < 250 ? u / 250 : 1);
    lauf.raf = requestAnimationFrame(bild);
  };
  lauf.raf = requestAnimationFrame(bild);
}
