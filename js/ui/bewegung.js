// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* js/ui/bewegung.js – Bewegung auf der Karte (v125, Anweisung des Autors): Was bis v124 mit einem Schlag dastand,
   geschieht jetzt vor den Augen – bei eigenen Aktionen wie in den Szenen der Züge von KI und Bots:
   · Stadt gründen: Die Stadt steht sofort, ihre Grenze wächst aus ihr heraus um ihr Umland, gegen Ende etwas langsamer.
   · Feld beanspruchen (Kolonialismus, Venedig): ebenso um ein einzelnes Feld, in dessen Mitte statt der Stadt eine
     kleine schwarze Fahne aufspringt; sie verblasst, während die Grenze ankommt.
   · Sklaverei: Über der Stadt knallt eine Peitsche.
   · Eine Armee zieht ihren Weg entlang (armyPath, js/engine.js), erst immer schneller, am Ende wieder langsamer.
   · Ein Weltwunder entsteht in seiner Stadt vor den Augen und verblasst wieder (v126; die Zeichnungen: js/ui/wunder.js).
   Im Takt von „Animationen": Langsam oder Schnell. Bei „Keine", reduzierter Bewegung und auf dem Analysebrett steht
   gleich das Ergebnis, wie bis v124.

   Der Spielstand ist immer schon weiter, bewegt wird nur, was gezeichnet ist; gesperrt ist dabei nichts. Deshalb
   zählt nicht das Bild, sondern die Uhr: Jede Bewegung weiß, wann sie begann, und wird aus der Zeit gesetzt. Wer
   währenddessen etwas antippt, zeichnet die Karte neu, und sie läuft darauf weiter, wo sie war. Ist sie vorbei, steht da,
   was die Karte ohne sie zeigt – ohne noch einmal zu zeichnen: Ein Tipp, dessen Feld zwischen Drücken und Loslassen
   ersetzt wird, ginge verloren.

   Ein Lauf { liste, setzer }: seine Bewegungen und, seit dem letzten Zeichnen, die Funktionen, die sie auf eine Zeit
   setzen. Der eigene liegt in ui.lauf, der einer Szene an ihr (s.lauf). Teil der Oberfläche; alle Skripte teilen einen
   globalen Gültigkeitsbereich, die Reihenfolge steht in index.html (die einzige Liste). */
const bwAn = () => forschAn() && !forschStill();

/* ------------------------------------------------------------------ Zeit
   Gerechnet wird in Takten: ANIM_MS bei „Schnell", das 1,5-Fache bei „Langsam" (animFaktor), in einer Szene ihr Tempo. */
const BW_STADT = { warte: 0.12, wachsen: 0.85 };       // erst steht die Stadt, dann wächst ihre Grenze
const BW_FELD = { warte: 0.2, wachsen: 0.65 };         // … bzw. springt die Fahne auf
const BW_NAHT = 0.22;                                  // so lange vergeht die Grenze zum eigenen Gebiet daneben
const BW_KNALL = 0.4, BW_PEITSCHE = 0.85;              // wann die Peitsche trifft, und wie lange alles dauert
const BW_WUNDER = { bau: 1.5, dauer: 2.45, weg: 0.35 }; // ein Wunder: so lange wird gebaut, dann steht es noch, am Ende verblasst es
const bwZugDauer = n => Math.min(1.8, 0.36 + 0.16 * Math.min(n, 5) + 0.04 * Math.max(0, n - 5));     // für n Felder
const bwBremst = k => 1 - Math.pow(1 - k, 1.7);        // Grenzen: gegen Ende etwas langsamer
const bwZeit = (e, jetzt) => (jetzt - e.ab) / e.takt;  // wie viele Takte läuft sie schon?

/* Die Uhr: setzt den Lauf, der auf der Karte zu sehen ist, Bild für Bild. Nach jedem Zeichnen der Karte aufgerufen, auch
   ohne Lauf (null) – dann bleibt sie stehen. */
