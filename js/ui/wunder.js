// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* js/ui/wunder.js – Wie ein Weltwunder entsteht (v126, Anweisung des Autors: „each wonder (upon being built) briefly
   appears as being constructed (in the city), then it fades out. Each animation specific to the wonder"). Hier stehen nur
   die Zeichnungen und ihr Baukasten; wann und wo sie auf der Karte erscheinen, sagt js/ui/bewegung.js (bwWunder).

   Jedes Wunder ist eine Funktion in WUNDER_BAU. Sie bekommt den Baukasten und legt die Teile hin, jedes mit seiner Zeit:
   0 bis 1 ist der Bau, bis 1,4 steht es und zeigt, was nur dieses Wunder kann, bis 1,63 verblasst es (BW_WUNDER). Maße wie die
   Karte (Feldhalbmesser 30), y = 0 ist der Boden, nach oben negativ; Platz ist von −40 bis 40 und von −68 bis 9.

   Zwei Lagen: unter jedem Teil liegt es noch einmal als heller Saum, so steht das Wunder auf jedem Gelände, wie Armeen und
   Stadtnamen. Was ganz im Innern liegt (`innen`), braucht keinen. Teil der Oberfläche; alle Skripte teilen einen globalen
   Gültigkeitsbereich, die Reihenfolge steht in index.html (die einzige Liste). */
const WUNDER_BAU = {};
const WU_TINTE = '#3b3226', WU_SAUM = '#f7f1e0';
const WU = {
  stein: '#e3d3a8', steinDunkel: '#c2aa78', fels: '#a99c82', felsDunkel: '#877a62', marmor: '#fbf8f0', marmorDunkel: '#d8d0c0',
  sand: '#ecd79c', sandDunkel: '#cbad68', holz: '#a87846', holzDunkel: '#6b4827', gras: '#9db56c', laub: '#6c8f45', laubDunkel: '#4c6e33',
  wasser: '#86b1c4', gischt: '#d5e8ec', gold: '#e6b83c', goldDunkel: '#b4851c', ziegel: '#b5523a', ziegelDunkel: '#8a3826',
  schiefer: '#66737f', dunkel: '#4a4038', glutDunkel: '#d9572a', bronze: '#c98d48', bronzeDunkel: '#97622c',
};

