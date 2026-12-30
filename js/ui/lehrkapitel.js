// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* js/ui/lehrkapitel.js – was die Fenster zu Beginn von Kapitel 1 bis 3 zeigen, Schritt für Schritt (Kapitel 3 seit v123,
   Kapitel 1 und 2 seit v124, Anweisungen des Autors). Wie sie laufen und womit sie zeichnen: js/ui/lehrfenster.js.
   Teil der Oberfläche; alle Skripte teilen einen globalen Gültigkeitsbereich, die Reihenfolge steht in index.html (die
   einzige Liste).

   Kapitel 1   1. dein Reich und was eine Stadt bringt   2. eine zweite Stadt: Platz, Preis, Ertrag
               3. Technologien: Ertrag, das nächste Zeitalter, der Würfel   4. Münzen springen ein, Übriges verfällt
               5. die Singularität – und womit es losgeht
   Kapitel 2   1. wachsen und was es bringt   2. was es kostet und wo es endet
               3. der Wirtschaftssieg, gezählt am Rundenende   4. neue Technologien
   Kapitel 3   1. Armeen bauen und ziehen   2. Armee gegen Armee am Zugende
               3. Armee gegen Stadt, die Belagerung   4. der Verteidiger stellt eine Armee dazu – sie bleibt
               5. der zweite Erfolg in Folge: die Stadt fällt, ist geplündert oder fort; die Hauptstadt

   Zahlen und Ausgang stehen nirgends von Hand: Erträge, Preise, Wachstum, Siegschwelle und jeden Kampf rechnen die
   Regeln (js/engine.js) an kleinen Spielständen (lfStand). */
// Je eine Karte: 0 Bauen und Ziehen · 1 Armee gegen Armee · 2 Kampf um die Stadt · 3 Kapitel 1 und 2
const LF_KARTEN = [
  ['GWGGMMG', 'WGGBGMM', 'GGGGWGG', 'GGGGGGW', 'WGFFGGG', 'GGGGGBG'],
  ['GGBBGGW', 'WGGGGWG', 'GGWGGGG', 'GGGGGGB', 'WGGGWGG', 'MMGGGGG'],
  ['GGGWWGG', 'GWGGGGB', 'BGGGFGG', 'GGGGGGG', 'WGGGGWM', 'GGGBGMM'],
  ['GGWGGMM', 'MFGGWGG', 'MFWGWWF', 'BGGGGFG', 'MMGWBGG', 'MMGGBGG'],
];
/* Sammelt die Schritte eines Kapitels: Fenster, Text der Sprechblase, ihre Spitze, das Bild (js/ui/lehrfenster.js,
   lfSchritt) – und wie breit die Blase höchstens wird, wo sie über dem Bogen steht (LF_BREIT) */
function lfBau() {
  const F = [];
  return [F, (fenster, text, an, bild, breit) => F.push({ fenster, text, an, bild, breit })];
}
const LF_BREIT = 90;                                       // Prozent des Bilds
const lfUeber = ([r, c], h) => { const [x, y] = lfOrt(r, c); return [x, y - h]; };       // so hoch über der Mitte eines Felds