let bwSichtbar = null, bwRaf = 0;
function bwSpielen(L) {
  bwSichtbar = L || null;
  if (bwSichtbar) bwBild();
}
function bwBild() {
  cancelAnimationFrame(bwRaf);
  const L = bwSichtbar, jetzt = nowMs();
  if (!L) return;
  L.setzer.forEach(f => f(jetzt));
  if (bwLaeuft(L, jetzt)) bwRaf = requestAnimationFrame(bwBild);
}
const bwLaeuft = (L, jetzt) => L.liste.some(e => bwZeit(e, jetzt) < e.dauer);

/* ------------------------------------------------------------------ Was sich bewegt
   Der Unterschied zweier Stände (animSnap) für das Reich pi, ab der Zeit `ab`. `szene`: im Nachspiel, dort bleibt hinter
   einer Armee ihre Spur stehen. */
function bwListe(vor, nach, pi, takt, ab, szene) {
  const A = Object.assign({}, S, vor), B = Object.assign({}, S, nach), liste = [];
  const dazu = (art, e) => liste.push(Object.assign({ art, pi, takt, ab }, e));
  const staedte = animKarten(A.cities), armeen = animKarten(A.armies);
  const waechst = (art, r, c) => dazu(art, bwGebiet(art, r, c, reichsGebiet(A, pi), reichsGebiet(B, pi)));
  B.cities.filter(c => !staedte.has(c.id) && c.owner === pi).forEach(c => waechst('stadt', c.r, c.c));
  animGekauft(A, B, pi).forEach(k => waechst('feld', ...unkey(k)));
  // mehrere Städte auf einmal: die Peitschen knallen dicht nacheinander
  const opfer = B.cities.filter(c => { const o = staedte.get(c.id); return o && o.owner === c.owner && c.pop < o.pop; });
  opfer.forEach((c, i) => dazu('peitsche', { id: c.id, ort: [c.r, c.c], ab: ab + i * takt * Math.min(0.1, 0.6 / opfer.length), dauer: BW_PEITSCHE }));
  // nur, was eben gebaut ist – nicht, was mit einer Stadt den Besitzer wechselt
  B.wonders.filter(w => w.owner === pi && WUNDER_BAU[w.k] && !A.wonders.some(x => x.k === w.k)).forEach(w => dazu('wunder', { k: w.k, id: w.cityId, ort: [w.r, w.c], dauer: BW_WUNDER.dauer }));
  B.armies.forEach(a => {
    const o = armeen.get(a.id);
    if (o && (o.r !== a.r || o.c !== a.c)) dazu('zug', bwZug(A, a, animWeg(A, o, a.r, a.c), 0, szene));
  });
  return liste;
}
/* Eine eigene Aktion (gründen, beanspruchen, opfern, ziehen, ein Wunder bauen): davor den Stand merken, danach bewegt sich,
   was sie geändert hat. Der Aufrufer zeichnet danach wie immer. */
function mitBewegung(fn) {
  const vor = bwAn() ? animSnap(S) : null, pi = S.cur, e = fn();
  if (vor) bwDazu(bwListe(vor, S, pi, ANIM_MS * animFaktor(1), nowMs()));
  return e;
}
function bwDazu(liste) {
  if (!liste.length) return;
  const L = bwLauf() || (ui.lauf = { S, liste: [], setzer: [] }), jetzt = nowMs();
  for (const e of liste) {
    // Zieht dieselbe Armee schon, geht es von dort weiter, wo sie gerade ist; ein zweites Wunder in einer Stadt löst das erste ab
    const alt = (e.art === 'zug' || e.art === 'wunder') && L.liste.find(x => x.art === e.art && x.id === e.id);
    if (alt && e.art === 'zug') Object.assign(e, bwZug(S, e, alt.weg.concat(e.weg.slice(1)), bwOrt(alt, jetzt)));
    L.liste = L.liste.filter(x => x !== alt).concat(e);
    if (e.gebiet) ui.sel = null;               // die Auswahl läge auf der wachsenden Grenze
  }
}
// Der eigene Lauf, solange sich noch etwas bewegt – oder null: vorbei, abgeschaltet, oder ein anderer Spielstand
function bwLauf() {
  const L = ui.lauf, jetzt = nowMs();
  if (!L) return null;
  if (L.S === S && bwAn()) L.liste = L.liste.filter(e => bwZeit(e, jetzt) < e.dauer); else L.liste = [];
  return L.liste.length ? L : (ui.lauf = null);
}
// Der Lauf einer Szene, ab jetzt; bei reduzierter Bewegung gleich am Ende
const bwSzene = s => ({ liste: bwListe(s.vor, s.nach, s.pi, ANIM_MS * (s.tempo || 1), forschStill() ? -Infinity : nowMs(), true), setzer: [] });
// Wie viele Takte ein Lauf dauert, ab seinem Beginn
const bwDauer = L => Math.max(0, ...L.liste.map(e => e.dauer));

