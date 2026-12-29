// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* js/ui/vorschau.js – Vorschau einer Technologie (v120, Anweisung des Autors): Wer am Rechner auf eine
   Technologie zeigt oder sie auf dem iPad gedrückt hält, sieht ihre Animation und dazu den Erklärungstext
   des Ersten Spiels – in jeder Partie und für jede Technologie, auch für erforschte und noch gesperrte.
   Rückfrage beim Autor: der Text steht nur hier, das Popup nach dem Forschen bleibt, wie es ist.
   Überall, wo eine Technologie steht: die Karten des Bogens (auch in Legephase und Fähigkeitswahl), die Wahl
   einer kostenlosen, die Zeilen unter „Fähigkeiten" – was dafür in Frage kommt, trägt data-tk.
   · Gezeigt wird der Schritt von „ohne sie" zu „mit ihr" für das eigene Reich, gerechnet wie das Spiel:
     bei einer erforschten also, was sie bringt. Ohne das Ereignis der Runde – es legte sonst etwa den Wald
     lahm, und Mathematik brächte nichts.
   · Animation und Text sind dieselben wie sonst (forschBuehne, lehrTechText), Rad und Eisenbahn mit dem
     Beispiel des Ersten Spiels. Sie läuft in Schleife; bei „Animationen: Keine" und reduzierter Bewegung
     steht das Ergebnis.
   · Maus: nach kurzem Zeigen, weg beim Verlassen, Klicken und Rollen. Nach dem Klick bleibt es still, bis
     die Maus die Karte verlassen hat – sonst läge die Vorschau über dem, was der Klick zeigt.
   · Finger und Stift: gehalten, solange sie liegen; das Loslassen danach drückt nichts.
   Teil der Oberfläche; alle Skripte teilen einen globalen Gültigkeitsbereich, die Reihenfolge steht in
   index.html (die einzige Liste). */
const VS_ZEIGEN_MS = 180;           // Maus: so lange ruht sie, bevor die Vorschau kommt
const VS_LUECKE_MS = 90;            // … und so lange darf sie zwischen zwei Karten unterwegs sein
const VS_HALTEN_MS = 380;           // Finger: ab hier ist es Halten, nicht Tippen
const VS_WEG_PX = 10;               // so weit darf er dabei rutschen
const VS_PAUSE_MS = 1200;           // zwischen zwei Durchläufen der Animation
/* ziel: das Element, dessen Vorschau offen ist oder gleich kommt · an, ab: Zeitgeber fürs Öffnen und Schließen ·
   finger: wo er aufliegt · still: was gerade angeklickt wurde und wo · schluck: wann ein Halten endete */
const vs = { ziel: null, offen: false, an: 0, ab: 0, lauf: null, finger: null, still: null, schluck: 0 };

const vsZiel = n => n && n.closest ? n.closest('[data-tk]') : null;
// Der Stand ohne und der mit der Technologie – der dauerhafte Wert, wie baseIncome ihn rechnet (js/engine.js)
function vsStaende(S2, pi, k) {
  const ohne = Object.assign({}, S2.players[pi].techs); delete ohne[k];
  const stand = techs => Object.assign({}, S2, {
    evMuted: true, players: S2.players.map((p, i) => i === pi ? Object.assign({}, p, { techs, doubleIncome: null }) : p),
  });
  return [stand(ohne), stand(Object.assign({}, ohne, { [k]: true }))];
}
function vsZeigen(ziel) {
  const k = ziel.dataset.tk, t = k === 'singularitaet' ? SINGULARITY : TECH_BY_KEY[k];
  const fremd = ziel.closest('.bogen') && bogenVon, von = fremd || { S, pi: S && S.cur };
  if (!t || !von.S || !ziel.isConnected) return vsWeg();
  clearTimeout(vs.an); clearTimeout(vs.ab);
  vs.ziel = ziel; vs.offen = true;
  const [A, B] = vsStaende(von.S, von.pi, k), civ = civOf(B.players[von.pi]);
  const box = $('tinfo'), buehne = box.querySelector('.fpop-buehne'), ruhig = forschStill() || prefs.anim === 'aus';
  box.querySelector('.fpop-name').innerHTML = `<i style="background:${civ.color}"></i>${esc(t.n)}`;
  box.querySelector('.tinfo-text').innerHTML = lehrTechText(k, A, B, von.pi);
  box.dataset.vorschau = k;
  box.classList.toggle('still', ruhig);
  const bild = () => {
    vsBildAus();
    const lauf = vs.lauf = { timer: [], raf: 0 }, { dauer } = forschTakt(box);
    box.classList.remove('los');
    if (k === 'rad' || k === 'eisenbahn') lehrBildStrasse(buehne, k === 'eisenbahn', civ);
    else forschBuehne(box, buehne, von.pi, k, A, B, lauf, ruhig, { fremd: !!fremd });
    box.hidden = false;
    void box.offsetWidth;                  // Startwerte stehen, erst dann beginnen die Übergänge
    box.classList.add('los');
    if (!ruhig) lauf.timer.push(setTimeout(bild, dauer + VS_PAUSE_MS));
  };
  bild();
  vsOrt(box, ziel);
}
function vsBildAus() {
  const lauf = vs.lauf;
  if (!lauf) return;
  lauf.aus = true;
  lauf.timer.forEach(clearTimeout);
  cancelAnimationFrame(lauf.raf);
  vs.lauf = null;
}
function vsWeg() {
  clearTimeout(vs.an); clearTimeout(vs.ab);
  vs.ziel = null;
  if (!vs.offen) return;
  vs.offen = false;
  vsBildAus();
  $('tinfo').hidden = true;
}
/* Neben die Karte: rechts, sonst links, sonst (auf schmalen Schirmen) darüber oder darunter, immer ganz im
   Bild – und unter der Kopfzeile, solange der Bogen sie frei lässt (v124) und die Höhe reicht. Gemessen wird
   gegen die Fläche der Vorschau selbst: so stimmt es auch im gedrehten Hochformat (html.turn – dort ist
   „oben" rechts) und mit dem Maßstab großer Bildschirme (--ui). */