/* ------------------------------------------------------------------ Kapitel 1: Forschung und Expansion */
// Wer du bist: „von Griechenland", „des Wikingerreichs" – je Grundreich, damit der Satz in beiden Sprachen stimmt
const LEHR_VOLK = {
  griechenland: () => T('von Griechenland'), england: () => T('von England'),
  russland: () => T('von Russland'), wikinger: () => T('des Wikingerreichs'),
};
function lehrFenster1() {
  const [F, schritt] = lfBau(), ich = lehrIchCiv(), heim = [3, 1], platz = [3, 4], weg = [heim, [3, 2], [3, 3], platz];
  // A: deine Hauptstadt · B: die zweite Stadt ist gegründet (kiSim: ohne Namen, wie die Planspiele der KI)
  const A = lfStand(3, [[0, ...heim, 1, true]]), preis = foundCost(A, 0, ...platz), schritte = foundDistance(A, 0, ...platz);
  const B = lfKopie(A, X => { X.kiSim = true; X.players[0].res.food = preis; foundCity(X, 0, ...platz); });
  const umHeim = lfErtraege(A, lfUmland(A, heim)), umPlatz = lfErtraege(B, lfUmland(B, platz));

  /* 1 – dein Reich und was eine Stadt bringt */
  const k = S.players[lehrIch()].civ, volk = LEHR_VOLK[k] ? LEHR_VOLK[k]() : ich.n;
  schritt(0, T('Du bist das Oberhaupt %s und führst dein Volk von der Steinzeit bis zur Singularität.', volk), lfUeber(heim, 21), (grund, e) => {
    lfKarte(grund, A);
    lfRechteck(grund, 8, 139, LF_B - 16, 43, { rx: 9 });
    const y = 155, start = 19, xs = [48, 105, 172, 238, 297], orte = [start].concat(xs), je = 480, t0 = 300, ende = t0 + 5 * je;
    const linie = (p, x2, farbe) => p.appendChild(svgEl('line', { x1: start, x2, y1: y, y2: y, stroke: farbe, 'stroke-width': 4, 'stroke-linecap': 'round' }));
    linie(grund, xs[4], LF_RAND);
    const gegangen = linie(e, start, ich.color);
    // die vier Zeitalter, am Ende die Singularität
    const punkte = AGES.concat(SINGULARITY.n).map((name, i) => {
      lfText(grund, name, xs[i], 176, 8.6, { art: 'serif', dick: i < 4 ? 400 : 700, kursiv: true });
      return e.appendChild(svgEl('circle', { cx: xs[i], cy: y, r: i < 4 ? 4.5 : 8, fill: LF_PAPIER, stroke: LF_RAND, 'stroke-width': 2 }));
    });
    const stern = lfStern(e, 17), welle = lfRing(e, '#e0b23a'), zeichen = lfDing(e, g => {
      g.appendChild(svgEl('circle', { r: 9.5, fill: LF_PAPIER, stroke: ich.color, 'stroke-width': 2.4 }));
      lfText(g, SYM[ich.sym], 0, 4.4, 12, { farbe: ich.color });
    });
    return [ende + 700, t => {
      const w = lfTeil(t, t0, ende) * 5, i = Math.min(4, Math.floor(w)), x = orte[i] + (orte[i + 1] - orte[i]) * lfSanft(w - i);
      gegangen.setAttribute('x2', x);
      punkte.forEach((p, j) => p.setAttribute('fill', x >= xs[j] - 1 && j < 4 ? ich.color : LF_PAPIER));
      zeichen(x, y, 1, 1 - lfTeil(t, ende, ende + 180));
      stern(xs[4], y, lfHops(lfTeil(t, ende, ende + 350)));
      welle(xs[4], y, lfTeil(t, ende + 60, ende + 700), 0.4, 1.1);
    }];
  });
  schritt(0, T('Jeden Zug bekommst du, was die sechs Felder um deine Stadt bringen.'), lfUeber(heim, 74), (grund, e) => {
    lfKarte(grund, A);
    const da = lfZeichen(e, umHeim), kasten = lfVorrat(e, 262, 94, [0, 1, 2], true), [ende, ernte] = lfErnte(e, umHeim, kasten, [0, 0, 0], 1000);
    return [ende + 200, t => { da(t, 150); ernte(t); }];
  });

  /* 2 – eine zweite Stadt: wo, was sie kostet, was sie bringt */
  const G = lfKopie(A, X => { X.players[0].res.food = preis; });       // genug für die nächsten Plätze, für weitere nicht
  schritt(1, T('„Stadt gründen“ zeigt, was jedes Feld bringt und was eine Stadt dort kostet.'), lfUeber(platz, 28), (grund, e) => {
    lfKarte(grund, G);
    const modus = lfKarte(e, G, { gruenden: true }), t0 = 300, leiste = lfLeiste(e, A, 'Stadt gründen', t0);
    return [1700, t => { leiste(t); lfDeckkraft(modus, lfTeil(t, t0 + LF_TIPP, t0 + LF_TIPP + 250)); }];
  });
  const stufe = [1, 2, 3, 4].map(n => foundCostOf(A.players[0], n * (n + 1) / 2, 0));       // die 2., 3., 4., 5. Stadt, ohne Weg
  schritt(1, T('Die zweite Stadt kostet %s Nahrung, dann %s,\u00a0%s,\u00a0%s\u00a0… – und dazu die Schritte ab der Hauptstadt.', ...stufe), lfUeber(platz, 28), (grund, e) => {
    lfKarte(grund, A);
    const orte = weg.map(f => lfOrt(...f)), bis = lfWeg(orte, true), spur = lfSpur(e, LF_ROT), t0 = 700, ende = t0 + 420 * schritte;
    const zahlen = orte.slice(1).map((_, i) => lfDing(e, g => lfSchrift(g, i + 1, 13, LF_ROT))), schild = lfDing(e, g => foundPrice(g, 0, 13, preis, false));
    // darunter die Rechnung, Teil für Teil
    const tafel = e.appendChild(svgEl('g')), mitte = (orte[0][0] + orte[schritte][0]) / 2, y = 167;
    lfRechteck(tafel, mitte - 64, y - 14, 128, 28, { rx: 8 });
    const teil = (text, x, farbe, ab) => [lfDing(tafel, g => lfText(g, text, 0, 5.4, 15.5, { art: 'mono', farbe })), mitte + x, ab];
    const teile = [teil(stufe[0], -49, LF_TINTE, 200), teil('+ ' + schritte, -22, LF_ROT, ende - 100), teil('= ' + preis, 15, LF_TINTE, ende + 300),
      [lfDing(tafel, g => yieldMark(g, 0, 0, 1, '')), mitte + 46, ende + 380]];
    return [ende + 900, t => {
      const w = lfTeil(t, t0, ende) * schritte;
      spur(bis(w, f => f)[1]);
      zahlen.forEach((z, j) => z(orte[j + 1][0], orte[j + 1][1] + 15, lfHops(lfTeil(w, j + 0.8, j + 1.2))));
      lfDeckkraft(tafel, lfTeil(t, 50, 250));
      teile.forEach(([z, x, ab]) => z(x, y, lfHops(lfTeil(t, ab, ab + 300))));
      schild(orte[schritte][0], orte[schritte][1] - 13, lfHops(lfTeil(t, ende + 450, ende + 800)));
    }];
  });
  schritt(1, T('Ab dem nächsten Zug bringt auch sie den Ertrag ihrer sechs Felder.'), lfUeber(platz, 74), (grund, e) => {
    lfKarte(grund, A); lfZeichen(grund, umHeim)();
    const lauf = { liste: bwListe(A, B, 0, 800, 200), setzer: [] };      // die Stadt steht, dann wächst ihre Grenze
    const danach = lfKarte(e, B, { lauf }), alt = lfZeichen(e, umHeim), neu = lfZeichen(e, umPlatz), [x, y] = lfOrt(...platz);
    const minus = lfDing(e, g => fxWert(g, 0, 5, '−' + preis, 1, { gr: 17, farbe: LF_ROT }));
    alt();
    return [1900, t => {
      lfDeckkraft(danach, t < 200 ? 0 : 1);
      lauf.setzer.forEach(f => f(t));
      lfSchwebt(minus, t, 250, x, y - 24, 12);
      neu(t, 1100);
    }];
  });

  /* 3 – Technologien: mehr Ertrag, das nächste Zeitalter, der Würfel */
  const mathe = TECH_BY_KEY.mathematik, C = lfKopie(B, X => { X.players[0].techs.mathematik = true; });
  const alle = X => lfErtraege(X, [...controlledTiles(X, 0)].map(unkey)), vorher = alle(B), nachher = alle(C);
  const plus = tileYield(C, 0, 'W')[0] - tileYield(B, 0, 'W')[0];
  schritt(2, T('Technologien steigern deine Erträge – hier jeden Wald um %s Wissenschaft.', plus), lfUeber([2, 4], 30), (grund, e) => {
    lfKarte(grund, B);
    const kx = LF_B / 2, ky = 164, t0 = 350, ab = t0 + LF_TIPP + 400;
    // Was schon da war, rückt an seinen neuen Platz; was dazukommt, fliegt eines nach dem anderen aus der Karte
    let neue = 0;
    const dinge = nachher.map(z => {
      const v = vorher.find(q => q.feld === z.feld && q.i === z.i);
      return { z, von: v ? v.ort : [kx, ky - 10], neu: !v, ab: v ? ab + 300 : ab + 220 * neue++, setze: lfDing(e, g => yieldMark(g, 0, 0, z.i, z.n, z.k)) };
    });
    const karte = lfTech(e, mathe, techCost(B, 0, mathe), kx, ky, 122, 34, techEffect(mathe, B)), finger = lfFinger(e, kx + 30, ky + 8, t0);
    return [ab + 220 * (neue - 1) + 950, t => {
      karte(t < t0 + LF_TIPP ? 'frei' : 'da', 1, 1 - 0.04 * finger(t));
      for (const d of dinge) {
        const da = d.ab + (d.neu ? 650 : 300), s = lfSanft(lfTeil(t, d.ab, da)), [x, y] = d.von.map((v, j) => v + (d.z.ort[j] - v) * s);
        d.setze(x, y, d.neu ? lfStoss(lfTeil(t, da, da + 250)) : 1, d.neu && s === 0 ? 0 : 1);
      }
    }];
  });
  /* Zwei Zeitalter des Bogens: oben die Antike, ihre erste Technologie wird erforscht; unten das Mittelalter, über das im
     nächsten Schritt die Würfel entscheiden – ab 4 verfügbar wie im Spiel (rollAvailability) */
  const antike = [['frei', 'aus', 'frei'], ['frei', 'frei', 'aus']], wuerfel = [5, 2, 4], wird = n => n + availBonus(A.players[0]) >= 4 ? 'frei' : 'aus';
  const zeile = (a, i) => (a ? 140.5 : 78.5) + 17 * i, bogenOben = [lfSpalte(0), 45];
  const brett = grund => {
    lfBogen(grund, A);
    return [0, 1].map(a => {
      lfZeitalter(grund, a, a ? 125.5 : 65.5);
      return felderVon(A).map((_, f) => techsIn(f, a, A).map((t, i) => lfFach(grund, A, t, f, zeile(a, i), 14)));
    });
  };
  const zeigeAntike = (spalten, erforscht) => spalten.forEach((spalte, f) => spalte.forEach((karte, i) => karte(erforscht && !f && !i ? 'da' : antike[f][i])));
  const rahmenUnten = p => {                               // golden um das Mittelalter der linken Spalte
    const g = p.appendChild(svgEl('g'));
    lfRechteck(g, LF_SPALTE[0] - 4, 131, LF_SPALTE_B + 8, 53, { rx: 6, fill: 'rgba(255,214,102,.28)', stroke: '#b8860b', 'stroke-width': 2 });
    return o => lfDeckkraft(g, o);
  };
  schritt(2, T('Deine erste Technologie eines Zeitalters öffnet das nächste – in ihrer Spalte.'), bogenOben, (grund, e) => {
    const [oben, unten] = brett(e), rahmen = rahmenUnten(e), t0 = 350, ab = t0 + LF_TIPP, finger = lfFinger(e, lfSpalte(0) + 25, zeile(0, 0) + 3, t0);
    return [ab + 1150, t => {
      zeigeAntike(oben, t >= ab); finger(t);
      unten[1].forEach(karte => karte('zu'));
      unten[0].forEach((karte, i) => lfDreht(karte, 'zu', 'offen', t, ab + 350 + 130 * i, ab + 750 + 130 * i));
      rahmen(lfTeil(t, ab + 250, ab + 500));
    }];
  }, LF_BREIT);
  schritt(2, T('Ein Würfel entscheidet, was dort verfügbar ist: etwa die Hälfte, mindestens eine.'), bogenOben, (grund, e) => {
    const [oben, unten] = brett(e), rahmen = rahmenUnten(e), steht = i => 900 + 420 * i, letzter = steht(wuerfel.length - 1);
    const dinge = wuerfel.map((_, i) => lfWuerfel(e, lfSpalte(0) + LF_SPALTE_B / 2 - 32, zeile(1, i)));
    zeigeAntike(oben, true); unten[1].forEach(karte => karte('zu'));
    return [letzter + 750, t => {
      rahmen(1 - lfTeil(t, letzter + 300, letzter + 600));
      dinge.forEach((w, i) => {
        if (t < steht(i)) w(1 + (Math.floor(t / 85) * 5 + 2 * i) % 6, lfHops(lfTeil(t, 100 + 90 * i, 400 + 90 * i)));       // rollt noch
        else w(wuerfel[i], lfStoss(lfTeil(t, steht(i), steht(i) + 250)));
      });
      unten[0].forEach((karte, i) => lfDreht(karte, 'offen', wird(wuerfel[i]), t, steht(i) + 250, steht(i) + 600));
    }];
  }, LF_BREIT);

  /* 4 – Münzen springen ein, und was am Zugende übrig ist */
  const vorrat = { food: 2, coins: 5 }, D = lfKopie(A, X => { Object.assign(X.players[0].res, vorrat); });
  const zahlt = costPaid(D, 0, { food: preis }), kurs = rates(D, 0).coinsToFood;
  schritt(3, T('Fehlt Nahrung oder Wissenschaft, springen Münzen ein: %s für 1.', kurs), [236, 92], (grund, e) => {
    lfKarte(grund, A);
    lfRechteck(grund, 28, 92, 280, 90, { rx: 10 });
    const kasten = lfVorrat(e, 70, 122, [1, 2]), y = 118, je = 380, t0 = 500, flug = 520, fertig = t0 + je * (preis - 1) + flug;
    // je Nahrung des Preises ein Platz: erst was im Vorrat ist, dann je `kurs` Münzen
    const fluege = Array.from({ length: preis }, (_, i) => {
      const x = 136 + 45 * i, ab = t0 + je * i;
      grund.appendChild(svgEl('circle', { cx: x, cy: y, r: 17, fill: '#fffdf6', stroke: LF_RAND, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }));
      yieldMark(grund, x, y, 1, '', 1.15, { opacity: 0.25 });
      if (i < zahlt.food) return [{ i: 1, ab, nach: [x, y], k: 1.15 }];
      return Array.from({ length: kurs }, (_, j) => ({ i: 2, ab, nach: [x + (j - (kurs - 1) / 2) * 13, y + (j % 2 ? 4 : -4)], k: 1 }));
    }).flat().map(f => Object.assign(f, { ding: lfDing(e, g => yieldMark(g, 0, 0, f.i, '', f.k)) }));
    const knopf = lfZeile(e, 116, 149, 180, T('Stadt gründen'));
    return [fertig + 500, t => {
      fluege.forEach(f => {
        const s = lfSanft(lfTeil(t, f.ab, f.ab + flug)), [x, yy] = kasten[f.i].ort.map((v, j) => v + (f.nach[j] - v) * s);
        f.ding(x, yy - 14 * Math.sin(Math.PI * s), 1, s > 0 ? 1 : 0);
      });
      const fort = i => fluege.filter(f => f.i === i && t >= f.ab).length;
      kasten[1].setze(vorrat.food - fort(1)); kasten[2].setze(vorrat.coins - fort(2));
      // der Knopf zeigt wie im Spiel, was tatsächlich abgeht
      if (t < fertig) knopf([[preis, 1]], '', true);
      else knopf([[zahlt.food, 1], [zahlt.coins, 2]], '', true, lfStoss(lfTeil(t, fertig, fertig + 250), 0.06));
    }];
  });
  schritt(3, T('Was am Ende deines Zugs übrig ist, verfällt. Der nächste bringt neues Einkommen.'), [290, 66], (grund, e) => {
    lfKarte(grund, A); lfZeichen(grund, umHeim)();
    const rest = [1, 0, vorrat.coins - zahlt.coins], kasten = lfVorrat(e, 290, 82), t0 = 500, ab = t0 + LF_TIPP;
    const minus = rest.map(n => lfDing(e, g => lfSchrift(g, n ? '−' + n : '', 15, LF_ROT))), knopf = lfZugende(e, t0);
    const [ende, ernte] = lfErnte(e, umHeim, kasten, [0, 0, 0], ab + 1100);
    return [ende + 200, t => {
      ernte(t); knopf(t);
      if (t < ab + 500) rest.forEach((n, i) => kasten[i].setze(t < ab ? n : 0, n ? lfStoss(lfTeil(t, ab, ab + 250)) : 1));
      minus.forEach((m, i) => lfSchwebt(m, t, ab, kasten[i].ort[0] - 30, kasten[i].ort[1], -12));
    }];
  });

  /* 5 – der Sieg, und womit es losgeht */
  schritt(4, T('Je eine Technologie der Moderne pro Spalte, dann die Singularität: Du gewinnst!'), [LF_B / 2, 45], (grund, e) => {
    lfBogen(grund, A);
    // je Zeitalter eine Karte in jeder Spalte, die von oben nach unten erforscht werden; darunter die Singularität
    const y = a => 77.5 + 27 * a, felder = felderVon(A).length, da = (a, f) => 350 + 260 * (a * felder + f), offen = da(3, felder - 1) + 350, t0 = offen + 250, ab = t0 + LF_TIPP;
    const karten = AGES.map((_, a) => {
      lfZeitalter(grund, a, y(a) - 11.5);
      return felderVon(A).map((_, f) => lfFach(e, A, techsIn(f, a, A)[0], f, y(a), 14));
    });
    const ziel = lfTech(e, SINGULARITY, techCost(A, 0, SINGULARITY), LF_B / 2, 178.5, LF_SPALTE_B, 15), sx = (LF_B - LF_SPALTE_B) / 2 - 5;
    const welle = lfRing(e, '#e0b23a'), stern = lfStern(e, 24), finger = lfFinger(e, LF_B / 2 + 24, 181, t0);
    return [ab + 900, t => {
      karten.forEach((reihe, a) => reihe.forEach((karte, f) => {
        const zustand = t >= da(a, f) ? 'da' : !a || t >= da(a - 1, f) ? 'frei' : 'zu';
        karte(zustand, 1, lfStoss(lfTeil(t, da(a, f), da(a, f) + 250), 0.05));
      }));
      ziel(t < offen ? 'zu' : t < ab ? 'frei' : 'da', 1, lfStoss(lfTeil(t, offen, offen + 250), 0.08)); finger(t);
      stern(sx, 178.5, lfHops(lfTeil(t, ab, ab + 350)));
      welle(sx, 178.5, lfTeil(t, ab + 60, ab + 800), 0.4, 1.6);
    }];
  }, LF_BREIT);
  schritt(4, T('Gründe als Erstes eine zweite Stadt.'), [LF_B / 2, LF_H - 29], (grund, e) => {
    lfKarte(grund, A);
    const leiste = lfLeiste(e, A, 'Stadt gründen', 400);
    return [1500, t => leiste(t)];
  });
  return F;
}