/* ------------------------------------------------------------------ Baukasten */
const wuUm = (x, y, sx, sy = sx) => `translate(${x},${y}) scale(${Math.max(0.001, sx).toFixed(3)},${Math.max(0.001, sy).toFixed(3)}) translate(${-x},${-y})`;
// fällt immer schneller und federt beim Aufsetzen einmal nach
const wuSetzt = k => k < 0.72 ? Math.pow(k / 0.72, 2) : 1 - 0.07 * Math.sin(Math.PI * (k - 0.72) / 0.28);
/* Wie ein Teil kommt: aus dem Fortschritt 0…1 seine Lage und wie deckend es ist */
const WU_ART = {
  faellt: (hoch = 14) => k => [`translate(0,${(-hoch * (1 - wuSetzt(k))).toFixed(2)})`, lfTeil(k, 0, 0.3)],
  schiebt: (dx, dy = 0) => k => { const u = 1 - lfSanft(k); return [`translate(${(dx * u).toFixed(2)},${(dy * u).toFixed(2)})`, lfTeil(k, 0, 0.3)]; },
  springt: (x, y) => k => [wuUm(x, y, lfHops(k)), lfTeil(k, 0.05, 0.12)],
  waechst: y => k => [wuUm(0, y, 1, lfSanft(k)), lfTeil(k, 0.1, 0.22)],
  dehnt: x => k => [wuUm(x, 0, lfSanft(k), 1), lfTeil(k, 0.12, 0.3)],
  kippt: (grad, x, y) => k => [`rotate(${(grad * (1 - wuSetzt(k))).toFixed(2)},${x},${y})`, lfTeil(k, 0, 0.12)],
  blendet: () => k => ['', k],
  geht: () => k => ['', 1 - k],
};
let wuNummer = 0;
function wuBaukasten(g) {
  const setzer = [], defs = g.appendChild(svgEl('defs'));
  const unten = g.appendChild(svgEl('g', { fill: WU_SAUM, stroke: WU_SAUM, 'stroke-width': 5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const oben = g.appendChild(svgEl('g', { stroke: WU_TINTE, 'stroke-width': 0.9, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  // sichtbar, halb oder gar nicht – ohne Bruchteile auch ohne eigene Lage fürs Übereinanderlegen
  const deckt = (el, k) => {
    el.setAttribute('display', k > 0.004 ? 'inline' : 'none');
    if (k < 1) el.setAttribute('opacity', k.toFixed(3)); else el.removeAttribute('opacity');
  };
  const stueck = (u, o) => {
    // `o.innen`: ohne Saum · `o.strich`: Linie in dieser Farbe statt der dunklen (null: keine) · `o.dick`: ihre Breite
    const dazu = (art, form, fuellung, a = {}) => {
      const el = svgEl(art, Object.assign({}, form, { fill: fuellung }));
      el.lagen = [el];                 // was sich später ändert, ändert sich in beiden Lagen (wuSetze)
      if (u && !a.innen) el.lagen.push(u.appendChild(svgEl(art, Object.assign({}, form, fuellung === 'none' ? { fill: 'none', 'stroke-width': (a.dick || 0.9) + 4 } : null))));
      if (a.strich !== undefined) el.setAttribute('stroke', a.strich || 'none');
      if (a.dick) el.setAttribute('stroke-width', a.dick);
      return o.appendChild(el);
    };
    const T = {
      u, o,
      form: (d, farbe, a) => dazu('path', { d }, farbe, a),
      kasten: (x, y, w, h, farbe, a) => dazu('rect', { x, y, width: w, height: h }, farbe, a),
      kreis: (cx, cy, r, farbe, a) => dazu('circle', { cx, cy, r }, farbe, a),
      oval: (cx, cy, rx, ry, farbe, a) => dazu('ellipse', { cx, cy, rx, ry }, farbe, a),
      linie: (d, farbe = WU_TINTE, dick = 0.8, a = {}) => dazu('path', { d }, 'none', Object.assign({ strich: farbe, dick, innen: true }, a)),
      /* Ein Teil, das von `von` bis `bis` kommt (WU_ART) – alles, was hineingelegt wird, mit ihm */
      teil(art, von, bis, ...werte) {
        const paar = [u && u.appendChild(svgEl('g')), o.appendChild(svgEl('g'))].filter(Boolean), wie = WU_ART[art](...werte);
        let alt = null;
        setzer.push(k => {
          const f = lfTeil(k, von, bis);
          if (f === alt) return;
          alt = f;
          const [lage, sicht] = wie(f);
          paar.forEach(el => { if (lage) el.setAttribute('transform', lage); deckt(el, art === 'geht' ? sicht : f > 0 ? sicht : 0); });
        });
        return stueck(u && paar[0], paar[paar.length - 1]);
      },
      /* Ein Teil, das von y0 nach y1 sichtbar wird: Stein auf Stein nach oben, oder von oben herab */
      huelle(von, bis, y0, y1) {
        const kasten = [2.5, 0].map((rand, i) => {
          if (i === 0 && !u) return null;
          const id = 'wu-' + ++wuNummer, clip = defs.appendChild(svgEl('clipPath', { id })), r = clip.appendChild(svgEl('rect', { x: -60, width: 120 }));
          const el = (i ? o : u).appendChild(svgEl('g', { 'clip-path': `url(#${id})` }));
          return { el, r, rand };
        });
        let alt = null;
        setzer.push(k => {
          const f = lfTeil(k, von, bis);
          if (f === alt) return;
          alt = f;
          const y = y0 + (y1 - y0) * f;
          kasten.filter(Boolean).forEach(({ el, r, rand }) => {
            const [a, b] = y1 < y0 ? [y - rand, y0 + 12] : [y0 - 12, y + rand];
            r.setAttribute('y', a.toFixed(2)); r.setAttribute('height', Math.max(0, b - a).toFixed(2));
            el.setAttribute('display', f > 0 ? 'inline' : 'none');
          });
        });
        return stueck(kasten[0] && kasten[0].el, kasten[1].el);
      },
      // Dasselbe ohne Saum: für alles, was über einem anderen Teil liegt
      innen: () => stueck(null, o),
    };
    return T;
  };
  const b = stueck(unten, oben);
  // mit jedem Bild: (Fortschritt, Zeit in Takten) – Wellen, Flammen, was fährt
  b.immer = fn => { setzer.push(fn); };
  // Staub, wo etwas Schweres aufsetzt
  b.staub = (x, y, wann, s = 1) => {
    const g2 = oben.appendChild(svgEl('g', { stroke: 'none', fill: '#cdbf9e' }));
    const wolken = [-1, -0.45, 0.45, 1].map(v => [v, g2.appendChild(svgEl('circle', {}))]);
    setzer.push(k => {
      const f = lfTeil(k, wann, wann + 0.16);
      g2.setAttribute('display', f > 0 && f < 1 ? 'inline' : 'none');
      if (f <= 0 || f >= 1) return;
      g2.setAttribute('opacity', (0.85 * (1 - f)).toFixed(2));
      wolken.forEach(([v, c]) => { c.setAttribute('cx', (x + v * s * (4 + 7 * f)).toFixed(1)); c.setAttribute('cy', (y - s * (1 + 2.5 * f * (1.3 - Math.abs(v)))).toFixed(1)); c.setAttribute('r', (s * (1.2 + 1.8 * f)).toFixed(1)); });
    });
  };
  // ein Funkeln: vierzackiger Stern, der kurz aufgeht
  b.funkelt = (x, y, wann, s = 1, dauer = 0.22) => {
    const el = oben.appendChild(svgEl('path', { d: 'M0,-7Q.9,-.9 7,0Q.9,.9 0,7Q-.9,.9 -7,0Q-.9,-.9 0,-7Z', fill: '#fffdf3', stroke: WU.goldDunkel, 'stroke-width': 0.6 }));
    setzer.push(k => {
      const f = lfTeil(k, wann, wann + dauer), r = Math.sin(Math.PI * f) * s;
      el.setAttribute('display', r > 0.02 ? 'inline' : 'none');
      el.setAttribute('transform', `translate(${x},${y}) rotate(${(50 * f).toFixed(1)}) scale(${Math.max(0.01, r).toFixed(3)})`);
    });
  };
  // eine Flamme, die ab `wann` brennt und flackert
  b.flamme = (x, y, wann, s = 1) => {
    const f = b.teil('springt', wann, wann + 0.12, x, y), aussen = f.o.appendChild(svgEl('g'));
    const saum = f.u.appendChild(svgEl('path', { d: 'M0,1C-4.6,-1 -4.4,-5.5 0,-12C4.4,-5.5 4.6,-1 0,1Z' }));
    aussen.appendChild(svgEl('path', { d: 'M0,1C-4.6,-1 -4.4,-5.5 0,-12C4.4,-5.5 4.6,-1 0,1Z', fill: WU.glutDunkel, 'stroke-width': 0.6 }));
    aussen.appendChild(svgEl('path', { d: 'M0,.4C-2.4,-.8 -2.2,-3.6 0,-7.4C2.2,-3.6 2.4,-.8 0,.4Z', fill: '#ffd968', stroke: 'none' }));
    setzer.push((k, z) => {
      const a = `translate(${x},${y}) skewX(${(7 * Math.sin(z * 17)).toFixed(1)}) scale(${(s * (1 + 0.08 * Math.sin(z * 29))).toFixed(3)},${(s * (1 + 0.14 * Math.sin(z * 23 + 1))).toFixed(3)})`;
      aussen.setAttribute('transform', a); saum.setAttribute('transform', a);
    });
  };
  // Wellen: kurze helle Bögen, die hin und her ziehen
  b.wellen = (liste, farbe = WU.gischt) => liste.forEach(([x, y, w], i) => {
    const el = oben.appendChild(svgEl('path', { d: `M${x - w},${y}q${w / 2},${-w / 3} ${w},0t${w},0`, fill: 'none', stroke: farbe, 'stroke-width': 1.1 }));
    setzer.push((k, z) => el.setAttribute('transform', `translate(${(2.2 * Math.sin(z * 5 + i * 1.7)).toFixed(2)},0)`));
  });
  b.setze = (k, z) => setzer.forEach(f => f(k, z));
  return b;
}
// Eigenschaften eines Stücks in beiden Lagen setzen
const wuSetze = (el, a) => el.lagen.forEach(x => { for (const k in a) x.setAttribute(k, a[k]); });
const wuReihe = (n, f) => Array.from({ length: n }, (_, i) => f(i, n > 1 ? i / (n - 1) : 0));
const wuEcken = punkte => 'M' + punkte.map(p => p.map(v => +v.toFixed(2)).join(',')).join('L') + 'Z';
// Zinnen auf der Oberkante von x0 bis x1: abwechselnd h hoch und nichts
function wuZinnen(x0, x1, y, h, n) {
  const s = (x1 - x0) / (2 * n - 1);
  return wuReihe(n, i => `M${(x0 + 2 * i * s).toFixed(2)},${y}v${-h}h${s.toFixed(2)}v${h}Z`).join('');
}
// Säule auf (x, y): Fuß, Schaft mit Schattenseite, Kapitell
function wuSaeule(T, x, y, h, w = 3, hell = WU.marmor, dunkel = WU.marmorDunkel) {
  T.kasten(x - w / 2, y - h, w, h, hell);
  T.kasten(x + w * 0.1, y - h, w * 0.4, h, dunkel, { innen: true, strich: null });
  T.kasten(x - w * 0.8, y - h - 1.2, w * 1.6, 1.8, hell);
  T.kasten(x - w * 0.8, y - 1.4, w * 1.6, 1.8, hell);
}

/* ------------------------------------------------------------------ Stufe 1 */
/* Die Große Mauer wächst Stück um Stück über die Hügel, wo sie hinkommt, stehen Wachtürme; dann läuft das Signalfeuer von
   Turm zu Turm. */
WUNDER_BAU.mauer = b => {
  const land = b.teil('blendet', 0, 0.06);
  land.form('M-8,7C2,-20 12,-39 25,-38C34,-37 38,-30 41,-23V3Q41,7 37,7Z', '#86a05a');
  land.form('M-37,7Q-41,7 -41,3V-6C-34,-14 -26,-15 -18,-11C-10,-7 -5,-12 2,-19C9,-27 17,-31 25,-27C32,-24 37,-18 41,-12V3Q41,7 37,7Z', WU.gras);
  const weg = [[-39, -8], [-33, -11.6], [-26, -13.4], [-20, -12], [-14, -9.6], [-8, -10], [-2, -14.6], [4, -21], [10, -26], [16, -28.6], [22, -28.4], [28, -26], [34, -21.5], [39.5, -15]];
  const hoch = i => 11 - i * 0.4, wann = i => 0.05 + i * 0.06;
  weg.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = weg[i], s = b.teil('waechst', wann(i), wann(i) + 0.1, Math.max(y0, y1) + 3);
    const kante = u => [x0 + (x1 - x0) * u, y0 - hoch(i) + (y1 - hoch(i + 1) - y0 + hoch(i)) * u], auf = (u, d) => [kante(u)[0], kante(u)[1] + d];
    s.form(wuEcken([[x0, y0 + 3], [x1, y1 + 3], kante(1), kante(0)]), i % 2 ? WU.stein : '#d9c896');
    s.linie(`M${auf(0, 3.6)}L${auf(1, 3.6)}M${auf(0.5, 3.6)}L${auf(0.5, 7)}`, WU.steinDunkel, 0.7);
    [0.08, 0.58].forEach(u => s.form(wuEcken([auf(u, 0.4), auf(u + 0.3, 0.4), auf(u + 0.3, -2.2), auf(u, -2.2)]), WU.stein));
  });
  [2, 7, 10].forEach((i, n) => {
    const [x, y] = weg[i], w = 11 - n * 1.3, h = hoch(i) + 9 - n, t = b.teil('faellt', wann(i) - 0.02, wann(i) + 0.12, 13), y0 = y + 3 - h;
    t.kasten(x - w / 2, y0, w, h, WU.stein);
    t.kasten(x + w * 0.14, y0, w * 0.36, h, WU.steinDunkel, { innen: true, strich: null });
    t.form(wuZinnen(x - w / 2 - 1.2, x + w / 2 + 1.2, y0 + 0.4, 2.8, 4), WU.stein);
    t.kasten(x - w / 2 - 1.2, y0, w + 2.4, 2.2, '#efe3c4');
    t.form(`M${x - 1.3},${y0 + 8}v-2.6a1.3,1.3 0 0 1 2.6,0v2.6Z`, WU.dunkel, { innen: true });
    b.staub(x, y + 3, wann(i) + 0.08, 0.9);
    b.flamme(x, y0 - 0.5, 0.94 + n * 0.09, 0.62);
  });
};
/* Der Große Leuchtturm: drei Geschosse, Stein auf Stein aus dem Meer – unten vierkantig, oben rund. Dann brennt das Feuer,
   und sein Licht kreist über dem Wasser. */
WUNDER_BAU.leuchtturm = b => {
  const licht = b.o.appendChild(svgEl('g', { stroke: 'none', fill: '#ffe48c' }));
  licht.appendChild(svgEl('path', { d: 'M0,0L46,-10L46,10ZM0,0L-46,-10L-46,10Z' }));
  const meer = b.teil('blendet', 0, 0.06);
  meer.oval(0, 3, 37, 6.5, WU.wasser);
  const insel = b.teil('waechst', 0.02, 0.1, 4);
  insel.form('M-25,4C-24,-4 -17,-6 -10,-6L11,-6.5C19,-6 24,-3 26,4Z', WU.fels);
  insel.form('M8,4C12,-1 9,-4 11,-6.5C19,-6 24,-3 26,4Z', WU.felsDunkel, { innen: true, strich: null });
  let wann = 0.1;
  for (const [y, unten, oben, h, n] of [[-6, 11, 8.6, 26, 6], [-34, 6.4, 5.5, 13.5, 4], [-49.5, 3.8, 3.4, 7, 2]]) {
    wuReihe(n, i => {
      const halb = u => unten + (oben - unten) * u, [u0, u1] = [i / n, (i + 1) / n], [y0, y1] = [y - h * u0, y - h * u1], s = b.teil('faellt', wann, wann + 0.1, 11);
      s.form(wuEcken([[-halb(u0), y0], [halb(u0), y0], [halb(u1), y1], [-halb(u1), y1]]), i % 2 ? '#efe3c4' : WU.stein);
      s.form(wuEcken([[halb(u0) * 0.35, y0], [halb(u0), y0], [halb(u1), y1], [halb(u1) * 0.35, y1]]), WU.steinDunkel, { innen: true, strich: null });
      if (unten > 9 && i > 0) s.linie(`M${i % 2 ? -4 : -1.5},${y0}V${y1}`, WU.steinDunkel, 0.7);
      if (unten > 9 && (i === 3 || i === 1)) s.kasten(-5.6, y0 - 3.4, 1.8, 2.6, WU.dunkel, { innen: true, strich: null });
      if (unten < 9 && i === 1) s.form(`M-1.2,${y0}v-2a1.2,1.2 0 0 1 2.4,0v2Z`, WU.dunkel, { innen: true, strich: null });
      wann += 0.058;
    });
    const sims = b.teil('faellt', wann, wann + 0.09, 9);
    sims.kasten(-oben - 1.8, y - h - 2, 2 * oben + 3.6, 2.4, '#f4ead0');
    wann += 0.035;
  }
  b.flamme(0, -59, 0.93, 0.72);
  b.immer((k, z) => {
    const an = lfTeil(k, 0.96, 1.06);
    licht.setAttribute('display', an > 0 ? 'inline' : 'none');
    licht.setAttribute('opacity', (0.8 * an).toFixed(2));
    licht.setAttribute('transform', `translate(0,-62) scale(${Math.cos((k - 0.96) * 9).toFixed(3)},1)`);
  });
  b.wellen([[-27, 4, 5], [-12, 6.8, 6], [13, 6.2, 6], [29, 3.4, 4]]);
};
/* Die Pyramiden: Über eine Rampe aus Sand kommen die Blöcke, Lage auf Lage; zuletzt sinkt die goldene Spitze herab, und die
   Rampe verschwindet. */
WUNDER_BAU.pyramiden = b => {
  const boden = b.teil('blendet', 0, 0.05);
  boden.oval(0, 3, 40, 6.5, '#e6cf96');
  const D = 3, lage = ([ax, ay, , , , y], u, x) => x + (ax - x) * u, hoehe = ([, ay, , , , y], u) => y + (ay - y) * u;
  const baue = (P, n, von, bis) => wuReihe(n, i => {
    const [u0, u1] = [i / n, (i + 1) / n], [, , links, rechts, vorn] = P, t0 = von + (bis - von) * i / n, s = b.teil('faellt', t0, t0 + Math.min(0.12, 1.6 * (bis - von) / n), 7);
    const ecke = (x, u, d = 0) => [lage(P, u, x), hoehe(P, u) + d * (1 - u)];
    s.form(wuEcken([ecke(links, u0), ecke(vorn, u0, D), ecke(vorn, u1, D), ecke(links, u1)]), i % 2 ? WU.sand : '#f3e2ae');
    s.form(wuEcken([ecke(rechts, u0), ecke(vorn, u0, D), ecke(vorn, u1, D), ecke(rechts, u1)]), i % 2 ? WU.sandDunkel : '#c2a35c');
    const fugen = wuReihe(n > 4 ? 4 : 1, j => { const q = (j + (i % 2 ? 0.35 : 0.8)) / 4.6, a = ecke(links + (vorn - links) * q, u0, D * q), c = ecke(links + (vorn - links) * q, u1, D * q); return u1 > 0.75 && j % 2 ? '' : `M${a.map(v => v.toFixed(1))}L${c.map(v => v.toFixed(1))}`; }).join('');
    s.linie(fugen, WU.sandDunkel, 0.6);
  });
  const gross = [-5, -48, -37, 26, 4, 1];
  baue([26, -27, 9, 41, 30, 0], 5, 0.3, 0.78);
  baue(gross, 9, 0.05, 0.84);
  const rampe = [b.u, b.o].map(o => o.appendChild(svgEl('path', o === b.o ? { fill: '#dcc081' } : {})));
  const block = wuReihe(3, () => b.o.appendChild(svgEl('rect', { fill: '#fff0c4' })));
  baue([-29, -11, -39, -18, -26, 5], 3, 0.62, 0.86);
  const spitze = b.teil('faellt', 0.84, 1, 20);
  spitze.form(wuEcken([[-5, -50], [-9.2, -41.5], [-4.2, -40.6], [-0.9, -41.7]]), WU.gold);
  spitze.form(wuEcken([[-5, -50], [-4.2, -40.6], [-0.9, -41.7]]), WU.goldDunkel, { innen: true, strich: null });
  b.immer((k, z) => {
    // die Rampe reicht bis zur Lage, an der gebaut wird, und sinkt am Ende zusammen
    const u = Math.min(0.86, 0.04 + lfTeil(k, 0.05, 0.84)) * (1 - lfSanft(lfTeil(k, 0.88, 1))), [mx, my] = [lage(gross, u, 4), hoehe(gross, u) + D * (1 - u)];
    rampe.forEach(el => { el.setAttribute('display', k > 0.02 && u > 0.01 ? 'inline' : 'none'); el.setAttribute('d', wuEcken([[-7, 9], [17, 9], [mx + 2.6, my], [mx - 2.6, my]])); });
    block.forEach((el, j) => {
      const f = (z * 1.5 + j / 3) % 1, s = 5.2 - 2.4 * f;
      el.setAttribute('display', k > 0.06 && k < 0.84 ? 'inline' : 'none');
      el.setAttribute('x', (5 + (mx - 5) * f - s / 2).toFixed(2)); el.setAttribute('y', (8 + (my - 8) * f - s * 0.8).toFixed(2));
      el.setAttribute('width', s.toFixed(2)); el.setAttribute('height', (s * 0.75).toFixed(2));
    });
  });
  b.funkelt(-5, -49, 1, 1.2, 0.26);
};
/* Das Orakel von Delphi: der Rundtempel vor den Felsen – Stufen, Säulen, Dach. Dann steigt aus seinem Innern der Dampf, und
   darin öffnet sich das Auge, das das Kommende sieht. */
WUNDER_BAU.orakel = b => {
  const trommel = (T, y, h, rx, ry, farbe, deckel) => { T.form(`M${-rx},${y - h}V${y}A${rx},${ry} 0 0 0 ${rx},${y}V${y - h}Z`, farbe); T.oval(0, y - h, rx, ry, deckel); };
  const fels = b.teil('waechst', 0, 0.1, 4);
  fels.form('M-39,4L-35,-17L-28,-13L-20,-30L-11,-21L-6,-25L8,-25L14,-34L23,-20L30,-24L39,4Z', WU.fels);
  fels.form('M-20,-30L-11,-21L-13,4L-24,4ZM14,-34L23,-20L20,4L10,4ZM30,-24L39,4L31,4Z', WU.felsDunkel, { innen: true, strich: null });
  [[4, 27.5, 6], [1.2, 24.8, 5.4], [-1.6, 22, 4.8]].forEach(([y, rx, ry], i) => trommel(b.teil('faellt', 0.08 + i * 0.05, 0.18 + i * 0.05, 9), y, 3, rx, ry, WU.marmorDunkel, WU.marmor));
  b.teil('blendet', 0.68, 0.78).innen().kasten(-16, -26, 32, 21, '#54455f', { strich: null });
  b.teil('springt', 0.22, 0.32, 0, -4).linie('M-3.6,-4.5L-1,-11M3.6,-4.5L1,-11M0,-3.6V-11M-3.4,-11.6H3.4', WU.goldDunkel, 1.5);
  [-70, 70, -43, 43, -17, 17].forEach((w, i) => {
    const a = w * Math.PI / 180, von = 0.26 + i * 0.055;
    wuSaeule(b.teil('waechst', von, von + 0.13, -4 + 3.6 * Math.cos(a)), 18.6 * Math.sin(a), -4.6 + 3.6 * Math.cos(a), 20.5, 3.1);
  });
  trommel(b.teil('faellt', 0.66, 0.78, 14), -22, 4.4, 21, 4.4, WU.marmorDunkel, WU.marmor);
  const dach = b.teil('faellt', 0.76, 0.9, 16);
  dach.form('M-22.6,-27L0,-41L22.6,-27A22.6,4.8 0 0 1 -22.6,-27Z', '#c8744c');
  dach.form('M0,-41L22.6,-27A22.6,4.8 0 0 1 7,-22.5Z', '#a85a38', { innen: true, strich: null });
  dach.linie('M0,-41L-13,-23.4M0,-41L-4,-22.4M0,-41L7,-22.5M0,-41L16,-24', '#8f4a2d', 0.7);
  dach.kreis(0, -42, 1.9, WU.gold);
  const dampf = wuReihe(9, i => [b.u, b.o].map(o => o.appendChild(svgEl('circle', o === b.o ? { stroke: 'none', fill: i % 2 ? '#d9cbe8' : '#c3aedb' } : { 'stroke-width': 2 }))));
  b.immer((k, z) => dampf.forEach((paar, i) => {
    const f = (z * 0.75 + i / 9) % 1, an = lfTeil(k, 0.8 + 0.16 * f, 0.92 + 0.16 * f), s = lfTeil(f, 0, 0.12) * (1 - lfTeil(f, 0.75, 1));
    paar.forEach(el => {
      el.setAttribute('display', an * s > 0.02 ? 'inline' : 'none');
      el.setAttribute('cx', (3.6 * Math.sin(f * 9 + i) * (0.4 + f)).toFixed(2)); el.setAttribute('cy', (-9 - 47 * f).toFixed(2));
      el.setAttribute('r', ((2.2 + 6.5 * f) * an).toFixed(2)); el.setAttribute('opacity', (0.92 * s).toFixed(2));
    });
  }));
  const auge = b.teil('blendet', 0.98, 1.02);
  const teile = [auge.form('', WU.marmor, { dick: 1.2 }), auge.kreis(0, -56, 4.2, '#6d4b91', { innen: true }), auge.kreis(0, -56, 1.9, WU_TINTE, { innen: true, strich: null }), auge.kreis(-1.4, -57.4, 1, '#fff', { innen: true, strich: null })];
  b.immer(k => {
    const auf = lfHops(lfTeil(k, 0.98, 1.12)) * (1 - 0.92 * Math.sin(Math.PI * lfTeil(k, 1.24, 1.32))), h = 8.4 * auf, d = `M-12.5,-56Q0,${-56 - 2 * h} 12.5,-56Q0,${-56 + 2 * h} -12.5,-56Z`;
    wuSetze(teile[0], { d });
    teile.slice(1).forEach(el => el.setAttribute('transform', `translate(0,-56) scale(1,${Math.max(0.02, Math.min(1, auf)).toFixed(3)}) translate(0,56)`));
  });
};
/* Stonehenge: Die Steine liegen und richten sich auf, einer nach dem anderen; dann kommen die Decksteine, und in der Mitte geht
   die Sonne auf wie zur Sonnenwende. */
WUNDER_BAU.stonehenge = b => {
  const sonne = b.huelle(0, 0.001, -12, -70).teil('schiebt', 0.84, 1.12, 0, 36), strahlen = sonne.o.appendChild(svgEl('path', { d: wuReihe(12, i => { const w = i * Math.PI / 6; return `M${(17 * Math.cos(w)).toFixed(1)},${(17 * Math.sin(w)).toFixed(1)}L${(23 * Math.cos(w)).toFixed(1)},${(23 * Math.sin(w)).toFixed(1)}`; }).join(''), stroke: WU.gold, 'stroke-width': 2.4, fill: 'none' }));
  sonne.kreis(0, -24, 14, '#f6cf57', { strich: WU.goldDunkel });
  b.immer((k, z) => strahlen.setAttribute('transform', `translate(0,-24) rotate(${(z * 14).toFixed(1)})`));
  const wiese = b.teil('blendet', 0, 0.05);
  wiese.oval(0, 3, 40, 8.5, WU.gras);
  const steht = (x, y, w, h, von, s, dauer = 0.15) => {
    const T = b.teil('kippt', von, von + dauer, s * 86, x + s * w / 2, y);
    T.form(wuEcken([[x - w / 2, y], [x - w / 2 + 0.7, y - h * 0.55], [x - w / 2 + 0.2, y - h], [x + w / 2 - 0.8, y - h - 0.7], [x + w / 2 + 0.3, y - h * 0.4], [x + w / 2 - 0.2, y]]), '#bdb5a2');
    T.form(wuEcken([[x + w * 0.12, y], [x + w * 0.2, y - h * 0.6], [x + w * 0.1, y - h - 0.3], [x + w / 2 - 0.8, y - h - 0.7], [x + w / 2 + 0.3, y - h * 0.4], [x + w / 2 - 0.2, y]]), '#968d7a', { innen: true, strich: null });
    b.staub(x, y, von + dauer * 0.7, w / 6);
  };
  const liegt = (x0, x1, y, h, von) => {
    const T = b.teil('faellt', von, von + 0.13, 17);
    T.form(wuEcken([[x0, y - 0.4], [x0 + 0.8, y - h], [x1 - 1.2, y - h - 0.8], [x1, y], [(x0 + x1) / 2, y + 0.3]]), '#cbc3b0');
    T.form(wuEcken([[x0, y - 0.4], [x0 + 0.3, y - h * 0.42], [x1 - 0.4, y - h * 0.36], [x1, y], [(x0 + x1) / 2, y + 0.3]]), '#9c937f', { innen: true, strich: null });
  };
  [[-21.5, 14], [-12, 12], [13, 12.5], [22.5, 14.5]].forEach(([x, h], i) => steht(x, -1.5, 5, h, 0.05 + i * 0.05, i < 2 ? -1 : 1, 0.13));
  steht(-33, 4, 6.6, 20, 0.24, -1); steht(-20, 4.6, 6.4, 20, 0.3, 1);
  steht(33, 4, 6.6, 20, 0.35, 1); steht(20, 4.6, 6.4, 20, 0.41, -1);
  steht(-8, 6.5, 7.6, 31, 0.47, -1); steht(8, 6.5, 7.6, 31, 0.54, 1);
  liegt(-37.5, -15.8, -16, 5.4, 0.6); liegt(15.8, 37.5, -16, 5.4, 0.68); liegt(-14, 14, -24.8, 6.4, 0.78);
};
/* Die große Bibliothek: Säulen, Gebälk, Giebel, dazwischen die Fächer; sie füllen sich Rolle um Rolle, bis sich davor ein
   Papyrus aufrollt. */
WUNDER_BAU.bibliothek = b => {
  [[-38, 3, 76, 4], [-35.5, -0.6, 71, 3.8]].forEach(([x, y, w, h], i) => b.teil('dehnt', 0.02 + i * 0.05, 0.12 + i * 0.05, 0).kasten(x, y, w, h, i ? WU.marmor : WU.marmorDunkel));
  const wand = b.teil('waechst', 0.1, 0.24, 0);
  wand.kasten(-29, -36, 58, 36, WU.holz);
  const faecher = wand.innen();
  wuReihe(4, i => faecher.kasten(-23.4, -34 + i * 8.7, 46.8, 7.4, WU.holzDunkel, { strich: null }));
  faecher.linie(wuReihe(5, i => `M${-14 + i * 7},-34.6V0`).join(''), WU.holz, 1.3);
  [-29, 29].forEach((x, i) => wuSaeule(b.teil('waechst', 0.18 + i * 0.05, 0.36 + i * 0.05, 0), x, -0.6, 34, 6));
  const balken = b.teil('faellt', 0.38, 0.5, 13);
  balken.kasten(-36, -41, 72, 5, WU.marmor);
  balken.linie('M-36,-38.6H36', WU.marmorDunkel, 1);
  const giebel = b.teil('faellt', 0.48, 0.6, 14);
  giebel.form('M-38,-41L0,-56L38,-41Z', WU.marmor);
  giebel.form('M-29,-42.6L0,-53.2L29,-42.6Z', '#e4b98a', { innen: true, dick: 0.6 });
  // im Giebel eine Eule
  giebel.form('M-3.6,-43C-4.6,-47.5 -4,-50.4 -3.2,-51.4L-1.4,-50.2H1.4L3.2,-51.4C4,-50.4 4.6,-47.5 3.6,-43Z', WU.holzDunkel, { innen: true, strich: null });
  [-1.6, 1.6].forEach(x => { giebel.kreis(x, -47.9, 1.5, WU.marmor, { innen: true, strich: null }); giebel.kreis(x, -47.9, 0.7, WU_TINTE, { innen: true, strich: null }); });
  wuReihe(4, r => wuReihe(6, s => {
    const x = -17.5 + s * 7, y = -26.9 + (3 - r) * 8.7, n = r * 6 + (r % 2 ? 5 - s : s), von = 0.56 + n * 0.0165, T = b.innen().teil('springt', von, von + 0.07, x, y);
    [[-1.6, -1.7], [1.6, -1.7], [0, -4.5]].forEach(([dx, dy], j) => { T.kreis(x + dx, y + dy, 1.6, j === s % 3 ? '#e9cf9a' : '#f6e8c6', { dick: 0.5 }); T.kreis(x + dx, y + dy, 0.5, WU.holz, { strich: null }); });
  }));
  // der Papyrus: zwei Stäbe laufen auseinander, dazwischen erscheinen die Zeilen
  const rolle = b.teil('blendet', 0.98, 1.02), blatt = rolle.kasten(0, -20, 1, 19, '#f3dfae');
  const zeilen = rolle.linie('M-13,-16h9m3,0h13M-13,-12.6h15m3,0h7M-13,-9.2h6m3,0h16M-13,-5.8h12m3,0h9', '#7a5a36', 1.3);
  zeilen.setAttribute('stroke-dasharray', '2.2 1.1');
  const staebe = [-1, 1].map(s => [s, rolle.kasten(0, -22, 4, 23, '#d9b777')]);
  b.immer(k => {
    const w = 17 * lfSanft(lfTeil(k, 1, 1.16));
    wuSetze(blatt, { x: (-w).toFixed(2), width: Math.max(0.1, 2 * w).toFixed(2) });
    zeilen.setAttribute('transform', `scale(${Math.max(0.01, w / 17).toFixed(3)},1)`);
    staebe.forEach(([s, el]) => wuSetze(el, { x: (s * w - 2).toFixed(2) }));
  });
};
/* Die hängenden Gärten: Terrasse auf Terrasse; dann läuft das Wasser hinab, und wo es hinkommt, sprießt es, bis die Ranken
   über die Mauern hängen. */
WUNDER_BAU.gaerten = b => {
  const stufen = [[37, 0, 13], [28, -13, 12], [19.5, -25, 11], [11, -36, 10]];
  const becken = b.teil('blendet', 0, 0.06);
  becken.oval(0, 4, 40, 5.5, '#c9b07c');
  stufen.forEach(([w, y, h], i) => {
    const T = b.teil('waechst', 0.04 + i * 0.12, 0.18 + i * 0.12, y + 2);
    T.kasten(-w, y - h + 2, 2 * w, h, '#d3a468');
    T.kasten(w * 0.55, y - h + 2, w * 0.45, h, '#b98a50', { innen: true, strich: null });
    const n = [7, 5, 4, 2][i], s = 2 * w / n;
    T.form(wuReihe(n, j => { const x = -w + s * (j + 0.5); return `M${(x - s * 0.27).toFixed(1)},${y + 2}v${-h * 0.36}a${(s * 0.27).toFixed(2)},${(s * 0.27).toFixed(2)} 0 0 1 ${(s * 0.54).toFixed(2)},0v${h * 0.36}Z`; }).join(''), '#7b5530', { innen: true, dick: 0.6 });
    T.kasten(-w - 1.4, y - h + 1, 2 * w + 2.8, 2.4, '#efd09a');
    b.staub(-w, y + 2, 0.15 + i * 0.12, 0.8); b.staub(w, y + 2, 0.15 + i * 0.12, 0.8);
  });
  // das Wasser: von oben herab, unten ins Becken
  const lauf = b.innen().huelle(0.54, 0.74, -46, 5);
  lauf.form('M-3,-45H3L3.6,4H-3.6Z', WU.wasser, { dick: 0.7 });
  const tropfen = lauf.linie('M-1.3,-44V4M1.4,-44V4', '#eaf5f7', 1.1);
  tropfen.setAttribute('stroke-dasharray', '3 4');
  b.immer((k, z) => tropfen.setAttribute('stroke-dashoffset', (-z * 26).toFixed(1)));
  const teich = b.innen().teil('springt', 0.7, 0.82, 0, 5);
  teich.oval(0, 5, 13, 2.8, WU.wasser);
  const busch = (T, x, y, s) => { T.kreis(x - 2.2 * s, y - 2.2 * s, 2.7 * s, WU.laub); T.kreis(x + 2.2 * s, y - 2.2 * s, 2.7 * s, WU.laub); T.kreis(x, y - 4 * s, 3.1 * s, '#7fa552'); };
  const zypresse = (T, x, y, s) => { T.linie(`M${x},${y}V${y - 3 * s}`, WU.holzDunkel, 1.4); T.oval(x, y - 7 * s, 2.3 * s, 5.4 * s, WU.laubDunkel); };
  const palme = (T, x, y, s) => {
    T.linie(`M${x},${y}Q${x + 1.4 * s},${y - 5 * s} ${x + 0.4 * s},${y - 10 * s}`, WU.holzDunkel, 1.7 * s, { innen: false });
    T.form([[-8.4, -7.4], [-7.4, -13], [8.8, -7.4], [8, -12.8], [-2.8, -17.4], [4.2, -17.2]].map(([dx, dy]) => `M${x + 0.4 * s},${y - 9.6 * s}Q${x + dx * s * 0.5},${y + (dy - 4.4) * s} ${x + dx * s},${y + dy * s}Q${x + dx * s * 0.5},${y + (dy + 2) * s} ${x + 0.4 * s},${y - 9.6 * s}Z`).join(''), '#7fa552', { dick: 0.55 });
  };
  [[palme, -4.5, -45, 0.8], [zypresse, 7, -45, 0.85], [busch, -15, -34.5, 0.85], [zypresse, 14.5, -34.5, 0.9], [palme, -24, -23.5, 0.85], [busch, 23.5, -23.5, 0.9], [zypresse, -32.5, -11.5, 0.95], [palme, 33, -11.5, 0.85]]
    .forEach(([art, x, y, s], i) => { const von = 0.62 + i * 0.045; art(b.teil('springt', von, von + 0.13, x, y), x, y, s); });
  // Ranken von jeder Kante
  stufen.forEach(([w, y, h], i) => [-1, 1].forEach(s => {
    const x0 = s * w * 0.42, x1 = s * (w + 0.6), oben = y - h + 1.6, T = b.innen().teil('waechst', 0.76 + i * 0.06, 0.96 + i * 0.06, oben), n = 4 - (i > 2 ? 1 : 0);
    T.form(`M${x0},${oben}` + wuReihe(n, j => { const a = x0 + (x1 - x0) * j / n, c = x0 + (x1 - x0) * (j + 1) / n, t = [5.4, 7.6, 4.6, 6.8][j]; return `Q${a.toFixed(1)},${(oben + t).toFixed(1)} ${((a + c) / 2).toFixed(1)},${(oben + t).toFixed(1)}T${c.toFixed(1)},${oben}`; }).join('') + 'Z', i % 2 ? WU.laub : '#7fa552', { dick: 0.7 });
  }));
  [[-27, -9.6, '#d9708f'], [-12, -21.2, '#f0d050'], [11.5, -21.6, '#d9708f'], [27, -8.6, '#f0d050'], [-17, -32, '#f4efe2'], [16, -31.6, '#d9708f'], [-34, -8, '#f4efe2']].forEach(([x, y, farbe], i) => {
    b.innen().teil('springt', 1 + i * 0.02, 1.1 + i * 0.02, x, y).kreis(x, y, 1.5, farbe, { dick: 0.5 });
  });
};
/* Der Koloss: breitbeinig über der Hafeneinfahrt, von den Füßen her in Bronze gegossen, das Gerüst wächst mit. Dann fällt es,
   die Fackel brennt, und ein Schiff fährt zwischen seinen Beinen ein. */
WUNDER_BAU.koloss = b => {
  const meer = b.teil('blendet', 0, 0.06);
  meer.oval(0, 3.5, 40, 6.5, WU.wasser);
  b.wellen([[-31, 3, 4], [30, 4, 4], [0, 8, 6]]);
  const schiff = b.teil('blendet', 0.86, 0.9);
  schiff.form('M-11,1.4C-8,2.2 6,2.2 9.6,1.6L12,-2.4C12.4,-3.6 11,-3.8 10.6,-2.8L9,-1H-9.4L-12.4,-4.4C-13,-3 -12.4,0 -11,1.4Z', WU.holz);
  schiff.linie('M0,-1V-15', WU.holzDunkel, 1.2);
  schiff.form('M-6.4,-13.6H6.4Q8.6,-8.4 6.8,-3.4H-6.8Q-4.6,-8.4 -6.4,-13.6Z', '#f4ead2');
  schiff.linie('M-2.2,-13.4Q-.2,-8.4 -2.4,-3.6M2.4,-13.4Q4.4,-8.4 2.4,-3.6', '#c9483c', 1.5);
  b.immer((k, z) => [schiff.u, schiff.o].forEach(el => el.setAttribute('transform', `translate(${(27 * (1 - lfSanft(lfTeil(k, 0.86, 1.42)))).toFixed(1)},${(0.4 + 0.6 * Math.sin(z * 8)).toFixed(2)}) rotate(${(2 * Math.sin(z * 8 + 1)).toFixed(1)}) scale(-1,1)`)));
  [-1, 1].forEach((s, i) => {
    const T = b.teil('faellt', 0.04 + i * 0.05, 0.16 + i * 0.05, 10), x = s * 20;
    T.form(wuEcken([[x - 9.5, 4], [x - 8, -7], [x + 8, -7], [x + 9.5, 4]]), WU.stein);
    T.form(wuEcken([[x + 2.4, 4], [x + 2, -7], [x + 8, -7], [x + 9.5, 4]]), WU.steinDunkel, { innen: true, strich: null });
    T.kasten(x - 9.4, -9, 18.8, 2.8, '#efe3c4');
  });
  const geruest = b.teil('geht', 0.9, 0.98).huelle(0.1, 0.78, -8, -64);
  geruest.linie('M-28,-9V-64M28,-9V-64M-28,-21H28M-28,-34H28M-28,-47H28M-28,-60H28M-28,-21L-12,-34M28,-21L12,-34M-28,-34L-12,-47M28,-34L12,-47M-28,-47L-12,-60M28,-47L12,-60', WU.holz, 1.5);
  const figur = b.huelle(0.16, 0.9, -8, -67);
  // Umhang, Beine, Schurz, Rumpf, Arme, Kopf
  figur.form('M7,-48C15,-44 17,-30 14,-17L8,-20L5,-40Z', '#a8432f');
  figur.form('M-26,-8.4C-26,-11 -23,-11.6 -20.6,-12L-15.4,-21L-9.4,-34H9.4L15.4,-21L20.6,-12C23,-11.6 26,-11 26,-8.4H14.4L9.8,-20L2,-29H-2L-9.8,-20L-14.4,-8.4Z', WU.bronze);
  figur.form('M9.4,-34L15.4,-21L20.6,-12C23,-11.6 26,-11 26,-8.4H19.6L12.4,-21L5,-33Z', WU.bronzeDunkel, { innen: true, strich: null });
  figur.form('M-9.8,-36H9.8L11.6,-27.6Q6,-24.6 0,-27.4Q-6,-24.6 -11.6,-27.6Z', '#e3b266');
  figur.form('M-8.4,-35.4L-11.6,-48.6Q-10,-51.6 -5,-51.8H5Q10,-51.6 11.6,-48.6L8.4,-35.4Z', WU.bronze);
  figur.form('M3,-35.4L4.6,-51.8H5Q10,-51.6 11.6,-48.6L8.4,-35.4Z', WU.bronzeDunkel, { innen: true, strich: null });
  figur.linie('M0,-49.6V-37M-7.4,-45Q-3.6,-42.4 0,-45Q3.6,-42.4 7.4,-45M-3.4,-39.6H3.4', WU.bronzeDunkel, 0.8);
  figur.form('M-7.6,-51.6C-12,-52 -14.4,-55 -16,-60.4L-19,-59.6C-18.4,-53 -15.4,-47.4 -10.6,-45Z', WU.bronze);
  figur.form('M10.6,-49.6C15.4,-47.6 18.6,-43.4 18.8,-38.4L11,-33.4L9.4,-36L14.6,-39.2C13.8,-41.6 12,-43.6 9.4,-44.6Z', WU.bronzeDunkel);
  figur.kasten(-2.2, -54, 4.4, 4, WU.bronze);
  figur.kreis(0, -57, 4.3, WU.bronze);
  figur.linie('M-1.6,-57.4H-1.4M1.4,-57.4H1.6M-1.2,-55.2Q0,-54.4 1.2,-55.2', WU_TINTE, 0.9);
  const krone = b.teil('springt', 0.9, 1, 0, -57);
  krone.form(wuReihe(7, i => { const w = (-160 + i * 23.3) * Math.PI / 180, q = w + 0.14, p = w - 0.14; return `M${(4.2 * Math.cos(p)).toFixed(1)},${(-57 + 4.2 * Math.sin(p)).toFixed(1)}L${(9 * Math.cos(w)).toFixed(1)},${(-57 + 9 * Math.sin(w)).toFixed(1)}L${(4.2 * Math.cos(q)).toFixed(1)},${(-57 + 4.2 * Math.sin(q)).toFixed(1)}Z`; }).join(''), WU.gold, { dick: 0.7 });
  const fackel = b.teil('faellt', 0.82, 0.92, 8);
  fackel.form('M-19.4,-61.4L-16,-61.8L-15.4,-65H-20.6Z', WU.goldDunkel);
  b.flamme(-18, -65.4, 0.96, 0.62);
};
/* Die Zeusstatue: erst der Thron, dann der Gott darauf aus Gold und Elfenbein; Zepter, die Siegesgöttin auf der Hand – und
   zuletzt sein Blitz. */
WUNDER_BAU.zeus = b => {
  b.teil('dehnt', 0.02, 0.12, 0).kasten(-25, -1, 50, 7, WU.marmor);
  b.teil('dehnt', 0.08, 0.17, 0).kasten(-21, -6, 42, 5.4, WU.marmorDunkel);
  const lehne = b.teil('faellt', 0.15, 0.29, 15);
  lehne.kasten(-15, -48, 30, 43, WU.holzDunkel);
  lehne.kasten(-12.6, -45.4, 25.2, 38, '#8f5f33', { innen: true, strich: WU.gold, dick: 1.1 });
  [-15, 15].forEach(x => { lehne.kasten(x - 1.7, -51, 3.4, 46, WU.goldDunkel); lehne.kreis(x, -52.6, 2.5, WU.gold); });
  [-1, 1].forEach((s, i) => { const T = b.teil('faellt', 0.25 + i * 0.05, 0.36 + i * 0.05, 11); T.kasten(s * 17 - 3.4, -23, 6.8, 18, WU.holz); T.kasten(s * 17 - 4.6, -25, 9.2, 3.2, WU.gold); });
  const figur = b.huelle(0.36, 0.84, -4, -62);
  figur.form('M-13.4,-5.6L-14.4,-18.6Q-13.4,-27 0,-27Q13.4,-27 14.4,-18.6L13.4,-5.6Q6,-3.4 0,-5.6Q-6,-3.4 -13.4,-5.6Z', WU.gold);
  figur.linie('M-9.6,-5.4Q-11,-13 -9,-21.6M-5,-4.8Q-6,-13 -4,-20M0,-5.6V-16M5,-4.8Q6,-13 4,-20M9.6,-5.4Q11,-13 9,-21.6M-12,-20.6Q-6,-16 0,-19Q6,-16 12,-20.6', WU.goldDunkel, 0.9);
  figur.form('M-8.6,-24.6L-10.6,-38Q-9.6,-42.6 -3,-43H3Q9.6,-42.6 10.6,-38L8.6,-24.6Q0,-21.6 -8.6,-24.6Z', '#f6e7cb');
  figur.linie('M0,-38V-28M-7,-35.4Q-3.4,-32.8 0,-35.4Q3.4,-32.8 7,-35.4', '#d2b88c', 0.8);
  figur.form('M4,-43Q9.6,-42.6 10.6,-38L8.6,-24.6Q4,-22.6 -2,-22.9L-6,-24.6Q4,-30 4,-43Z', WU.gold);
  figur.linie('M6.6,-41.4Q6.4,-30 -1.4,-24', WU.goldDunkel, 0.8);
  // rechter Arm nach vorn, linker am Zepter
  figur.form('M-8.4,-41.6C-12.4,-40 -15.4,-35 -21.4,-32.4L-20.2,-28.8C-13.6,-30.4 -10,-33.4 -7.4,-35.6Z', '#f6e7cb');
  figur.form('M8.6,-41.4C13,-41 16.4,-39.6 20.4,-38.6L20,-35C15,-35 11.4,-35 8.4,-35.4Z', '#f6e7cb');
  figur.form('M-6,-52C-6.8,-45 -4,-39.6 0,-38.8C4,-39.6 6.8,-45 6,-52Z', '#e9e4da');
  figur.kreis(0, -51.6, 5.6, '#f6e7cb');
  figur.form('M-4.6,-49.4C-4.4,-43 -2.6,-39.6 0,-39C2.6,-39.6 4.4,-43 4.6,-49.4Q2.4,-47.4 0,-48.2Q-2.4,-47.4 -4.6,-49.4Z', '#e9e4da', { innen: true, dick: 0.7 });
  figur.linie('M-2.4,-52.2H-1.6M1.6,-52.2H2.4', WU_TINTE, 1);
  figur.form('M-6,-52.6C-6.6,-58.6 -2.6,-60 0,-59.8C2.6,-60 6.6,-58.6 6,-52.6Q3.4,-55.4 0,-55Q-3.4,-55.4 -6,-52.6Z', '#e9e4da', { dick: 0.7 });
  figur.linie('M-5.6,-55.4Q0,-58.4 5.6,-55.4', WU.laub, 1.8);
  const zepter = b.teil('schiebt', 0.78, 0.9, 13, 0);
  zepter.linie('M21,-4V-56', WU.goldDunkel, 1.9, { innen: false });
  zepter.kreis(21, -56, 1.9, WU.gold);
  zepter.form('M20.4,-59.6C16.4,-59 12.6,-61 11.4,-65.6C15.2,-66 18.8,-64.4 20.6,-62.4H21.4C23.2,-64.4 26.8,-66 30.6,-65.6C29.4,-61 25.6,-59 21.6,-59.6Z', WU.gold, { dick: 0.7 });
  zepter.form('M19.2,-57.4Q18.6,-63 20,-65.8Q21,-67.4 22.4,-66.4L23.8,-65.6L22.6,-64.8Q23.4,-60.6 22.8,-57.4Z', '#f7dc85', { dick: 0.7 });
  const nike = b.teil('springt', 0.84, 0.95, -21, -32);
  nike.form('M-21,-41C-26,-41.4 -29.6,-45 -30,-49.6C-25.6,-48.6 -22.6,-46 -21,-43C-19.4,-46 -16.4,-48.6 -12,-49.6C-12.4,-45 -16,-41.4 -21,-41Z', '#fff3cd');
  nike.form('M-24,-32.6L-22,-43H-20L-18,-32.6Z', WU.gold); nike.kreis(-21, -45, 2, WU.gold);
  // der Blitz: zuckt zweimal, die Statue leuchtet auf
  const zacke = 'M-1,-70L-9.4,-55.6L-3.6,-56.4L-8,-44.6L6.6,-61L.8,-60.6L5.6,-70Z';
  const blitz = b.form(zacke, '#ffe257'), knall = b.linie(wuReihe(8, i => { const w = i * Math.PI / 4 + 0.2; return `M${(5 * Math.cos(w)).toFixed(1)},${(5 * Math.sin(w)).toFixed(1)}L${(10.5 * Math.cos(w)).toFixed(1)},${(10.5 * Math.sin(w)).toFixed(1)}`; }).join(''), '#f2b91f', 2, { innen: false });
  wuSetze(blitz, { transform: 'translate(-29,-2)' });
  b.immer(k => {
    const da = (k > 1 && k < 1.055) || (k > 1.09 && k < 1.3), f = Math.max(lfTeil(k, 1, 1.055) % 1, lfTeil(k, 1.09, 1.2) % 1);
    wuSetze(blitz, { display: da ? 'inline' : 'none' });
    wuSetze(knall, { display: f > 0 ? 'inline' : 'none', transform: `translate(-37,-45) scale(${(0.6 + 0.8 * f).toFixed(3)})`, opacity: (1 - f * f).toFixed(2) });
  });
  b.funkelt(21, -61, 1.12, 0.8);
};

/* ------------------------------------------------------------------ Stufe 2 */
/* Der Tadsch Mahal: Marmor Reihe um Reihe, die Kuppel wölbt sich auf, vier Minarette schießen empor; im Wasserbecken davor
   erscheint sein Spiegelbild. */
WUNDER_BAU.taj = b => {
  b.teil('dehnt', 0.02, 0.12, 0).kasten(-38, -4, 76, 6, WU.marmorDunkel);
  const garten = b.teil('blendet', 0.02, 0.08);
  garten.form('M-34,2H34L39,9H-39Z', WU.gras);
  const minarett = (x, y, h, w, von) => {
    const T = b.teil('waechst', von, von + 0.15, y);
    T.form(wuEcken([[x - w / 2, y], [x - w * 0.38, y - h], [x + w * 0.38, y - h], [x + w / 2, y]]), WU.marmor);
    T.form(wuEcken([[x + w * 0.1, y], [x + w * 0.08, y - h], [x + w * 0.38, y - h], [x + w / 2, y]]), WU.marmorDunkel, { innen: true, strich: null });
    [0.4, 0.72, 1].forEach(u => T.kasten(x - w * 0.72, y - h * u - 0.6, w * 1.44, 1.5, WU.marmor));
    T.form(`M${x - w * 0.5},${y - h - 0.6}Q${x - w * 0.6},${y - h - 4.4} ${x},${y - h - 6.6}Q${x + w * 0.6},${y - h - 4.4} ${x + w * 0.5},${y - h - 0.6}Z`, WU.marmor);
  };
  minarett(-25, -4, 32, 3.4, 0.56); minarett(25, -4, 32, 3.4, 0.62);
  wuReihe(5, i => {
    const T = b.teil('faellt', 0.1 + i * 0.06, 0.2 + i * 0.06, 9), y = -4 - i * 4.4;
    T.kasten(-18, y - 4.4, 36, 4.4, WU.marmor); T.kasten(9.5, y - 4.4, 8.5, 4.4, WU.marmorDunkel, { innen: true, strich: null });
  });
  const bogen = (T, x, y, w, h) => T.form(`M${x - w},${y}V${y - h * 0.6}Q${x - w},${y - h * 0.86} ${x},${y - h}Q${x + w},${y - h * 0.86} ${x + w},${y - h * 0.6}V${y}Z`, '#9fb0c4', { innen: true, dick: 0.7 });
  const front = b.teil('faellt', 0.4, 0.52, 12);
  front.kasten(-7.4, -29, 14.8, 25, WU.marmor);
  bogen(front, 0, -4, 4.8, 21);
  const seiten = b.teil('blendet', 0.44, 0.52).innen();
  [-12.7, 12.7].forEach(x => { bogen(seiten, x, -4, 2.7, 8.6); bogen(seiten, x, -14.8, 2.7, 8.6); });
  [-12.6, 12.6].forEach((x, i) => {
    const T = b.teil('springt', 0.66 + i * 0.05, 0.78 + i * 0.05, x, -26);
    T.kasten(x - 3, -30, 6, 4, WU.marmor); T.form(`M${x - 3.8},-30C${x - 5},-33.6 ${x - 2},-35.6 ${x},-38C${x + 2},-35.6 ${x + 5},-33.6 ${x + 3.8},-30Z`, WU.marmor);
  });
  const trommel = b.teil('faellt', 0.5, 0.6, 10);
  trommel.kasten(-8.4, -33.4, 16.8, 5, WU.marmor);
  const kuppel = b.teil('springt', 0.58, 0.8, 0, -33);
  kuppel.form('M-8.4,-33C-14.6,-39.6 -12,-47.6 -5.6,-51.6C-2.8,-53.4 -1,-55 0,-58C1,-55 2.8,-53.4 5.6,-51.6C12,-47.6 14.6,-39.6 8.4,-33Z', WU.marmor);
  kuppel.form('M2.6,-54.2C3.4,-53 4.4,-52.4 5.6,-51.6C12,-47.6 14.6,-39.6 8.4,-33H3C8.6,-40 7,-48.6 2.6,-54.2Z', WU.marmorDunkel, { innen: true, strich: null });
  const spitze = b.teil('faellt', 0.82, 0.92, 9);
  spitze.linie('M0,-57V-65', WU.goldDunkel, 1.5, { innen: false }); spitze.kreis(0, -60.4, 1.4, WU.gold); spitze.linie('M-2.2,-66.6A2.4,2.4 0 0 0 2.2,-66.6', WU.gold, 1.5);
  minarett(-34.5, -1, 39, 4, 0.72); minarett(34.5, -1, 39, 4, 0.78);
  const teich = b.innen().teil('dehnt', 0.86, 0.98, 0);
  teich.form('M-9,2.6H9L13,8.4H-13Z', WU.wasser, { dick: 0.7 });
  const bild = b.innen().teil('blendet', 0.98, 1.12);
  bild.form('M-3.4,2.9H3.4C6,4.4 4.6,6.6 0,7.8C-4.6,6.6 -6,4.4 -3.4,2.9Z', '#eef4f4', { strich: null });
  [[-20, 4.4], [-16.4, 7.4], [16.4, 7.4], [20, 4.4]].forEach(([x, y], i) => { const T = b.teil('springt', 0.88 + i * 0.03, 0.98 + i * 0.03, x, y); T.oval(x, y - 3.6, 1.5, 4, WU.laubDunkel); });
  b.funkelt(5, -47, 1.04, 1); b.funkelt(-34.5, -45, 1.14, 0.6); b.funkelt(34.5, -45, 1.18, 0.6);
};
/* Der Apostolische Palast: Fassade, Trommel, Kuppel mit Laterne; die Kolonnaden strecken sich wie zwei Arme nach vorn, das
   Kreuz wird aufgesetzt, und es strahlt. */
WUNDER_BAU.palast = b => {
  const strahlen = b.o.appendChild(svgEl('g', { stroke: 'none', fill: '#ffe48c' }));
  strahlen.appendChild(svgEl('path', { d: wuReihe(12, i => { const w = i * Math.PI / 6, q = 0.11; return `M0,0L${(34 * Math.cos(w - q)).toFixed(1)},${(34 * Math.sin(w - q)).toFixed(1)}L${(34 * Math.cos(w + q)).toFixed(1)},${(34 * Math.sin(w + q)).toFixed(1)}Z`; }).join('') }));
  b.immer((k, z) => { const an = lfTeil(k, 1, 1.12); strahlen.setAttribute('display', an > 0 ? 'inline' : 'none'); strahlen.setAttribute('opacity', (0.85 * an).toFixed(2)); strahlen.setAttribute('transform', `translate(0,-61) rotate(${(z * 16).toFixed(1)}) scale(${(0.4 + 0.6 * lfSanft(an)).toFixed(3)})`); });
  b.teil('blendet', 0, 0.06).oval(0, 3, 38, 6.4, '#ddd2b8');
  [-13.6, 13.6].forEach((x, i) => { const T = b.teil('springt', 0.52 + i * 0.05, 0.64 + i * 0.05, x, -23); T.kasten(x - 3, -28, 6, 6, WU.marmor); T.form(`M${x - 4},-28Q${x - 4},-33.4 ${x},-34.6Q${x + 4},-33.4 ${x + 4},-28Z`, '#8fa3ad'); });
  const trommel = b.teil('faellt', 0.36, 0.48, 13);
  trommel.kasten(-10.4, -33, 20.8, 11, WU.marmor);
  trommel.form(wuReihe(5, i => `M${-8.6 + i * 3.8},-24.4v-5.4h2v5.4Z`).join(''), '#8c8371', { innen: true, strich: null });
  trommel.kasten(-11.4, -34.6, 22.8, 2.4, WU.marmor);
  const kuppel = b.teil('waechst', 0.46, 0.64, -34);
  kuppel.form('M-10.8,-34.4C-10.8,-45 -5.8,-51 0,-51.6C5.8,-51 10.8,-45 10.8,-34.4Z', '#9db1ba');
  kuppel.form('M3.4,-34.4C4.4,-43 3.4,-49 0,-51.6C5.8,-51 10.8,-45 10.8,-34.4Z', '#748a96', { innen: true, strich: null });
  kuppel.linie('M-6.6,-34.6C-6.6,-43 -3.6,-49 0,-51.4M0,-34.6V-51.4M6.6,-34.6C6.6,-43 3.6,-49 0,-51.4', '#e6ecee', 0.9);
  const laterne = b.teil('faellt', 0.64, 0.74, 9);
  laterne.kasten(-2.4, -56, 4.8, 5, WU.marmor); laterne.form('M-3,-56Q0,-60.4 3,-56Z', '#8fa3ad');
  // die Fassade, Säule um Säule
  const wand = b.teil('waechst', 0.06, 0.18, 2);
  wand.kasten(-21, -19, 42, 21, '#ece0c4');
  wand.form(wuReihe(5, i => `M${-17.4 + i * 7.8},2v-9h3.6v9ZM${-17.4 + i * 7.8},-10.6v-4.4h3.6v4.4Z`).join(''), '#7f7463', { innen: true, strich: null });
  wuReihe(6, i => { const x = -19.5 + i * 7.8; wuSaeule(b.teil('waechst', 0.14 + i * 0.025, 0.26 + i * 0.025, 2), x, 2, 19, 2.5); });
  const sims = b.teil('faellt', 0.28, 0.4, 12);
  sims.kasten(-22.6, -22.4, 45.2, 4.6, WU.marmor);
  sims.form('M-9.4,-18.6L0,-24.4L9.4,-18.6Z', WU.marmor);
  sims.form(wuReihe(8, i => `M${-20.6 + i * 5.9 - 0.9},-22.4l.3,-3h1.2l.3,3Z`).join(''), WU.marmor, { dick: 0.6 });
  // die Arme der Kolonnade
  [-1, 1].forEach(s => wuReihe(7, i => {
    const w = (-62 + i * 27) * Math.PI / 180, x = s * (25 + 13.4 * Math.cos(w)), y = 3 + 5 * Math.sin(w), T = b.teil('faellt', 0.6 + i * 0.045, 0.7 + i * 0.045, 8);
    T.kasten(x - 2.4, y - 6.6, 4.8, 6.6, '#8c8371'); T.kasten(x - 2.4, y - 6.6, 1.5, 6.6, WU.marmor, { innen: true, dick: 0.5 }); T.kasten(x + 0.9, y - 6.6, 1.5, 6.6, WU.marmor, { innen: true, dick: 0.5 });
    T.kasten(x - 3.2, y - 8.6, 6.4, 2.4, WU.marmor);
  }));
  const obelisk = b.teil('waechst', 0.8, 0.92, 8);
  obelisk.form('M-1.6,7.4L-1,-5.4L0,-7L1,-5.4L1.6,7.4Z', '#d79b7a'); obelisk.kasten(-2.6, 6, 5.2, 2.4, WU.stein);
  const kreuz = b.teil('faellt', 0.88, 1, 12);
  kreuz.linie('M0,-58V-67.6M-3.2,-64.4H3.2', WU.goldDunkel, 2.2, { innen: false }); kreuz.linie('M0,-58.4V-67.2M-2.8,-64.4H2.8', WU.gold, 1.1);
};
/* Die Burg Himeji: auf dem Steinsockel Geschoss auf Geschoss, jedes mit seinem Dach; dann blühen die Kirschen, und der Wind
   trägt die Blüten vorbei. */
WUNDER_BAU.himeji = b => {
  b.teil('blendet', 0, 0.05).oval(0, 4, 39, 5.6, WU.gras);
  const sockel = b.teil('waechst', 0.03, 0.17, 4);
  sockel.form('M-28,4C-24,-1 -22,-6 -21,-12H21C22,-6 24,-1 28,4Z', WU.fels);
  sockel.form('M10,4C10,-2 9,-7 9,-12H21C22,-6 24,-1 28,4Z', WU.felsDunkel, { innen: true, strich: null });
  sockel.linie('M-24.6,-.6H25M-22.6,-4.6H22.6M-21.6,-8.4H21.6M-14,-.6V4M-4,-.6V4M7,-.6V4M17,-.6V4M-18,-4.6V-.6M-9,-4.6V-.6M1,-4.6V-.6M12,-4.6V-.6M-13,-8.4V-4.6M-3,-8.4V-4.6M7,-8.4V-4.6M16,-8.4V-4.6M-17,-12V-8.4M-7,-12V-8.4M3,-12V-8.4M12,-12V-8.4', '#6f6450', 0.6);
  const geschoss = (y, w, h, r, von, giebel) => {
    const T = b.teil('faellt', von, von + 0.14, 17);
    T.kasten(-w, y - h, 2 * w, h, '#fdfcf8'); T.kasten(w * 0.4, y - h, w * 0.6, h, '#dcd9d0', { innen: true, strich: null });
    T.form(wuReihe(Math.max(2, Math.round(w / 3)), (i, u) => `M${(-w * 0.78 + u * w * 1.56 - 0.8).toFixed(1)},${y - 1.6}v${-h + 3}h1.6v${h - 3}Z`).join(''), WU.dunkel, { innen: true, strich: null });
    const d = y - h, dach = `M${-r},${d + 1.6}C${-r * 0.8},${d + 0.6} ${-w * 0.92},${d - 2.4} ${-w * 0.8},${d - 5}H${w * 0.8}C${w * 0.92},${d - 2.4} ${r * 0.8},${d + 0.6} ${r},${d + 1.6}L${r - 1.4},${d + 3}H${-r + 1.4}Z`;
    T.form(dach, WU.schiefer);
    T.linie(`M${-r + 1.4},${d + 2.2}H${r - 1.4}`, '#e9e7e0', 1);
    if (giebel) { T.form(`M${-giebel},${d + 1.6}Q${-giebel * 0.5},${d - 1.4} 0,${d - 6.6}Q${giebel * 0.5},${d - 1.4} ${giebel},${d + 1.6}Z`, WU.schiefer); T.form(`M${-giebel * 0.56},${d + 1.4}L0,${d - 3.6}L${giebel * 0.56},${d + 1.4}Z`, '#fdfcf8', { innen: true, dick: 0.6 }); }
    b.staub(-r * 0.8, y, von + 0.1, 0.8); b.staub(r * 0.8, y, von + 0.1, 0.8);
  };
  geschoss(-12, 18.5, 7.4, 26, 0.17, 8); geschoss(-24, 14, 6.6, 20.6, 0.31, 0); geschoss(-35, 10.4, 6, 16.4, 0.45, 5.6); geschoss(-45.6, 7, 5.4, 12.4, 0.59, 0);
  const first = b.teil('faellt', 0.72, 0.83, 13);
  first.form('M-8,-55.4Q-3.4,-57.4 0,-62.4Q3.4,-57.4 8,-55.4Z', WU.schiefer); first.kasten(-6, -56.6, 12, 1.8, '#e9e7e0');
  // goldene Fische auf dem First
  [-1, 1].forEach((s, i) => { const T = b.teil('springt', 0.82 + i * 0.05, 0.92 + i * 0.05, s * 6.4, -56.4); T.form(`M${s * 5},-56.4Q${s * 6},-59.4 ${s * 9.6},-61.4Q${s * 8.8},-58.4 ${s * 8.2},-56.4Z`, WU.gold); });
  [[-33, 3, 1], [32.5, 4, 0.9]].forEach(([x, y, s], i) => {
    const T = b.teil('springt', 0.74 + i * 0.08, 0.9 + i * 0.08, x, y);
    T.linie(`M${x},${y}Q${x + 1.5},${y - 6 * s} ${x - 0.6},${y - 11 * s}`, WU.holzDunkel, 2, { innen: false });
    [[-4, -10, 4], [4, -11, 4.2], [0, -15, 4.8], [-0.4, -9.6, 3.6]].forEach(([dx, dy, r], j) => T.kreis(x + dx * s, y + dy * s, r * s, j % 2 ? '#f7c6d3' : '#efa9bd'));
  });
  const blueten = wuReihe(11, i => b.o.appendChild(svgEl('ellipse', { rx: 1.5, ry: 0.95, fill: i % 3 ? '#f7c6d3' : '#fff', stroke: '#c9788f', 'stroke-width': 0.4 })));
  b.immer((k, z) => blueten.forEach((el, i) => {
    const f = (z * 0.55 + i * 0.137) % 1, an = lfTeil(k, 0.86 + i * 0.01, 0.94 + i * 0.01) * Math.min(1, 5 * f, 5 * (1 - f));
    el.setAttribute('display', an > 0.02 ? 'inline' : 'none'); el.setAttribute('opacity', an.toFixed(2));
    el.setAttribute('transform', `translate(${(40 - 82 * f + 3 * Math.sin(z * 6 + i)).toFixed(1)},${(-58 + ((i * 17) % 40) + 26 * f).toFixed(1)}) rotate(${(z * 160 + i * 50).toFixed(0)})`);
  }));
};
/* Die Universität von Oxford: die Flügel, die Fialen, in der Mitte der Torturm; in den Fenstern geht Licht an, eines nach dem
   anderen, und die Hüte fliegen. */
WUNDER_BAU.oxford = b => {
  b.teil('blendet', 0, 0.05).oval(0, 3.5, 40, 5.6, WU.gras);
  const HONIG = '#e6c88e', SCHATTEN = '#c4a166', fenster = [];
  const spitzbogen = (T, x, y, w, h) => { const el = T.form(`M${x - w},${y}V${y - h * 0.55}Q${x - w},${y - h * 0.86} ${x},${y - h}Q${x + w},${y - h * 0.86} ${x + w},${y - h * 0.55}V${y}Z`, WU.dunkel, { innen: true, dick: 0.6 }); fenster.push([x, el]); return el; };
  const fiale = (x, y, h, von) => {
    const T = b.teil('waechst', von, von + 0.12, y);
    T.kasten(x - 1.5, y - h * 0.45, 3, h * 0.45, HONIG); T.form(`M${x - 2},${y - h * 0.45}L${x},${y - h}L${x + 2},${y - h * 0.45}Z`, HONIG);
  };
  [-1, 1].forEach((s, i) => {
    const von = 0.05 + i * 0.05, T = b.teil('dehnt', von, von + 0.16, s * 10), x0 = s < 0 ? -37 : 10;
    T.kasten(x0, -20, 27, 23, HONIG);
    T.kasten(x0, -20, 27, 3, '#f0dcb0', { innen: true });
    const zinne = b.teil('faellt', von + 0.14, von + 0.24, 8);
    zinne.form(wuZinnen(x0, x0 + 27, -19.6, 3, 6), HONIG);
    wuReihe(3, j => { spitzbogen(b.innen().teil('blendet', von + 0.12 + j * 0.02, von + 0.18 + j * 0.02), x0 + 5.4 + j * 8.1, -3.4, 2.4, 11); });
    b.innen().teil('blendet', von + 0.12, von + 0.2).form(wuReihe(4, j => `M${x0 + 0.2 + j * 8.8 - 0.6},3V-17h1.4V3Z`).join(''), SCHATTEN, { strich: null });
    fiale(s * 36, -19, 14, 0.34 + i * 0.03); fiale(s * 23.5, -22, 11, 0.4 + i * 0.03);
  });
  // Torturm
  const turm = b.huelle(0.28, 0.62, 3, -41);
  turm.kasten(-11, -40, 22, 43, HONIG);
  turm.kasten(4, -40, 7, 43, SCHATTEN, { innen: true, strich: null });
  turm.linie('M-11,-17.4H11M-11,-34.6H11', '#f6e8c6', 1.6);
  turm.form('M-5,3V-6.4Q-5,-11.6 0,-13.8Q5,-11.6 5,-6.4V3Z', WU.dunkel, { innen: true });
  turm.form('M-3.4,3V-5.8Q-3.4,-9.8 0,-11.6Q3.4,-9.8 3.4,-5.8V3Z', WU.holzDunkel, { innen: true, strich: null });
  fenster.push([0.1, turm.form('M-4.4,-20V-27Q-4.4,-31 0,-33Q4.4,-31 4.4,-27V-20Z', WU.dunkel, { innen: true, dick: 0.7 })]);
  turm.linie('M0,-20V-32.4M-4.2,-25H4.2', HONIG, 0.9);
  [-1, 1].forEach((s, i) => {
    const T = b.teil('waechst', 0.36 + i * 0.04, 0.6 + i * 0.04, 3);
    T.kasten(s * 11 - 2.6, -42, 5.2, 45, HONIG); T.kasten(s * 11 + 0.8, -42, 1.8, 45, SCHATTEN, { innen: true, strich: null });
    const haube = b.teil('springt', 0.6 + i * 0.04, 0.7 + i * 0.04, s * 11, -42);
    haube.form(`M${s * 11 - 3},-42C${s * 11 - 3},-45.6 ${s * 11 - 0.8},-46.4 ${s * 11},-50.6C${s * 11 + 0.8},-46.4 ${s * 11 + 3},-45.6 ${s * 11 + 3},-42Z`, '#8fa3ad');
  });
  const laterne = b.teil('faellt', 0.62, 0.74, 14);
  laterne.kasten(-6.6, -48, 13.2, 8.6, HONIG); laterne.form(wuReihe(3, i => `M${-4.9 + i * 3.8},-40.6v-4.4a1.1,1.1 0 0 1 2.2,0v4.4Z`).join(''), WU.dunkel, { innen: true, strich: null });
  const kuppel = b.teil('springt', 0.72, 0.86, 0, -48);
  kuppel.form('M-7.6,-48C-7.6,-55 -2,-55.6 0,-64C2,-55.6 7.6,-55 7.6,-48Z', '#8fa3ad'); kuppel.form('M2,-48C2.8,-53 1,-56 0,-64C2,-55.6 7.6,-55 7.6,-48Z', WU.schiefer, { innen: true, strich: null });
  kuppel.kreis(0, -64.6, 1.4, WU.gold);
  // Licht in den Fenstern, von außen nach innen
  fenster.sort((a, c) => Math.abs(c[0]) - Math.abs(a[0]));
  b.immer(k => fenster.forEach(([, el], i) => el.setAttribute('fill', k > 0.84 + i * 0.03 ? '#ffd76a' : WU.dunkel)));
  // Doktorhüte: hochgeworfen, sie drehen sich und fallen zurück
  const huete = [[-27, -17, 1.02], [25, -20, 1.05], [-15, -10, 1.09], [15, -9, 1.0]].map(([x, weit, von]) => {
    const T = b.teil('blendet', von, von + 0.02);
    T.form('M-3.4,.6V3.4Q0,5 3.4,3.4V.6Z', '#2b2a33', { dick: 0.6 }); T.form('M-7.4,0L0,-3.2L7.4,0L0,3.2Z', '#3a3946', { dick: 0.7 }); T.linie('M0,0L5.4,1.4V5.4', WU.gold, 1.1);
    return [T, x, weit, von];
  });
  b.immer(k => huete.forEach(([T, x, weit, von]) => {
    const f = lfTeil(k, von, von + 0.5), y = -20 - 150 * f * (1 - f), a = `translate(${(x - weit * 0.35 * f).toFixed(1)},${y.toFixed(1)}) rotate(${(x > 0 ? 1 : -1) * (300 * f - 20)})`;
    [T.u, T.o].forEach(el => el.firstChild && (el.setAttribute('transform', a)));
  }));
};
/* Angkor Wat: Die Galerien strecken sich aus der Mitte, fünf Türme wachsen Kranz um Kranz zu Lotusknospen, dahinter die
   Sonne; auf dem Wassergraben gehen die Lotusblüten auf. */
WUNDER_BAU.angkor = b => {
  const sonne = b.huelle(0, 0.001, -12, -70).teil('schiebt', 0.62, 0.92, 0, 42);        // hinter dem Horizont (y = 0) hervor
  sonne.kreis(0, -35, 21, '#f3a453', { strich: null }); sonne.kreis(0, -35, 16.4, '#f8c271', { innen: true, strich: null });
  const graben = b.teil('blendet', 0, 0.06);
  graben.oval(0, 4, 40, 6.4, WU.wasser);
  b.wellen([[-28, 5.6, 4], [27, 6, 4]]);
  const STEIN = '#c3a77f', SCHATTEN = '#967a55';
  [[-34, -3, 68, 7], [-29, -8.4, 58, 6.4]].forEach(([x, y, w, h], i) => {
    const T = b.teil('dehnt', 0.03 + i * 0.09, 0.19 + i * 0.09, 0);
    T.kasten(x, y, w, h, i ? STEIN : '#d2b88f'); T.kasten(x - 1.2, y - 1.2, w + 2.4, 2.2, '#e2cda6');
    T.form(wuReihe(i ? 14 : 17, (j, u) => `M${(x + 2.4 + u * (w - 6.4)).toFixed(1)},${y + h - 1}v${-h + 3.4}h1.6v${h - 3.4}Z`).join(''), SCHATTEN, { innen: true, strich: null });
  });
  const mitte = b.teil('waechst', 0.2, 0.32, -8);
  mitte.form('M-15,-8.4L-12,-17H12L15,-8.4Z', STEIN); mitte.form('M-3.4,-8.4V-14.4L0,-17.6L3.4,-14.4V-8.4Z', '#5d4a33', { innen: true });
  mitte.linie('M-13.8,-11.4H-4.4M4.4,-11.4H13.8M-12.8,-14.4H-4.4M4.4,-14.4H12.8', SCHATTEN, 0.8);
  // eine Knospe: Kränze, nach oben schmaler, jeder mit gezacktem Rand
  const profil = [1, 1.04, 1, 0.9, 0.75, 0.56, 0.34];
  const turm = (x, y, w, h, von, bis) => {
    const n = profil.length, dy = h / (n + 1);
    profil.forEach((p, i) => {
      const t0 = von + (bis - von) * i / (n + 1), T = b.teil('waechst', t0, t0 + 0.09, y - i * dy), a = w * p / 2, c = w * (profil[i + 1] || 0.16) / 2, y0 = y - i * dy, y1 = y0 - dy;
      T.form(`M${x - a},${y0}L${x - a - 0.9},${y0 - dy * 0.5}L${x - a * 0.92},${y0 - dy * 0.55}L${x - (a + c) / 2},${y1}H${x + (a + c) / 2}L${x + a * 0.92},${y0 - dy * 0.55}L${x + a + 0.9},${y0 - dy * 0.5}L${x + a},${y0}Z`, i % 2 ? '#d2b88f' : STEIN);
      T.form(`M${x + a * 0.25},${y0}L${x + a * 0.2},${y1}H${x + (a + c) / 2}L${x + a * 0.92},${y0 - dy * 0.55}L${x + a + 0.9},${y0 - dy * 0.5}L${x + a},${y0}Z`, SCHATTEN, { innen: true, strich: null });
      if (!i) T.form(`M${x - w * 0.16},${y0}V${y0 - dy * 0.8}H${x + w * 0.16}V${y0}Z`, '#5d4a33', { innen: true, strich: null });
    });
    const t1 = von + (bis - von) * n / (n + 1), y2 = y - n * dy, S2 = b.teil('waechst', t1, t1 + 0.1, y2);
    S2.form(`M${x - w * 0.15},${y2}Q${x - w * 0.1},${y2 - dy * 0.8} ${x},${y2 - dy * 1.7}Q${x + w * 0.1},${y2 - dy * 0.8} ${x + w * 0.15},${y2}Z`, STEIN);
  };
  turm(-28, -8, 9, 18, 0.24, 0.6); turm(28, -8, 9, 18, 0.28, 0.64);
  turm(-15.6, -9, 11, 26, 0.32, 0.74); turm(15.6, -9, 11, 26, 0.36, 0.78);
  turm(0, -17, 14.5, 38, 0.42, 0.92);
  [[-31, 6.6, 1], [31.5, 5.8, 0.95], [-15, 8.8, 0.8], [17, 8.8, 0.85]].forEach(([x, y, s], i) => {
    const von = 0.9 + i * 0.06, T = b.teil('springt', von, von + 0.16, x, y);
    T.oval(x + 2, y + 0.6, 5.4 * s, 1.6 * s, WU.laub, { dick: 0.6 });
    [[-60, 0], [60, 0], [-32, 1], [32, 1], [0, 2]].forEach(([w, j]) => T.form(`M${x},${y}Q${x - 2.6 * s},${y - 4 * s} ${x},${y - 7.6 * s}Q${x + 2.6 * s},${y - 4 * s} ${x},${y}Z`, ['#ec92b0', '#f4b3c8', '#fbd5e0'][j], { dick: 0.6 }).setAttribute('transform', `rotate(${w},${x},${y})`));
  });
};
/* Canal du Midi: von den Hügeln her wird gegraben, das Wasser läuft nach, die Platanen wachsen am Ufer; das Schleusentor geht
   auf, und ein Lastkahn kommt den Kanal herab. */
WUNDER_BAU.canal = b => {
  const FERN = -40, land = b.teil('blendet', 0, 0.06);
  land.form('M-37,8Q-41,8 -41,4V-26Q-41,-32 -34,-34C-24,-38 -18,-41 -9,-40C-2,-39 3,-44 13,-43C24,-42 30,-36 36,-34Q41,-32 41,-27V4Q41,8 37,8Z', '#a9bf78');
  land.innen().form('M-41,-24Q-24,-31 -8,-31.4L0,-37L10,-32Q26,-33 41,-25V-27Q41,-32 36,-34C30,-36 24,-42 13,-43C3,-44 -2,-39 -9,-40C-18,-41 -24,-38 -34,-34Q-41,-32 -41,-26Z', '#86a05a', { strich: null });
  // von fern (0) nach nah (1): halbe Breite des Kanals und die Höhe im Bild
  const y = d => FERN + 6 + (8 - FERN - 6) * d, breit = d => 1.2 + 15.5 * d;
  const streifen = (von, bis, f) => wuEcken([[-f(von), y(von)], [f(von), y(von)], [f(bis), y(bis)], [-f(bis), y(bis)]]);
  land.innen().form(streifen(0, 1, d => breit(d) + 1 + 3.6 * d), '#e2cf9e', { dick: 0.6 });
  const grube = b.innen().huelle(0.06, 0.34, y(0), 8.4);
  grube.form(streifen(0, 1, breit), '#7a5a3b'); grube.form(streifen(0, 1, d => breit(d) * 0.55), '#94714c', { strich: null });
  const wasser = b.innen().huelle(0.3, 0.58, y(0), 8.4);
  wasser.form(streifen(0, 1, d => breit(d) * 0.93), WU.wasser, { dick: 0.6 });
  const glanz = wuReihe(7, () => wasser.linie('M-1,0H1', '#dcedf1', 1));
  b.immer((k, z) => glanz.forEach((el, i) => { const d = (z * 0.32 + i / 7) % 1, s = d * d; el.setAttribute('d', `M${(-breit(s) * (i % 2 ? 0.7 : 0.2)).toFixed(1)},${y(s).toFixed(1)}h${(breit(s) * 0.55).toFixed(1)}`); el.setAttribute('stroke-width', (0.3 + 1.2 * s).toFixed(2)); }));
  // Schaufeln: Erde fliegt, wo gegraben wird
  const erde = wuReihe(8, () => b.o.appendChild(svgEl('circle', { fill: '#7a5a3b', stroke: 'none' })));
  b.immer((k, z) => {
    const f = lfTeil(k, 0.06, 0.34), d = Math.max(0, Math.min(1, (y(0) + (8.4 - y(0)) * f - y(0)) / (8 - y(0))));
    erde.forEach((el, i) => {
      const p = (z * 3.4 + i * 0.29) % 1, s = i % 2 ? 1 : -1, r = 0.5 + d;
      el.setAttribute('display', f > 0.02 && f < 1 ? 'inline' : 'none');
      el.setAttribute('cx', (s * (breit(d) * 0.7 + 9 * r * p)).toFixed(1)); el.setAttribute('cy', (y(d) - 26 * r * p * (0.8 - p)).toFixed(1)); el.setAttribute('r', (0.6 + 0.9 * r).toFixed(1));
    });
  });
  const kahn = b.innen().teil('blendet', 0.84, 0.88), K = kahn.o.appendChild(svgEl('g'));
  [['M-9,0Q-8.4,4.6 0,5Q8.4,4.6 9,0L7,-2.6H-7Z', '#a8432f'], ['M-6,-2.6V-8.4H6V-2.6Z', '#f4ead2'], ['M-7,-8.4Q0,-10.6 7,-8.4L6.4,-7.2H-6.4Z', WU.holzDunkel], ['M-4.4,-4V-6.8H-1.2V-4ZM1.2,-4V-6.8H4.4V-4Z', '#5b7f95'], ['M-9,0H9', 'none']].forEach(([d, fill]) => K.appendChild(svgEl('path', { d, fill, 'stroke-width': 1 })));
  const tor = b.innen(), TOR = 0.42, tw = breit(TOR), ty = y(TOR), fluegel = [-1, 1].map(s => [s, tor.teil('faellt', 0.5, 0.62, 9)]);
  fluegel.forEach(([s, T]) => { T.kasten(s < 0 ? -tw - 2.6 : tw - 0.4, ty - 8.6, 3, 11, '#cbb88f'); });
  const holz = fluegel.map(([s, T]) => [s, T.o.appendChild(svgEl('path', { fill: WU.holz })), T.linie('', WU.holzDunkel, 0.7)]);
  b.immer(k => {
    const auf = lfSanft(lfTeil(k, 0.72, 0.86)), w = tw * (1 - 0.86 * auf), h = 7 + 1.6 * auf;
    holz.forEach(([s, el, latten]) => {
      const x0 = s * tw, x1 = s * (tw - w), yv = ty + 1.6 + 1.6 * auf;
      el.setAttribute('d', wuEcken([[x0, ty - 6.6], [x1, yv - h], [x1, yv], [x0, ty + 1.2]]));
      latten.setAttribute('d', `M${x0},${ty - 2.6}L${x1.toFixed(1)},${(yv - h / 2).toFixed(1)}`);
    });
    const d = 0.1 + 0.68 * lfSanft(lfTeil(k, 0.84, 1.45)), s = 0.12 + 1.05 * d;
    K.setAttribute('transform', `translate(0,${(y(d) - 1).toFixed(1)}) scale(${s.toFixed(3)})`);
  });
  // Bäume, von fern nach nah; der Kahn fährt vor ihnen
  [0.06, 0.18, 0.34, 0.56, 0.84].forEach((d, i) => [-1, 1].forEach((s, j) => {
    const g = 0.3 + 0.85 * d, x = s * (breit(d) + 5 + 11 * d), yy = y(d) + 1, von = 0.44 + i * 0.09 + j * 0.03, T = b.teil('springt', von, von + 0.14, x, yy);
    T.linie(`M${x},${yy}V${yy - 9 * g}`, '#8d7a5c', 2.6 * g, { innen: false });
    T.kreis(x - 4 * g, yy - 13 * g, 5 * g, WU.laub); T.kreis(x + 4 * g, yy - 13 * g, 5 * g, WU.laub); T.kreis(x, yy - 18 * g, 6 * g, '#7fa552');
  }));
};

/* ------------------------------------------------------------------ Stufe 3 */
/* Das Pentagon: von oben gesehen – Seite um Seite schließen sich die Ringe um den Hof, dann steigt die Fahne. */
WUNDER_BAU.pentagon = b => {
  const M = -17, FLACH = 0.6, HOCH = 8, ecke = (r, j, h = 0) => { const w = (54 + 72 * j) * Math.PI / 180; return [r * Math.cos(w), M + FLACH * r * Math.sin(w) - h]; };
  b.teil('blendet', 0, 0.05).form(wuEcken([0, 1, 2, 3, 4].map(j => ecke(42, j))), '#b9c48f');
  const hof = b.innen().teil('blendet', 0.04, 0.1);
  hof.form(wuEcken([0, 1, 2, 3, 4].map(j => ecke(15, j))), WU.gras, { dick: 0.6 });
  // erst die hinteren Seiten, dann die vorderen – gebaut wird reihum
  const baufolge = [3, 2, 4, 1, 0], dran = { 3: 0, 4: 1, 0: 2, 1: 3, 2: 4 };
  const ringe = [[38, 32.6], [31, 25.6], [24, 18.6]];
  baufolge.forEach(j => ringe.slice().reverse().forEach(([ra, ri], q) => {
    const von = 0.08 + dran[j] * 0.13 + (2 - q) * 0.035, T = b.teil('blendet', von, von + 0.03), i2 = (j + 1) % 5, hinten = j === 2 || j === 3;
    // sichtbar sind außen die vorderen Mauern, innen die hinteren
    const r = hinten ? ri : ra, wand = T.form('', hinten ? '#c9bd9f' : j === 0 ? '#e9dfc6' : '#d3c7a8'), fenster = T.linie('', '#6d6350', 1), dach = T.form('', '#f5efdf'), first = T.linie('', '#cfc4a8', 0.8);
    const zug = (a, c) => `M${a.map(v => v.toFixed(1))}L${c.map(v => v.toFixed(1))}`;
    let alt = -1;
    b.immer(k => {
      const h = HOCH * lfSanft(lfTeil(k, von, von + 0.14));
      if (h === alt) return;
      alt = h;
      const [o1, o2] = [ecke(r, j, h), ecke(r, i2, h)], m = (ra + ri) / 2;
      wuSetze(wand, { d: wuEcken([o1, o2, ecke(r, i2), ecke(r, j)]) });
      wuSetze(dach, { d: wuEcken([ecke(ra, j, h), ecke(ra, i2, h), ecke(ri, i2, h), ecke(ri, j, h)]) });
      wuSetze(first, { d: zug(ecke(m, j, h), ecke(m, i2, h)) });
      wuSetze(fenster, { d: h < HOCH - 2 ? '' : wuReihe(7, (n, u) => { const f = 0.08 + 0.84 * u; return `M${(o1[0] + (o2[0] - o1[0]) * f).toFixed(1)},${(o1[1] + (o2[1] - o1[1]) * f + 2).toFixed(1)}v1.8m0,1.4v1.6`; }).join('') });
    });
  }));
  [[-4, -14, 1], [4, -15.4, 0.9], [0.4, -19.4, 0.8]].forEach(([x, y, s], i) => { const T = b.innen().teil('springt', 0.76 + i * 0.03, 0.86 + i * 0.03, x, y); T.kreis(x, y - 2.4 * s, 2.7 * s, WU.laub); });
  // die Fahne vor dem Haupteingang
  const mast = b.teil('waechst', 0.82, 0.92, 2.4);
  mast.linie('M0,2.4V-34', '#6d6350', 1.7, { innen: false }); mast.kreis(0, -35, 1.6, WU.gold);
  const tuch = [b.u, b.o].map(o => o.appendChild(svgEl('g'))), felder = [];
  tuch[0].appendChild(svgEl('path')); felder.push([tuch[0].firstChild, 0, 1, 0, 1]);
  wuReihe(7, i => felder.push([tuch[1].appendChild(svgEl('path', { fill: i % 2 ? '#fbf8f0' : '#c0392f', stroke: 'none' })), 0, 1, i / 7, (i + 1) / 7]));
  felder.push([tuch[1].appendChild(svgEl('path', { fill: '#34508a', stroke: 'none' })), 0, 0.44, 0, 4 / 7], [tuch[1].appendChild(svgEl('path', { fill: 'none' })), 0, 1, 0, 1]);
  const sterne = tuch[1].appendChild(svgEl('path', { fill: 'none', stroke: '#fff', 'stroke-width': 1.1 }));
  b.immer((k, z) => {
    const hebt = lfSanft(lfTeil(k, 0.92, 1.1)), oben = -11 - 22 * hebt, an = lfTeil(k, 0.9, 0.94), W = 21, H = 12.6;
    const ort = (u, v) => [0.8 + W * u, oben + H * v + 1.7 * u * Math.sin(z * 11 - u * 5)];
    tuch.forEach(el => { el.setAttribute('display', an > 0 ? 'inline' : 'none'); el.setAttribute('opacity', an.toFixed(2)); });
    felder.forEach(([el, u0, u1, v0, v1]) => { const n = 6, r = v => wuReihe(n, (i, f) => ort(u0 + (u1 - u0) * f, v)); el.setAttribute('d', wuEcken(r(v0).concat(r(v1).reverse()))); });
    sterne.setAttribute('d', [[0.1, 0.12], [0.24, 0.12], [0.36, 0.12], [0.16, 0.29], [0.3, 0.29], [0.1, 0.46], [0.24, 0.46], [0.36, 0.46]].map(([u, v]) => { const [x, y] = ort(u, v); return `M${x.toFixed(2)},${y.toFixed(2)}h.01`; }).join(''));
  });
};
/* Der Kreml: Von beiden Seiten wächst die Ziegelmauer mit ihren Schwalbenschwänzen, der Erlöserturm, die bunten Kuppeln; der
   Zeiger läuft auf zwölf, und der rote Stern leuchtet. */
WUNDER_BAU.kreml = b => {
  const X = -11, stern = (x, y, r) => wuEcken(wuReihe(10, i => { const w = (-90 + 36 * i) * Math.PI / 180, q = i % 2 ? r * 0.42 : r; return [x + q * Math.cos(w), y + q * Math.sin(w)]; }));
  const schein = b.o.appendChild(svgEl('g', { stroke: 'none', fill: '#ff6a4d' }));
  schein.appendChild(svgEl('path', { d: wuReihe(10, i => { const w = i * Math.PI / 5, q = 0.12; return `M0,0L${(17 * Math.cos(w - q)).toFixed(1)},${(17 * Math.sin(w - q)).toFixed(1)}L${(17 * Math.cos(w + q)).toFixed(1)},${(17 * Math.sin(w + q)).toFixed(1)}Z`; }).join('') }));
  // die Basilius-Kathedrale hinter der Mauer
  const zwiebel = (x, y, w, von, farbe, streif) => {
    const T = b.teil('springt', von, von + 0.16, x, y);
    T.form(`M${x - w * 0.62},${y}C${x - w * 1.25},${y - w * 0.8} ${x - w * 0.95},${y - w * 1.7} ${x},${y - w * 2.7}C${x + w * 0.95},${y - w * 1.7} ${x + w * 1.25},${y - w * 0.8} ${x + w * 0.62},${y}Z`, farbe);
    T.linie([-0.42, 0.08, 0.55].map(u => `M${x + w * u * 1.1 - w * 0.3},${y - w * 0.2}Q${x + w * u},${y - w * 1.2} ${x + w * (u * 0.4 + 0.12)},${y - w * 2.1}`).join(''), streif, w * 0.26);
    const kreuz = b.teil('faellt', von + 0.14, von + 0.24, 6);
    kreuz.linie(`M${x},${y - w * 2.6}v-5.4m-1.8,2h3.6`, WU.goldDunkel, 1.5, { innen: false });
  };
  const trommel = (x, y, w, h, von) => { const T = b.teil('waechst', von, von + 0.14, y); T.kasten(x - w, y - h, 2 * w, h, '#c4604a'); T.kasten(x + w * 0.3, y - h, w * 0.7, h, WU.ziegelDunkel, { innen: true, strich: null }); T.form(`M${x - 1.2},${y - h * 0.3}v${-h * 0.28}a1.2,1.2 0 0 1 2.4,0v${h * 0.28}Z`, WU.dunkel, { innen: true, strich: null }); T.kasten(x - w - 1, y - h - 1, 2 * w + 2, 2.4, WU.marmor); };
  trommel(23, -4, 6, 30, 0.34); trommel(11, -4, 4.4, 21, 0.4); trommel(34, -4, 4.4, 19, 0.46);
  zwiebel(23, -34.6, 6.8, 0.5, '#3f77a8', '#f3e9d2'); zwiebel(11, -25.6, 5, 0.58, '#4d8f5e', '#f0c447'); zwiebel(34, -23.6, 5, 0.66, '#c94f3d', '#f3e9d2');
  // die Mauer, von außen zur Mitte
  [-1, 1].forEach(s => {
    const n = 5;
    wuReihe(n, i => {
      const x0 = s < 0 ? -40 + i * 5 : 40 - (i + 1) * 8.4, w = s < 0 ? 5 : 8.4, von = 0.04 + i * 0.05, T = b.teil('faellt', von, von + 0.11, 9);
      T.kasten(x0, -10, w, 15, WU.ziegel);
      T.linie(`M${x0},-6.4h${w}M${x0},-2.6h${w}M${x0},1.2h${w}M${x0 + w * 0.5},-10v3.6m${-w * 0.25},0v3.8m${w * 0.25},0v3.8`, WU.ziegelDunkel, 0.6);
      const zahn = (x, b2) => `M${x},-9.6v-4.6l${b2 / 2},1.8l${b2 / 2},-1.8v4.6Z`;
      T.form(zahn(x0 + w * 0.12, w * 0.32) + zahn(x0 + w * 0.6, w * 0.32), WU.ziegel, { dick: 0.7 });
    });
  });
  // der Erlöserturm
  const stock = (von, y, w, h) => { const T = b.teil('faellt', von, von + 0.12, 12); T.kasten(X - w, y - h, 2 * w, h, WU.ziegel); T.kasten(X + w * 0.36, y - h, w * 0.64, h, WU.ziegelDunkel, { innen: true, strich: null }); T.kasten(X - w - 1, y - h - 1.2, 2 * w + 2, 2.4, WU.marmor); return T; };
  const unten = stock(0.24, 5, 10.4, 17);
  unten.form(`M${X - 4.2},5v-7.4a4.2,4.2 0 0 1 8.4,0v7.4Z`, WU.dunkel, { innen: true }); unten.linie(`M${X - 5.6},5v-7.6a5.6,5.6 0 0 1 11.2,0v7.6`, WU.marmor, 1.2);
  const zwei = stock(0.34, -13, 9, 12);
  [-1, 1].forEach(s => zwei.form(`M${X + s * 7.6 - 1.4},-25.6L${X + s * 7.6},-32L${X + s * 7.6 + 1.4},-25.6Z`, WU.marmor));
  zwei.kreis(X, -19, 4.7, '#2c2a30', { innen: true, strich: WU.gold, dick: 1.3 });
  const zeiger = [zwei.linie(`M${X},-19V-22.4`, WU.gold, 1), zwei.linie(`M${X},-19V-21.2`, WU.gold, 1.3)];
  b.immer(k => { const f = lfSanft(lfTeil(k, 0.46, 1)); zeiger[0].setAttribute('transform', `rotate(${(1440 * f).toFixed(0)},${X},-19)`); zeiger[1].setAttribute('transform', `rotate(${(240 + 120 * f).toFixed(0)},${X},-19)`); });
  const drei = stock(0.46, -26, 5.6, 8);
  drei.form(wuReihe(2, i => `M${X - 3.8 + i * 4.4},-27.4v-3.6a1.6,1.6 0 0 1 3.2,0v3.6Z`).join(''), WU.dunkel, { innen: true, strich: null });
  const helm = b.teil('faellt', 0.6, 0.74, 14);
  helm.form(`M${X - 6.4},-35.4L${X},-56L${X + 6.4},-35.4Z`, '#5f9a7c'); helm.form(`M${X + 1.4},-35.4L${X},-56L${X + 6.4},-35.4Z`, '#457a60', { innen: true, strich: null });
  helm.linie(`M${X - 4.8},-40.4H${X + 4.8}M${X - 3.2},-45.6H${X + 3.2}`, WU.gold, 1);
  const rot = b.teil('springt', 0.82, 0.96, X, -59);
  const zacken = rot.form(stern(X, -60.6, 6.2), '#8e2b22', { strich: WU.gold, dick: 1 });
  b.immer((k, z) => {
    const an = lfTeil(k, 1, 1.06), hell = an * (0.75 + 0.25 * Math.sin(z * 14));
    zacken.setAttribute('fill', an > 0.5 ? '#f0402c' : '#8e2b22');
    schein.setAttribute('display', an > 0 ? 'inline' : 'none'); schein.setAttribute('opacity', (0.7 * hell).toFixed(2));
    schein.setAttribute('transform', `translate(${X},-60.6) rotate(${(z * 24).toFixed(1)}) scale(${(0.7 + 0.35 * hell).toFixed(3)})`);
  });
};
/* Die Freiheitsstatue: auf dem Sockel das eiserne Gerüst, dann Kupferplatte um Kupferplatte; die Fackel brennt, und von oben
   herab wird das Kupfer grün. */
WUNDER_BAU.freiheit = b => {
  b.teil('blendet', 0, 0.05).oval(0, 4, 39, 6, WU.wasser);
  b.wellen([[-30, 4, 4], [30, 4.4, 4]]);
  const insel = b.teil('waechst', 0.02, 0.1, 5);
  insel.form('M-27,5L-21,-1L-13,1L-9,-3H9L13,1L21,-1L27,5Z', '#cbbd9a');
  wuReihe(4, i => {
    const T = b.teil('faellt', 0.08 + i * 0.05, 0.18 + i * 0.05, 9), y0 = -2 - i * 4.8, w = [11, 10, 9.2, 8.4], q = w[i], r = w[i] - 0.9;
    T.form(wuEcken([[-q, y0], [q, y0], [r, y0 - 4.8], [-r, y0 - 4.8]]), i % 2 ? '#e8dcc0' : WU.stein); T.form(wuEcken([[q * 0.35, y0], [q, y0], [r, y0 - 4.8], [r * 0.35, y0 - 4.8]]), WU.steinDunkel, { innen: true, strich: null });
  });
  const loggia = b.teil('faellt', 0.28, 0.38, 9);
  loggia.kasten(-9.6, -23.6, 19.2, 2.8, '#f0e6cc'); loggia.form(wuReihe(3, i => `M${-5.4 + i * 4.2},-14v-4.6h2.4v4.6Z`).join(''), WU.dunkel, { innen: true, strich: null });
  // das Eisengerüst, das innen trägt
  const eisen = b.huelle(0.34, 0.56, -23, -66);
  eisen.linie('M-5,-23.6L-2.4,-50M5,-23.6L2.4,-50M-4.6,-29H4.6M-4,-35H4M-3.4,-41H3.4M-2.8,-47H2.8M-4.8,-24L4,-35M4.8,-24L-4,-35M-4,-35L3.4,-41M4,-35L-3.4,-41M-3.4,-41L2.8,-47M3.4,-41L-2.8,-47M-2.6,-48L-9.6,-62M0,-50V-55', '#5a5f66', 1.3, { innen: false });
  // die Gestalt, erst in Kupfer, dann in Grün – dieselbe Zeichnung
  const gestalt = (T, hell, dunkel) => {
    T.form('M-8.4,-23.4C-9.4,-32 -8.6,-41 -6.4,-47.4Q0,-50.6 6.2,-47.4C8.8,-41 9.6,-32 8.4,-23.4Q0,-21.6 -8.4,-23.4Z', hell);
    T.form('M3,-22.6C4.4,-32 4,-41 2.4,-49.2Q4.6,-48.6 6.2,-47.4C8.8,-41 9.6,-32 8.4,-23.4Q6,-22.8 3,-22.6Z', dunkel, { innen: true, strich: null });
    T.linie('M-5.6,-23.4Q-6.4,-32 -4.4,-40M-2.4,-22.8Q-2.6,-31 -0.6,-37M1,-22.8Q1.4,-29 1.4,-34M4.8,-23Q5.8,-30 4.8,-36M-6.4,-44Q0,-36 7,-41.6M-7.2,-40Q-1,-32 7.8,-37', dunkel, 1);
    T.form('M-5.8,-47C-8,-52 -9.6,-56.4 -11.4,-60.6L-8.4,-62C-6.4,-57.6 -3.8,-53 -1,-49.4Z', hell);
    T.form('M5.6,-46.6C9,-45.6 10.8,-42 10.4,-37.8L4.4,-35.6L3.6,-38.4L7,-40Q6.8,-42 4.6,-43Z', hell);
    T.form('M8,-47.4L13.4,-46.4L11.8,-36.6L6.4,-37.6Z', dunkel);
    T.kasten(-1.6, -51, 3.4, 3.4, hell); T.oval(0.2, -53.6, 3.3, 3.9, hell);
    T.form('M-3.4,-54.4Q-3.6,-58.6 0.2,-58.8Q4,-58.6 3.8,-54.4Q0.2,-56.6 -3.4,-54.4Z', dunkel, { innen: true, dick: 0.6 });
    T.linie('M-1.2,-53.6H-1M1.4,-53.6H1.6', WU_TINTE, 0.8);
    T.form('M-12.6,-60.6L-7.6,-62.6L-8.4,-66H-13.4Z', dunkel);
  };
  gestalt(b.huelle(0.5, 0.9, -21, -67), '#d08a4c', '#a5642f');
  const krone = b.teil('springt', 0.88, 0.98, 0.2, -56), strahl = (farbe, T) => T.form(wuReihe(7, i => { const w = (-164 + i * 24.6) * Math.PI / 180, x = 0.2, y = -56; return `M${(x + 3.2 * Math.cos(w - 0.16)).toFixed(1)},${(y + 3 * Math.sin(w - 0.16)).toFixed(1)}L${(x + 9.4 * Math.cos(w)).toFixed(1)},${(y + 9 * Math.sin(w)).toFixed(1)}L${(x + 3.2 * Math.cos(w + 0.16)).toFixed(1)},${(y + 3 * Math.sin(w + 0.16)).toFixed(1)}Z`; }).join(''), farbe, { dick: 0.6 });
  strahl('#d08a4c', krone);
  const gruen = b.innen().huelle(1.02, 1.24, -68, -20);
  gestalt(gruen, '#8cc3a9', '#5d957f'); strahl('#8cc3a9', gruen);
  b.flamme(-11, -66, 0.96, 0.6);
};