function vsOrt(box, ziel) {
  const karte = box.querySelector('.fpop-karte'), V = box.getBoundingClientRect(), r = ziel.getBoundingClientRect();
  const quer = turning(), W = box.offsetWidth, H = box.offsetHeight, f = W ? (quer ? V.height : V.width) / W : 1;
  const x = (quer ? r.top - V.top : r.left - V.left) / f, y = (quer ? V.right - r.right : r.top - V.top) / f;
  const b = (quer ? r.height : r.width) / f, h = (quer ? r.width : r.height) / f;
  const kb = karte.offsetWidth, kh = karte.offsetHeight, luft = 12, rand = 8;
  const zwischen = (n, max) => Math.max(rand, Math.min(n, max - rand));
  let links = x + b + luft, oben = y + h / 2 - kh / 2;
  if (links + kb > W - rand) links = x - luft - kb;
  if (links < rand) {
    links = x + b / 2 - kb / 2;
    oben = y - luft - kh >= rand ? y - luft - kh : y + h + luft;
  }
  karte.style.left = Math.round(zwischen(links, W - kb)) + 'px';
  const kopf = bogenOffen() ? Math.min($('overlay').offsetTop, H - 2 * rand - kh) : 0;
  karte.style.top = Math.round(Math.max(zwischen(oben, H - kh), kopf + rand)) + 'px';
}
function vsInit() {
  const auf = (name, fn, opt) => document.addEventListener(name, fn, opt);
  const kommt = (ziel, ms) => { clearTimeout(vs.an); clearTimeout(vs.ab); vs.ziel = ziel; vs.an = setTimeout(() => vsZeigen(ziel), ms); };
  const weit = (e, von, px) => Math.hypot(e.clientX - von.x, e.clientY - von.y) > px;
  // Maus: Zeigen. Von Karte zu Karte wechselt die Vorschau gleich, die Lücke dazwischen zählt nicht.
  auf('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    const ziel = vsZiel(e.target);
    if (vs.still && (!weit(e, vs.still, 4) || (ziel && ziel.dataset.tk === vs.still.k))) return;
    vs.still = null;
    if (!ziel) { clearTimeout(vs.an); clearTimeout(vs.ab); vs.ab = setTimeout(vsWeg, VS_LUECKE_MS); }
    else if (ziel === vs.ziel && vs.offen) clearTimeout(vs.ab);
    else kommt(ziel, vs.offen ? 0 : VS_ZEIGEN_MS);
  });
  auf('pointerout', e => { if (e.pointerType === 'mouse' && !e.relatedTarget) vsWeg(); });      // aus dem Fenster
  auf('pointerdown', e => {
    const ziel = vsZiel(e.target), erster = !vs.finger;
    vs.schluck = 0;
    if (e.pointerType === 'mouse') {
      if (!ziel || !e.target.closest('button')) return;      // was sich nicht drücken lässt, behält seine Vorschau
      vs.still = { k: ziel.dataset.tk, x: e.clientX, y: e.clientY };
      return vsWeg();
    }
    vsWeg();
    vs.finger = null;
    if (ziel && erster) { vs.finger = { x: e.clientX, y: e.clientY }; kommt(ziel, VS_HALTEN_MS); }
  }, true);
  auf('pointermove', e => { if (vs.finger && !vs.offen && weit(e, vs.finger, VS_WEG_PX)) { vs.finger = null; vsWeg(); } });
  const los = () => {
    if (!vs.finger) return;
    if (vs.offen) vs.schluck = Date.now();
    vs.finger = null;
    vsWeg();
  };
  auf('pointerup', los, true);
  auf('pointercancel', los, true);
  // Nach dem Halten drückt das Loslassen nichts; solange gehalten wird, rollt nichts, und kein Menü geht auf
  auf('click', e => {
    if (Date.now() - vs.schluck < 600) { e.stopPropagation(); e.preventDefault(); }
    vs.schluck = 0;
  }, true);
  auf('touchmove', e => { if (vs.finger && vs.offen && e.cancelable) e.preventDefault(); }, { passive: false });
  auf('contextmenu', e => { if (vsZiel(e.target) && (vs.finger || vs.schluck)) e.preventDefault(); });
  auf('scroll', () => { if (!vs.finger) vsWeg(); }, true);
  window.addEventListener('blur', vsWeg);
}