/* ------------------------------------------------------------------ Kapitel 2: Wachstum und Wirtschaftssieg */
function lehrFenster2() {
  const [F, schritt] = lfBau(), ich = lehrIchCiv(), er = lehrErCiv(), heim = [3, 1], zwei = [3, 4], drueben = [3, 5], letzte = liste => liste[liste.length - 1];
  // Wachsen nach der Regel: jede eigene Stadt einmal, bezahlt
  const waechst = X => lfKopie(X, Y => {
    Object.assign(Y.players[0].res, { food: 99, coins: 99 });
    citiesOf(Y, 0).forEach(ct => { ct.grown = 0; growCity(Y, 0, ct, 'paid'); });
  });
  const plusEins = (p, farbe = LF_GRUEN) => lfDing(p, g => lfSchrift(g, '+1', 15, farbe)), gross = (t, seit) => lfStoss(lfTeil(t, seit, seit + 350), 0.29);

  /* 1 – wachsen, und was es bringt */
  const A = lfStand(3, [[0, ...heim, 1, true], [0, ...zwei, 1, false]]), A1 = waechst(A), A2 = waechst(A1);
  schritt(0, T('Deine Städte können jetzt wachsen: jede einmal je Zug um 1 Bevölkerung.'), lfUeber(heim, 34), (grund, e) => {
    lfKarte(grund, A);
    // einmal, „Zug beenden“, noch einmal
    const t1 = 400, t0 = 1300, t2 = t0 + LF_TIPP + 500, orte = A.cities.map(ct => lfOrt(ct.r, ct.c));
    const scheiben = A.cities.map((ct, i) => lfScheibe(e, ich, ct, orte[i])), plus = orte.map(() => plusEins(e)), knopf = lfZugende(e, t0);
    return [t2 + 900, t => {
      const X = t < t1 ? A : t < t2 ? A1 : A2, seit = t < t2 ? t1 : t2;
      scheiben.forEach((s, i) => s(X.cities[i].pop, gross(t, seit)));
      plus.forEach((p, i) => lfSchwebt(p, t, seit, orte[i][0] + 24, orte[i][1] - 8, 12));
      knopf(t);
    }];
  });
  const E = lfStand(3, [[0, ...heim, 2, true]]), E1 = waechst(E), bringt = X => incomeBreakdown(X, 0).total;
  schritt(0, T('Jede Bevölkerung bringt 1 Wissenschaft und 1 Münze, isst aber 1 Nahrung.'), lfUeber(heim, 20), (grund, e) => {
    lfKarte(grund, E);
    const ort = lfOrt(...heim), vor = bringt(E), nach = bringt(E1), kasten = lfVorrat(e, 290, 84), t1 = 300, t0 = 900, an = t0 + LF_FLUG;
    // Wissenschaft und Münze fliegen aus der Stadt in ihr Kästchen, die Nahrung aus ihrem in die Stadt
    const fluege = [0, 1, 2].map(i => {
      const d = nach[i] - vor[i], box = kasten[i].ort, ding = lfDing(e, g => yieldMark(g, 0, 0, i, Math.abs(d), 1.15));
      return d < 0 ? { i, ding, von: box, nach: ort, zaehlt: t0 } : { i, ding, von: ort, nach: box, zaehlt: an };
    });
    const stadt = lfScheibe(e, ich, E.cities[0], ort), plus = plusEins(e);
    return [an + 700, t => {
      stadt((t < t1 ? E : E1).cities[0].pop, gross(t, t1) * lfStoss(lfTeil(t, an, an + 250)));
      lfSchwebt(plus, t, t1, ort[0] + 24, ort[1] - 8, 12);
      fluege.forEach(f => {
        const w = lfTeil(t, t0, an), s = lfSanft(w), [x, y] = f.von.map((v, j) => v + (f.nach[j] - v) * s), da = t >= f.zaehlt;
        f.ding(x, y - 18 * Math.sin(Math.PI * w), 1, w > 0 && w < 1 ? 1 : 0);
        kasten[f.i].setze((da ? nach : vor)[f.i], da ? lfStoss(lfTeil(t, f.zaehlt, f.zaehlt + 250)) : 1);
      });
    }];
  });

  /* 2 – was es kostet, und wo es endet */
  schritt(1, T('Wachsen kostet je Bevölkerung, die schon da ist, 1 Nahrung und 1 Münze.'), [LF_B / 2, 80], (grund, e) => {
    lfKarte(grund, E);
    lfRechteck(grund, 10, 82, LF_B - 20, 92, { rx: 10 });
    // dieselbe Stadt mit 1, 2, 3, 4 Bevölkerung, dazwischen, was der Schritt kostet
    const xs = [44, 126, 209, 292], y = 143, je = 600, scheiben = xs.map((_, i) => lfDing(e, g => fxStadt(g, 0, 0, ich, i + 1, true, 1.1)));
    const wege = xs.slice(1).map((_, i) => lfDing(e, g => {
      const p = growPrice(E, 0, { pop: i + 1 });
      fxPfeil(g, -20, 21, y); fxWert(g, 0, 109, p.food, 1, { gr: 15 }); fxWert(g, 0, 129, p.coins, 2, { gr: 15 });
    }));
    return [je * 3 + 500, t => {
      scheiben.forEach((s, i) => s(xs[i], y, i ? lfHops(lfTeil(t, je * i + 150, je * i + 500)) : 1));
      wege.forEach((w, i) => w((xs[i] + xs[i + 1]) / 2, 0, 1, lfTeil(t, 100 + je * i, 350 + je * i)));
    }];
  });
  // Wie weit das Umland eine Stadt ernährt: sie wächst, bis die Regel nein sagt
  const reihe = [lfStand(3, [[0, ...heim, 1, true]])];
  while (reihe.length < 9 && !growthBlocked(letzte(reihe), 0, letzte(reihe).cities[0])) reihe.push(waechst(letzte(reihe)));
  schritt(1, T('Fiele dein Nahrungseinkommen unter 0, wächst keine Stadt mehr.'), [268, 84], (grund, e) => {
    lfKarte(grund, reihe[0]);
    const je = 800, t0 = 500, zu = t0 + je * (reihe.length - 2) + 400, stadt = lfScheibe(e, ich, reihe[0].cities[0], lfOrt(...heim));
    const kasten = lfVorrat(e, 268, 100, [1])[1], rot = lfDing(e, g => lfRechteck(g, -32, -14.5, 64, 29, { rx: 7, fill: 'none', stroke: LF_ROT, 'stroke-width': 3 }));
    const knopf = lfZeile(e, 128, 138, 200, T('Bevölkerungswachstum'));
    return [zu + 700, t => {
      const [n, seit] = lfTakt(t, t0, je, reihe.length - 1), X = reihe[n], preis = growPrice(X, 0, X.cities[0]), nahrung = bringt(X)[1], aus = t >= zu;
      stadt(X.cities[0].pop, n ? gross(t, seit) : 1);
      kasten.setze(nahrung > 0 ? '+' + nahrung : nahrung, n ? lfStoss(lfTeil(t, seit, seit + 250)) : 1);
      knopf([[preis.food, 1], [preis.coins, 2]], aus ? T('Zu wenig Nahrungseinkommen.') : '', !aus);
      rot(268, 100, 1, aus ? 1 : 0);
    }];
  });

  /* 3 – der Wirtschaftssieg: dein Anteil an der Weltbevölkerung, gezählt am Rundenende */
  const W = (mein, sein) => lfStand(3, [[0, ...heim, mein, true], [1, ...drueben, sein, true]]);
  const schwelle = victoryOption(W(1, 1), W(1, 1).players[0]), reicht = X => victoryMet(schwelle, popOf(X, 0), worldPop(X));
  // Deine Bevölkerung wächst von genau 4/5 – das reicht noch nicht – darüber hinaus; danach wächst die des Gegners, bis es
  // nicht mehr reicht
  const mein = [W(8, 2)];
  while (mein.length < 2 || !reicht(mein[mein.length - 2])) mein.push(W(popOf(letzte(mein), 0) + 1, 2));
  const sein = [letzte(mein)];
  while (reicht(letzte(sein))) sein.push(W(popOf(sein[0], 0), popOf(letzte(sein), 1) + 1));
  const wx = 157, wy = 162, strich = lfWeltStrich(schwelle, wx), marke = [strich, wy - 25];
  schritt(2, T('Du gewinnst mit mehr als %s der Weltbevölkerung.', schwelle.label), marke, (grund, e) => {
    lfKarte(grund, mein[0]);
    const je = 700, t0 = 500, letzter = mein.length - 1, stadt = lfScheibe(e, ich, mein[0].cities[0], lfOrt(...heim));
    const welt = lfWelt(e, ich, schwelle, wx, wy), welle = lfRing(e, '#e0b23a');
    return [t0 + je * (letzter - 1) + 1100, t => {
      const [n, seit] = lfTakt(t, t0, je, letzter);
      stadt(popOf(mein[n], 0), n ? gross(t, seit) : 1);
      welt(mein[n], mein[Math.max(0, n - 1)], lfSanft(lfTeil(t, seit, seit + 350)));
      welle(strich, wy + 14.5, n === letzter ? lfTeil(t, seit + 250, seit + 950) : 0, 0.3, 1.1);
    }];
  });
  schritt(2, T('Gezählt wird am Rundenende – nach dem Zug deines Gegners.'), marke, (grund, e) => {
    lfKarte(grund, sein[0]);
    // golden, wer am Zug ist: du, nach „Zug beenden“ er; am Rundenende zählt der Balken
    const je = 700, tipp = 600, ab = tipp + LF_TIPP + 200, t0 = ab + 500, zaehlt = t0 + je * (sein.length - 1) + 200, ort = lfOrt(...drueben);
    const [du, ihn] = [heim, drueben].map(f => lfGold(e, f, true)), stadt = lfScheibe(e, er, sein[0].cities[1], ort), plus = plusEins(e, er.color);
    const welt = lfWelt(e, ich, schwelle, wx, wy), knopf = lfZugende(e, tipp), urteil = lfDing(e, g => lfSchrift(g, '✕', 24, LF_ROT));
    return [zaehlt + 700, t => {
      const [n, seit] = lfTakt(t, t0, je, sein.length - 1);
      knopf(t); du(1 - lfTeil(t, ab, ab + 200)); ihn(Math.min(lfTeil(t, ab, ab + 200), 1 - lfTeil(t, zaehlt - 200, zaehlt)));
      stadt(popOf(sein[n], 1), n ? gross(t, seit) : 1);
      lfSchwebt(plus, t, n ? seit : t + 1, ort[0] + 25, ort[1] - 8, 12);
      welt(sein[n], sein[Math.max(0, n - 1)], lfSanft(lfTeil(t, seit, seit + 350)));
      urteil(wx + 63, wy - 5, lfHops(lfTeil(t, zaehlt, zaehlt + 350)));
    }];
  });

  /* 4 – die neuen Technologien (LEHR_OHNE), hier die der Antike */
  schritt(3, T('Unter „Forschen“ warten neue Technologien – probiere sie aus.'), [LF_B / 2, 45], (grund, e) => {
    lfBogen(grund, A);
    lfZeitalter(grund, 0, 67);
    const neue = [];
    felderVon(A).forEach((_, f) => techsIn(f, 0, A).forEach((t, i) => {
      const neu = LEHR_OHNE.includes(t.k), karte = lfFach(neu ? e : grund, A, t, f, 83 + 20 * i, 16);
      if (neu) neue.push(karte); else karte('offen');
    }));
    return [350 * neue.length + 600, t => neue.forEach((karte, i) => karte('frei', 1, Math.max(0.01, lfHops(lfTeil(t, 300 + 350 * i, 650 + 350 * i)))))];
  }, LF_BREIT);
  return F;
}