/* ------------------------------------------------------------------ Grenzen
   `gebiet`: was wächst – die Stadt mit ihrem Umland oder das eine Feld –, `neu`: was davon dem Reich noch nicht gehörte,
   `kanten`: seine Grenze ringsum. Von `an` bis `da` wächst es; grenzt es an eigenes Gebiet, vergeht danach die Naht. */
function bwGebiet(art, r, c, vorher, nachher) {
  const { warte, wachsen } = art === 'stadt' ? BW_STADT : BW_FELD, felder = [key(r, c)];
  if (art === 'stadt') felder.push(...neighbors(r, c).map(([a, b]) => key(a, b)).filter(k => nachher.has(k)));
  const gebiet = new Set(felder), neu = new Set(felder.filter(k => !vorher.has(k))), da = warte + wachsen;
  const naht = [...neu].some(k => neighbors(...unkey(k)).some(([a, b]) => vorher.has(key(a, b))));
  return { ort: [r, c], gebiet, neu, kanten: grenzKanten(gebiet), an: warte, da, dauer: da + (naht ? BW_NAHT : 0) };
}
/* Die Grenze eines Reichs, solange an ihr etwas wächst (drawMap; sonst reichsGrenze): das bisherige Gebiet steht, das neue
   wächst daneben aus seiner Mitte – seine ganze Grenze, verkleinert, das Band so breit wie immer. Ist es da, gilt die
   gemeinsame Grenze; neu aufgebaut wird sie nur in diesem Augenblick. */