/* ------------------------------------------------------------------ Kapitel 3: Militär */
function lehrFenster3() {
  const [F, schritt] = lfBau(), ich = lehrIchCiv(), er = lehrErCiv();
  const werteOben = LF_WERTE_Y - 15;                       // die Spitze an der Oberkante der Werte

  /* 1 – bauen und ziehen */
  const heim = [3, 1], A0 = lfStand(0, [[0, ...heim, 2, true]]), A1 = lfStand(0, [[0, ...heim, 2, true]], [[0, ...heim]]);
  schritt(0, T('Armeen baust du in deinen Städten.'), lfUeber(heim, 42), (grund, e) => {
    lfKarte(grund, A0);
    const [x, y] = lfOrt(...heim), armee = lfDing(e, g => fxArmee(g, 0, 0, ich));
    const preis = lfDing(e, g => fxWert(g, 0, 5, '−' + armyCost(A0, 0), 2, { gr: 17, farbe: LF_ROT }));
    return [1300, t => {
      const k = lfHops(lfTeil(t, 200, 700));
      armee(x, y - 24 * Math.min(1, k), k);
      preis(x + 42, y + 8 - 14 * lfSanft(lfTeil(t, 200, 1100)), 1, lfTeil(t, 200, 400));
    }];
  });
  const weg = [heim, [3, 2], [3, 3], [3, 4]];
  schritt(0, T('Jede Armee zieht bis zu %s Felder je Zug.', MOVE_BASE), lfUeber(weg[3], 30), (grund, e) => {
    lfKarte(grund, A1, { ohne: [101], reichweite: [...armyReach(A1, A1.armies[0]).keys()].map(unkey) });
    const [ende, zug] = lfZug(e, ich, weg, 500, 480, { ab: 24, zahlen: true });
    return [ende + 100, t => zug(t)];
  });
  const A2 = lfStand(0, [[0, ...heim, 2, true]], [[0, ...weg[3]], [0, ...heim]]);
  schritt(0, T('Bevor dein Zug endet, muss jede Armee die Stadt verlassen.'), lfUeber(heim, 42), (grund, e) => {
    lfKarte(grund, A2, { ohne: [102] });
    const [ende, zug] = lfZug(e, ich, [heim, [4, 2]], 900, 480, { ab: 24 });
    return [ende + 100, t => zug(t, lfHops(lfTeil(t, 150, 600)))];
  });

  /* 2 – Armee gegen Armee. Angegriffen wird von selbst: Wer „Zug beenden“ antippt, greift mit allen Armeen an */
  const feind = [3, 3], links = [3, 2], rechts = [3, 4], [fx, fy] = lfOrt(...feind);
  const B1 = lfStand(1, [], [[0, ...links], [0, ...rechts], [1, ...feind]]), [B2, kB] = lfKampf(B1);
  // zwei Pfeile von beiden Seiten auf die Armee: gegenüberliegend
  const zange = e => {
    const g = e.appendChild(svgEl('g')), w = (lfOrt(...rechts)[0] - fx) / 2;
    for (const s of [-1, 1]) g.appendChild(svgEl('path', { d: `M${fx + s * (w + 5)},${fy - 8}L${fx + s * (w - 5)},${fy}L${fx + s * (w + 5)},${fy + 8}Z`,
      fill: ich.color, stroke: LF_KREIDE, 'stroke-width': 2, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }));
    return o => lfDeckkraft(g, o);
  };
  schritt(1, T('Flankiere eine gegnerische Armee: zwei deiner Armeen auf gegenüberliegenden Seiten.'), lfUeber(feind, 32), (grund, e) => {
    lfKarte(grund, B1, { ohne: [101, 102, 103] });
    const feld = lfKampffeld(e, B1, kB), pfeile = zange(e);
    fxArmee(e, fx, fy, er);
    const [, a] = lfZug(e, ich, [[3, 0], [3, 1], links], 300, 480), [ende, b] = lfZug(e, ich, [[4, 2], [4, 3], [4, 4], rechts], 300, 480);
    return [ende + 500, t => { a(t); b(t); const k = lfTeil(t, ende + 100, ende + 400); feld(k); pfeile(k); }];
  });
  schritt(1, T('Endet ein Zug, greifen alle Armeen dieses Reichs von selbst an – hier mit Macht %s gegen %s.', kB.a, kB.d), [fx, werteOben], (grund, e) => {
    lfKarte(grund, B1, { ohne: [103] });
    lfKampffeld(e, B1, kB); zange(e);
    fxArmee(e, fx, fy, er);
    const w = lfWerte(e, fx, B1), t0 = 300, ab = t0 + LF_TIPP + 100, knopf = lfZugende(e, t0);
    return [ab + 1450, t => {
      knopf(t);
      w.a(kB.a, lfHops(lfTeil(t, ab, ab + 400))); w.d(kB.d, lfHops(lfTeil(t, ab + 450, ab + 850)));
      w.z(kB.sieg ? '>' : '≤', lfHops(lfTeil(t, ab + 1000, ab + 1350)));
    }];
  });
  schritt(1, T('Deine ist größer – ihre Armee ist zerstört.'), [fx, werteOben], (grund, e) => {
    lfKarte(grund, B2);
    const feld = lfKampffeld(e, B1, kB), pfeile = zange(e), welle = lfRing(e, '#b8860b');
    const armee = lfDing(e, g => fxArmee(g, 0, 0, er)), w = lfWerte(e, fx, B1);
    w.a(kB.a); w.d(kB.d); w.z(kB.sieg ? '>' : '≤');
    return [1500, t => {
      const z = lfTeil(t, 250, 750), k = lfTeil(t, 750, 1150);
      armee(fx + (z < 1 ? 3 * Math.sin(z * 22) : 0), fy, 1 + 0.5 * k, 1 - k);
      welle(fx, fy, lfTeil(t, 750, 1300), 0.5, 1.7);
      const o = 1 - lfTeil(t, 1150, 1450); feld(o); pfeile(o);
    }];
  });

  /* 3 – Armee gegen Stadt. Rechts am Rand die Hauptstadt des Gegners: von dort kommt gleich Verstärkung */
  const stadt = [3, 2], [sx, sy] = lfOrt(...stadt), haupt = [3, 5], vorn = [3, 1], unten = [4, 2], hilfe = [3, 3];
  const C1 = lfStand(2, [[1, ...stadt, 3, false], [1, ...haupt, 4, true]], [[0, ...vorn]]), [C2, kC] = lfKampf(C1);
  // Die Plakette der Belagerung zeichnet die Ebene, wo sie sich bewegt oder über dem Gold liegen muss – dann die Karte nicht
  const marke = e => lfDing(e, g => siegeMarke(g, ich.color)), mx = sx + SIEGE_SPOTS[0][0], my = sy + SIEGE_SPOTS[0][1];
  const ohneMarke = X => lfKopie(X, Y => { Y.sieges = {}; });
  const wertA = [sx - 38, LF_WERTE_Y], wertD = [sx + 38, LF_WERTE_Y];
  schritt(2, T('Eine Armee neben einer gegnerischen Stadt greift am Ende deines Zugs die Stadt an.'), lfUeber(stadt, 32), (grund, e) => {
    lfKarte(grund, C1, { ohne: [101] });
    const feld = lfKampffeld(e, C1, kC), [ende, a] = lfZug(e, ich, [[3, 0], vorn], 400, 600), ab = ende + 250 + LF_TIPP, knopf = lfZugende(e, ende + 250);
    return [ab + 500, t => { a(t); knopf(t); feld(lfTeil(t, ab, ab + 300)); }];
  });
  schritt(2, T('Deine Macht zählt gegen ihre Bevölkerung: %s gegen %s.', kC.a, kC.d), [sx, werteOben], (grund, e) => {
    lfKarte(grund, C1);
    lfKampffeld(e, C1, kC);
    const w = lfWerte(e, sx, C1), a = lfFlug(e, kC.a, ich.color, lfOrt(...vorn), wertA, 400, 1000), d = lfFlug(e, kC.d, er.color, [sx, sy], wertD, 1200, 1800);
    return [2500, t => {
      a(t); d(t);
      w.a(kC.a, lfStoss(lfTeil(t, 1000, 1250)), lfTeil(t, 950, 1050)); w.d(kC.d, lfStoss(lfTeil(t, 1800, 2050)), lfTeil(t, 1750, 1850));
      w.z(kC.sieg ? '>' : '≤', lfHops(lfTeil(t, 2100, 2450)));
    }];
  });
  schritt(2, T('Erfolg: Die Stadt ist belagert. Es zählen nur erfolgreiche Angriffe – zwei in Folge erobern sie.'), [sx, werteOben], (grund, e) => {
    lfKarte(grund, C1);
    lfKampffeld(e, C1, kC);
    const w = lfWerte(e, sx, C1), m = marke(e);
    w.a(kC.a); w.d(kC.d); w.z(kC.sieg ? '>' : '≤');
    return [1000, t => m(mx, my, lfHops(lfTeil(t, 300, 800)))];
  });

  /* 4 – der Verteidiger stellt in seinem Zug eine Armee daneben. Die Belagerung bleibt (v124, Anweisung des Autors – bis
     v123 hieß es hier „gebrochen“): Darüber entscheidet erst dein nächster Angriff */
  const C3 = lfKopie(C2, X => X.armies.push({ id: 102, owner: 1, r: hilfe[0], c: hilfe[1], mp: MOVE_BASE })), [, kD] = lfKampf(C3);
  schritt(3, T('Dann stellt der Gegner in seinem Zug eine Armee neben die Stadt.'), lfUeber(hilfe, 30), (grund, e) => {
    lfKarte(grund, C2);
    const [ende, b] = lfZug(e, er, [haupt, [3, 4], hilfe], 900, 520, { ab: 24 });
    return [ende + 200, t => b(t, lfHops(lfTeil(t, 200, 650)))];
  });
  schritt(3, T('Ihre Macht kommt zur Verteidigung dazu: %s + %s = %s.', kC.d, LF_MACHT[1], kD.d), [wertD[0], werteOben], (grund, e) => {
    lfKarte(grund, C3);
    const w = lfWerte(e, sx, C3), plus = lfFlug(e, '+' + LF_MACHT[1], er.color, lfOrt(...hilfe), wertD, 600, 1250);
    return [1700, t => { plus(t); w.d(t < 1250 ? kC.d : kD.d, lfStoss(lfTeil(t, 1250, 1600))); w.a('', 1, 0); }];
  });
  schritt(3, T('Die Belagerung bleibt. Gebrochen ist sie erst, wenn dein nächster Angriff nicht höher als %s ist.', kD.d), [mx + 2, my - 9], (grund, e) => {
    lfKarte(grund, ohneMarke(C3));
    const m = marke(e), welle = lfRing(e, ich.color, 14), w = lfWerte(e, sx, C3, 166);       // darunter, was dein nächster Angriff braucht
    return [2700, t => {
      const puls = t < 800 ? lfTeil(t, 300, 800) : lfTeil(t, 800, 1300);
      m(mx, my, lfStoss(puls, 0.25)); welle(mx, my, puls, 0.6, 1.4);
      w.a('?', lfHops(lfTeil(t, 1450, 1850))); w.z('>', lfHops(lfTeil(t, 1800, 2150))); w.d(kD.d, lfHops(lfTeil(t, 2100, 2500)));
    }];
  });

  /* 5 – eine zweite Armee, mehr Macht: der zweite Erfolg in Folge. Dann die Plünderung, und was aus kleinen Städten wird */
  const C5 = lfKopie(C3, X => X.armies.push({ id: 103, owner: 0, r: unten[0], c: unten[1], mp: MOVE_BASE })), [, kE] = lfKampf(C5);
  const C6 = lfKopie(C5, X => { X.players[0].power++; }), [C7, kF] = lfKampf(C6);
  const beide = [lfOrt(...vorn), lfOrt(...unten)], n = kE.von.length;
  schritt(4, T('Eine zweite Armee verdoppelt deinen Angriff: %s × %s = %s.', n, LF_MACHT[0], kE.a), [wertA[0], werteOben], (grund, e) => {
    lfKarte(grund, ohneMarke(C5), { ohne: [103] });
    const feld = lfKampffeld(e, C5, kE), m = marke(e), w = lfWerte(e, sx, C5), [ende, b] = lfZug(e, ich, [[4, 0], [4, 1], unten], 250, 480);
    const flug = beide.map((o, i) => lfFlug(e, LF_MACHT[0], ich.color, o, wertA, ende + 400 + 650 * i, ende + 950 + 650 * i));
    const [an1, an2] = [ende + 950, ende + 1600];
    m(mx, my);
    return [ende + 2350, t => {
      b(t); feld(lfTeil(t, ende, ende + 250)); flug.forEach(f => f(t));
      w.a(t < an2 ? LF_MACHT[0] : kE.a, lfStoss(t < an2 ? lfTeil(t, an1, an1 + 250) : lfTeil(t, an2, an2 + 250)), lfTeil(t, an1 - 50, an1 + 50));
      w.d(kE.d, 1, lfTeil(t, ende, ende + 250)); w.z(kE.sieg ? '>' : '≤', lfHops(lfTeil(t, an2 + 300, an2 + 650)));
    }];
  });
  schritt(4, T('Mehr Macht zählt für jede Armee: %s × %s = %s.', n, C6.players[0].power, kF.a), [wertA[0], werteOben], (grund, e) => {
    lfKarte(grund, ohneMarke(C6));
    lfKampffeld(e, C6, kF); marke(e)(mx, my);
    const w = lfWerte(e, sx, C6), flug = beide.map(o => lfFlug(e, '+1', ich.color, o, wertA, 700, 1300));
    w.d(kF.d); w.z(kF.sieg ? '>' : '≤');
    return [1700, t => { flug.forEach(f => f(t)); w.a(t < 1300 ? kE.a : kF.a, lfStoss(lfTeil(t, 1300, 1600))); }];
  });
  // die Stadt gehört schon dir, ist aber noch nicht geplündert
  const vorPluenderung = lfKopie(C7, X => { X.cities[0].pop = C6.cities[0].pop; });
  schritt(4, T('Dein Zug endet: der zweite erfolgreiche Angriff in Folge. Die Stadt gehört dir!'), [sx, werteOben], (grund, e) => {
    lfKarte(grund, ohneMarke(C6));
    // Erst das Bild danach, unsichtbar; mit dem zweiten Erfolg blendet es über
    const danach = lfKarte(e, vorPluenderung), feld = lfKampffeld(e, C6, kF), w = lfWerte(e, sx, C6), m = marke(e), welle = lfRing(e, ich.color);
    const t0 = 400, ab = t0 + LF_TIPP + 100, knopf = lfZugende(e, t0);
    w.a(kF.a); w.d(kF.d);
    return [ab + 1300, t => {
      const u = lfTeil(t, ab + 500, ab + 800);
      knopf(t); w.z(kF.sieg ? '>' : '≤', lfStoss(lfTeil(t, ab, ab + 300), 0.36));
      m(mx, my, 1, 1 - u); lfDeckkraft(danach, u);
      welle(sx, sy, lfTeil(t, ab + 500, ab + 1100), 0.7, 1.8);
      feld(1 - lfTeil(t, ab + 900, ab + 1200));
    }];
  });
  const verlust = C6.cities[0].pop - C7.cities[0].pop;
  schritt(4, T('Sie wird geplündert und verliert dabei %s Bevölkerung.', verlust), lfUeber(stadt, 20), (grund, e) => {
    lfKarte(grund, vorPluenderung);
    const s = lfScheibe(e, ich, C7.cities[0], [sx, sy]), minus = lfDing(e, g => lfSchrift(g, '−' + verlust, 18, LF_ROT));
    return [1500, t => {
      s(t < 500 ? C6.cities[0].pop : C7.cities[0].pop, lfStoss(lfTeil(t, 500, 850), 0.29));
      lfSchwebt(minus, t, 500, sx + 27, sy, -13, true);
    }];
  });
  // dieselbe Stadt, so klein, dass davon nichts bleibt
  const D1 = lfKopie(C6, X => { X.cities[0].pop = verlust; }), [D2, kG] = lfKampf(D1);
  schritt(4, T('Eine Stadt mit höchstens %s Bevölkerung wird dabei zerstört.', verlust), [sx, werteOben], (grund, e) => {
    lfKarte(grund, D2);
    // die Stadt darüber, bis sie fällt: so verschwindet mit ihr auch ihr Gebiet
    const davor = lfKarte(e, ohneMarke(D1)), feld = lfKampffeld(e, D1, kG), m = marke(e), w = lfWerte(e, sx, D1);
    const staub = [-1, 0, 1].map(i => lfDing(e, g => g.appendChild(svgEl('circle', { r: 9, fill: '#a4977c', cx: i * 13, cy: Math.abs(i) * 5 }))));
    const minus = lfDing(e, g => lfSchrift(g, '−' + verlust, 18, LF_ROT));
    w.a(kG.a); w.d(kG.d); w.z(kG.sieg ? '>' : '≤');
    return [1900, t => {
      const k = lfTeil(t, 700, 1000), r = lfTeil(t, 650, 1500);
      lfDeckkraft(davor, 1 - k); m(mx, my, 1, 1 - k); feld(1 - lfTeil(t, 1200, 1500));
      lfSchwebt(minus, t, 400, sx + 27, sy, -13);
      staub.forEach((d, i) => d(sx, sy - 10 * r - 4 * (i % 2), 0.4 + 1.1 * r, r > 0 ? 0.75 * (1 - r) : 0));
    }];
  });
  schritt(4, T('Eroberst du die gegnerische Hauptstadt, gewinnst du. Sie verteidigt doppelt.'), lfUeber(haupt, 32), (grund, e) => {
    lfKarte(grund, C7);
    const gold = lfGold(e, haupt, true), welle = lfRing(e, '#b8860b');
    return [1200, t => { gold(lfTeil(t, 200, 450)); welle(...lfOrt(...haupt), lfTeil(t, 200, 900), 0.8, 1.7); }];
  });
  return F;
}