function bwGrenze(world, S2, pi, lauf) {
  const waechst = lauf.liste.filter(e => e.gebiet && e.pi === pi);
  if (!waechst.length) return false;
  const g = world.appendChild(svgEl('g', { class: 'bw-grenze' })), alles = reichsGebiet(S2, pi);
  let stand = '', setzer = [];
  lauf.setzer.push(jetzt => {
    const da = waechst.map(e => bwZeit(e, jetzt) >= e.da);
    if (stand !== (stand = da.join())) setzer = bwGrenzeTeile(g, S2, pi, alles, waechst, da);
    setzer.forEach(f => f(jetzt));
  });
  return true;
}
function bwGrenzeTeile(g, S2, pi, alles, waechst, da) {
  g.innerHTML = '';
  const setzer = [], unten = g.appendChild(svgEl('g')), nachbar = x => key(...neighbor(...unkey(x.k), x.d));
  const band = kanten => { const teil = g.appendChild(svgEl('g')); return [teil, grenzBand(teil, kanten, S2, pi)]; };
  const vergeht = (teil, e, von, bis) => setzer.push(jetzt => teil.setAttribute('opacity', (1 - lfTeil(bwZeit(e, jetzt), von, bis)).toFixed(3)));
  const fest = new Set(alles);
  waechst.forEach((e, i) => { if (!da[i]) e.neu.forEach(k => fest.delete(k)); });
  let steht = grenzKanten(fest);
  waechst.forEach((e, i) => {
    if (da[i]) {
      // Die Naht: was bis eben zwischen dem Neuen und dem eigenen Gebiet daneben lag, von beiden Seiten
      const davor = grenzKanten(new Set([...fest].filter(k => !e.neu.has(k)))).filter(x => !e.gebiet.has(x.k) && e.neu.has(nachbar(x)));
      return vergeht(band(davor.concat(e.kanten.filter(x => fest.has(nachbar(x)))))[0], e, e.da, e.da + BW_NAHT);
    }
    /* Gehört ein Feld des neuen Umlands dem Reich schon (ein Anspruch, auf oder neben dem gegründet wird), geht seine
       Grenze zum Rest des Umlands auf, während die neue über es hinwegwächst … */
    const innen = steht.filter(x => e.gebiet.has(x.k) && e.neu.has(nachbar(x))), lang = e.da - e.an;
    steht = steht.filter(x => !innen.includes(x));
    vergeht(band(innen)[0], e, e.an, e.an + 0.35 * lang);
    const [x, y] = hexCenter(...e.ort, HEX), klein = e.art === 'stadt' ? 0.2 : 0;      // so weit liegt sie noch unter der Stadtscheibe
    const waechstMit = kanten => {
      const [teil, setze] = band(kanten);
      setzer.push(jetzt => setze({ x, y, s: klein + (1 - klein) * bwBremst(lfTeil(bwZeit(e, jetzt), e.an, e.da)) }));
      return teil;
    };
    waechstMit(e.kanten.filter(z => e.neu.has(z.k)));
    // … und wo dieses Feld außen liegt, geht die neue kurz vor dem Ziel in seiner auf – doppelt wäre sie dort zu dunkel
    vergeht(waechstMit(e.kanten.filter(z => !e.neu.has(z.k))), e, e.an + 0.6 * lang, e.da);
  });
  grenzBand(unten, steht, S2, pi);
  return setzer;
}
// Wächst gerade um dieses Feld eine Grenze oder darauf ein Wunder? Bei reduzierter Bewegung nicht, dort steht alles gleich da
const bwWaechst = (lauf, [r, c]) => !!lauf && lauf.liste.some(e => (e.gebiet || e.art === 'wunder') && e.ab > -Infinity && e.ort[0] === r && e.ort[1] === c);

/* ------------------------------------------------------------------ Armeen
   Der Weg als Linie: von Feldmitte zu Feldmitte, an jeder Biegung gerundet. `d`: so weit ist die Armee auf ihr. */
const BW_SCHRITT = 2 * Math.sin(Math.PI / 3);          // von Feld zu Feld, in Feldhalbmessern (HEX)
function bwZug(X, a, weg, start, spur) {
  const mitten = weg.map(([r, c]) => hexCenter(r, c, HEX)), punkte = [mitten[0]], bis = [0];
  const zu = p => {
    const v = punkte[punkte.length - 1], n = Math.hypot(p[0] - v[0], p[1] - v[1]);
    if (n > 1e-6) { punkte.push(p); bis.push(bis[bis.length - 1] + n); }
  };
  for (let i = 1; i < mitten.length - 1; i++) {
    const [a0, m, b0] = [mitten[i - 1], mitten[i], mitten[i + 1]];
    for (let j = 0; j <= 8; j++) {                     // Bogen von Kante zu Kante, die Feldmitte zieht ihn an
      const k = j / 8, u = 1 - k;
      zu([0, 1].map(q => u * u * (a0[q] + m[q]) / 2 + 2 * u * k * m[q] + k * k * (m[q] + b0[q]) / 2));
    }
  }
  zu(mitten[mitten.length - 1]);
  const lang = bis[bis.length - 1], felder = (lang - start) / (BW_SCHRITT * HEX);
  // Über einer Stadt (nur die Luftwaffe) liegt sie über deren Scheibe, sonst wie jede Armee darunter
  const oben = weg.slice(1).some(([r, c]) => !!cityAt(X, r, c));
  return { id: a.id, owner: a.owner, weg, punkte, bis, lang, start, oben, spur, dauer: bwZugDauer(Math.max(1, felder)) };
}
const bwOrt = (e, jetzt) => e.start + (e.lang - e.start) * lfSanft(lfTeil(bwZeit(e, jetzt), 0, e.dauer));
// Die Punkte der Linie bis zur Länge d; der letzte ist, wo die Armee gerade steht
function bwBis(e, d) {
  let i = 1;
  while (i < e.bis.length - 1 && e.bis[i] < d) i++;
  const k = Math.min(1, Math.max(0, (d - e.bis[i - 1]) / (e.bis[i] - e.bis[i - 1]))), [a, b] = [e.punkte[i - 1], e.punkte[i]];
  return e.punkte.slice(0, i).concat([[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]]);
}
function bwArmeen(world, S2, lauf, turn, oben) {
  lauf.liste.filter(e => e.art === 'zug' && e.oben === oben).forEach(e => {
    const armee = S2.armies.find(a => a.id === e.id);
    if (!armee) return;
    const spur = e.spur && world.appendChild(svgEl('polyline', {
      fill: 'none', stroke: civOf(S2.players[e.owner]).color, 'stroke-width': 3.5, 'stroke-dasharray': '6 5',
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.85, class: 'anim-spur', 'pointer-events': 'none',
    }));
    const g = world.appendChild(svgEl('g', { class: 'anim-armee', 'data-id': e.id, 'pointer-events': 'none' }));
    armeeMarke(g, S2, armee, 0, 0, turn);
    lauf.setzer.push(jetzt => {
      const punkte = bwBis(e, bwOrt(e, jetzt)), [x, y] = punkte[punkte.length - 1];
      g.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)})`);
      if (spur) spur.setAttribute('points', punkte.map(p => p.map(v => v.toFixed(1)).join(',')).join(' '));
    });
  });
}

/* ------------------------------------------------------------------ Fahne, Peitsche, Wunder – über allem */
const BW_OBEN = { feld: (g, e) => bwFahne(g, e), peitsche: (g, e) => bwPeitsche(g, e), wunder: (g, e) => bwWunder(g, e) };
function bwOben(world, lauf) {
  lauf.liste.forEach(e => {
    const zeichne = BW_OBEN[e.art];
    if (!zeichne || e.ab === -Infinity) return;        // bei reduzierter Bewegung (bwSzene) ist davon nichts mehr zu sehen
    const [x, y] = hexCenter(...e.ort, HEX), g = world.appendChild(svgEl('g', { class: 'bw-' + e.art, transform: `translate(${x},${y})`, 'pointer-events': 'none' }));
    const setze = zeichne(g, e);
    lauf.setzer.push(jetzt => setze(bwZeit(e, jetzt)));
  });
}
const BW_SCHWARZ = '#1c1916', BW_HELL = '#f7f1e0';     // fast schwarz; der helle Rand trägt es über Wald und Gebirge
const bwLinie = punkte => 'M' + punkte.map(p => p.map(v => v.toFixed(2)).join(',')).join('L');
/* Die Fahne steht in der Mitte des Felds: Sie springt von ihrem Fuß aus auf, das Tuch weht, und sie verblasst, während die
   Grenze ankommt. */
function bwFahne(g, e) {
  const fuss = [-6, 11], kopf = -13, breit = 17, hoch = 10.5, innen = g.appendChild(svgEl('g'));
  const mast = `M${fuss}L${fuss[0]},${kopf}`;
  innen.appendChild(svgEl('path', { d: mast, stroke: BW_HELL, 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }));
  const saum = innen.appendChild(svgEl('path', { fill: BW_HELL, stroke: BW_HELL, 'stroke-width': 2.8, 'stroke-linejoin': 'round' }));
  innen.appendChild(svgEl('path', { d: mast, stroke: BW_SCHWARZ, 'stroke-width': 2.2, 'stroke-linecap': 'round', fill: 'none' }));
  const tuch = innen.appendChild(svgEl('path', { fill: BW_SCHWARZ }));
  return t => {
    const s = lfHops(lfTeil(t, 0, e.an)), rand = oben => Array.from({ length: 9 }, (_, i) => {
      const u = i / 8;
      return [fuss[0] + breit * u, kopf + (oben ? 0 : hoch) + 2 * u * Math.sin(t * 13 - u * 5)];
    });
    const d = bwLinie(rand(true).concat(rand(false).reverse())) + 'Z';
    tuch.setAttribute('d', d); saum.setAttribute('d', d);
    innen.setAttribute('transform', `translate(0,${fuss[1]}) scale(${Math.max(0.001, s).toFixed(3)}) translate(0,${-fuss[1]})`);
    g.setAttribute('opacity', (t > 0 ? 1 - lfTeil(t, e.an + (e.da - e.an) * 0.55, e.da) : 0).toFixed(3));
  };
}
/* Die Peitsche: Die Hand ist links über der Stadt (am linken Kartenrand rechts), der Riemen erst nach hinten gelegt. Der
   Schwung läuft als Welle vom Griff zur Spitze – jedes Stück dreht sich etwas später nach vorn als das vor ihm –, bei
   BW_KNALL trifft die Spitze die Stadt. Danach fällt der Riemen aus und vergeht. Gerechnet für eine Hand rechts. */
const BW_RIEMEN = 60, BW_HAND = [36, -31], BW_STUECKE = 26;
function bwPeitsche(g, e) {
  const p = g.appendChild(svgEl('g', hexCenter(...e.ort, HEX)[0] < 60 ? {} : { transform: 'scale(-1,1)' }));
  const strich = (farbe, dick, attrs) => p.appendChild(svgEl('path', Object.assign({ fill: 'none', stroke: farbe, 'stroke-width': dick, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, attrs)));
  const saum = strich(BW_HELL, 2.8, { fill: BW_HELL }), riemen = p.appendChild(svgEl('path', { fill: '#4a3220' })), griff = strich('#2b1c10', 5);
  const blitz = [strich(BW_HELL, 5), strich(BW_SCHWARZ, 2.2)];
  return t => {
    // `schwung`: wie weit die Welle ist (bei 1,5 ist auch die Spitze vorn), `aus`: wie weit der Riemen ausgefallen ist
    const schwung = 1.5 * Math.pow(lfTeil(t, 0.08, BW_KNALL), 1.35), aus = lfTeil(t, BW_KNALL, BW_PEITSCHE), ort = [BW_HAND], winkel = [];
    for (let i = 1; i <= BW_STUECKE; i++) {
      const u = i / BW_STUECKE, hinten = 1.5 * u - 0.5;                              // nach rechts, die Spitze hängt
      const vorn = -3.84 - 0.25 * Math.sin(5 * u) * (1 - aus) - 0.8 * aus * u * u +    // nach links unten, dann hängend …
        0.35 * u * Math.sin(14 * aus) * (1 - aus);                                   // … und dabei schwingt er nach
      const w = hinten + (vorn - hinten) * lfSanft(lfTeil(schwung, 0.9 * u, 0.9 * u + 0.6)), [x, y] = ort[i - 1];
      winkel.push(w);
      ort.push([x + Math.cos(w) * BW_RIEMEN / BW_STUECKE, y + Math.sin(w) * BW_RIEMEN / BW_STUECKE]);
    }
    // eine Fläche, die zur Spitze hin schmal wird
    const rand = seite => ort.map(([x, y], i) => {
      const w = winkel[Math.min(i, BW_STUECKE - 1)], dick = seite * (2.1 * (1 - i / BW_STUECKE) + 0.7);
      return [x - Math.sin(w) * dick, y + Math.cos(w) * dick];
    });
    const d = bwLinie(rand(1).concat(rand(-1).reverse())) + 'Z';
    riemen.setAttribute('d', d); saum.setAttribute('d', d);
    griff.setAttribute('d', bwLinie(ort.slice(0, 6)));
    // der Knall: Striche um die Spitze, die auseinanderfahren
    const k = lfTeil(t, BW_KNALL, BW_KNALL + 0.2), [sx, sy] = ort[BW_STUECKE];
    const sterne = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const w = (i * 2 * Math.PI) / 7 + 0.3, [a, b] = [5 + 9 * k, 11 + 5 * k];
      return bwLinie([[sx + Math.cos(w) * a, sy + Math.sin(w) * a], [sx + Math.cos(w) * b, sy + Math.sin(w) * b]]);
    }).join('');
    blitz.forEach(el => { el.setAttribute('d', sterne); el.setAttribute('opacity', (k > 0 ? 1 - k * k : 0).toFixed(3)); });
    g.setAttribute('opacity', Math.min(lfTeil(t, 0, 0.08), 1 - lfTeil(t, BW_PEITSCHE - 0.22, BW_PEITSCHE)).toFixed(3));
  };
}
/* Ein Weltwunder (v126): Es steht auf dem Feld seiner Stadt und ragt darüber hinaus – auf dem iPad zwei Felder breit, auf
   kleinen Karten entsprechend größer, damit man es erkennt; am Kartenrand rückt es herein. Gezeichnet in js/ui/wunder.js:
   0 bis 1 ist der Bau, danach steht es, zuletzt verblasst es. */
const BW_WUNDER_PLATZ = [-45, -73, 90, 86], BW_WUNDER_GROSS = [1.25, 2.2], BW_WUNDER_BREIT = 102;    // sein Kasten (Boden bei 0), sein Maßstab, so breit in Bildpunkten soll es sein
function bwWunder(g, e) {
  const svg = g.ownerSVGElement, [breite, hoehe] = svg.getAttribute('viewBox').split(' ').slice(2).map(Number), [x, y] = hexCenter(...e.ort, HEX);
  const hinein = (n, von, bis) => Math.max(von, Math.min(bis, n)), [px, py, pb, ph] = BW_WUNDER_PLATZ;
  const s = hinein(BW_WUNDER_BREIT / (pb * kartenMassstab(svg, breite, hoehe)), ...BW_WUNDER_GROSS);
  const x0 = hinein(x, -px * s, breite - (px + pb) * s), y0 = hinein(y + 15, -py * s, hoehe - (py + ph) * s);
  g.setAttribute('transform', `translate(${x0.toFixed(1)},${y0.toFixed(1)}) scale(${s.toFixed(3)})`);
  g.setAttribute('data-k', e.k);
  g.appendChild(svgEl('rect', { x: px, y: py, width: pb, height: ph, fill: 'none', stroke: 'none', class: 'bw-platz' }));      // was ein Blatt verdecken könnte
  const bau = wuBaukasten(g);
  WUNDER_BAU[e.k](bau);
  return t => {
    bau.setze(t / BW_WUNDER.bau, t);
    g.setAttribute('opacity', (t > 0 ? 1 - lfTeil(t, BW_WUNDER.dauer - BW_WUNDER.weg, BW_WUNDER.dauer) : 0).toFixed(3));
  };
}
// Worin gezeichnet wird, was sonst auf diesem Feld liegt – Scheibe, Name, Auswahl, die Armee in der Stadt: Es macht dem Wunder
// Platz, solange es steht
function bwPlatz(world, [r, c], lauf) {
  const e = lauf && lauf.liste.find(x => x.art === 'wunder' && x.ab > -Infinity && x.ort[0] === r && x.ort[1] === c);
  if (!e) return world;
  const g = world.appendChild(svgEl('g', { class: 'bw-weicht' }));
  lauf.setzer.push(jetzt => {
    const t = bwZeit(e, jetzt), da = Math.min(lfTeil(t, 0, 0.1), 1 - lfTeil(t, BW_WUNDER.dauer - BW_WUNDER.weg, BW_WUNDER.dauer));
    g.setAttribute('opacity', (1 - da).toFixed(3));
  });
  return g;
}
// Die getroffene Stadt zuckt: worin ihre Scheibe gezeichnet wird
function bwStadt(world, ct, lauf) {
  const platz = bwPlatz(world, [ct.r, ct.c], lauf), e = lauf.liste.find(x => x.art === 'peitsche' && x.id === ct.id);
  if (!e) return platz;
  const g = platz.appendChild(svgEl('g', { class: 'bw-stadt' }));
  lauf.setzer.push(jetzt => {
    const k = lfTeil(bwZeit(e, jetzt), BW_KNALL, BW_KNALL + 0.24), weg = k < 1 ? 2.6 * Math.sin(k * 4 * Math.PI) * (1 - k) : 0;
    g.setAttribute('transform', `translate(${(-weg).toFixed(2)},${(weg * 0.6).toFixed(2)})`);
  });
  return g;
}
/* Etwas erst tun, wenn sich nichts mehr bewegt (v126: Nach einem Wunder die kostenlose Technologie wählen – ihr Fenster läge
   darüber). Ist noch ein anderes Fenster offen, wartet es auch darauf; ist der Zug inzwischen vorbei, unterbleibt es. */
function bwDanach(fn) {
  const S0 = S, cur = S.cur, runde = S.round, L = ui.lauf;
  const dann = () => {
    if (S !== S0 || S.cur !== cur || S.round !== runde || S.over || ui.combat || ui.anim) return;
    if ($('overlay').classList.contains('show')) return void setTimeout(dann, 300);
    fn();
  };
  setTimeout(dann, Math.max(0, ...L.liste.map(e => e.ab + e.dauer * e.takt)) - nowMs());
}
/* Ein offenes Blatt, das eine dieser Städte oder ein Wunder verdeckt, gleitet hinunter, bis die Peitschen verklungen sind oder
   das Wunder verblasst ist, und dann wieder herauf – beim Opfern und Bauen bleibt es ja offen. Sie warten, bis es unten ist. */
const BW_BLATT_MS = 180;                               // so lange gleitet es (.sheet, css/style.css)
let bwBlattUhr = 0;
function bwBlattWeg() {
  const L = ui.lauf, blatt = $('sheet'), jetzt = nowMs();
  const bis = { peitsche: BW_KNALL, wunder: BW_WUNDER.bau };
  const dran = L && blatt.classList.contains('open') ? L.liste.filter(e => bwZeit(e, jetzt) < bis[e.art]) : [];
  if (!dran.length) return;
  const b = blatt.getBoundingClientRect();
  const verdeckt = e => {
    const f = $('map').querySelector(e.art === 'wunder' ? `.bw-wunder[data-k="${e.k}"] .bw-platz` : `[data-r="${e.ort[0]}"][data-c="${e.ort[1]}"]`).getBoundingClientRect();
    return f.left < b.left + b.width && f.left + f.width > b.left && f.top < b.top + b.height && f.top + f.height > b.top;
  };
  if (!dran.some(verdeckt)) return;
  dran.forEach(e => { e.ab += BW_BLATT_MS; });
  blatt.classList.add('weg');
  clearTimeout(bwBlattUhr);
  bwBlattUhr = setTimeout(bwBlattDa, Math.max(...dran.map(e => e.ab + e.dauer * e.takt)) - jetzt);
}
// … und wieder da – auch, wenn inzwischen ein anderes gezeigt oder es geschlossen wird (sheet, closeSheet)
function bwBlattDa() {
  clearTimeout(bwBlattUhr);
  if (!$('sheet').classList.contains('weg')) return;
  $('sheet').classList.remove('weg');
  sheetCalm.until = nowMs() + SHEET_CALM_MS; sheetCalm.key = null;     // was unter den Finger gleitet, zählt nicht gleich
}
