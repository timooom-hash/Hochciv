// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* js/ui/sheets.js – Blätter der Leiste: Technologien, Macht, Fähigkeiten, Protokoll.
   Teil der Oberfläche; alle Skripte teilen einen globalen Gültigkeitsbereich, die
   Reihenfolge steht in index.html (die einzige Liste). */
/* ------------------------------------------------------------------ Technologien */
/* Der Technologiebogen selbst: vier Felder × vier Zeitalter und darunter die
   Singularität. Zweimal gebraucht – im Spiel mit Knöpfen (techModal) und in der
   Legephase als reine Ansicht (placeTechView). `opts.plain` lässt die Kostenampel
   (bezahlbar / zu teuer) weg und macht jede Karte unantastbar: vor dem ersten Zug gibt
   es noch nichts zu kaufen, und eine Karte, die sich drücken ließe, aber nichts tut,
   wäre schlimmer als gar keine.
   Seit v120 (Anweisung des Autors) sind die Technologien Karten, alle gleich groß:
   EIN Raster für alle Zeitalter, jede Zeile gleich hoch (1fr – die höchste Karte gibt das Maß vor). Die
   Zeile kommt aus den Kosten: gleich teure Technologien liegen nebeneinander, wo ein Feld zu diesem Preis
   keine hat, bleibt die Lücke. Nur eine Zeile, zu der es in keinem Feld etwas gibt, entfällt (Erstes
   Spiel, Kapitel 1). Der Preis einer Karte hat fünf Stufen je Zeitalter – im Marathon das Vielfache
   davon, im alten Techtree die alten Kosten.
   Zustände: erforscht · erforschbar, bezahlbar · erforschbar, zu teuer · nicht verfügbar. Davon seit v120
   zwei: das Zeitalter ist noch zu (blasse Karte), oder es ist ausgewürfelt und diese kam nicht (`aus`,
   durchgestrichen) – genau das zeigt das Aufdecken eines neuen Zeitalters (bogenAufdecken). */
const techStufe = (S, t) => (S && S.oldTree && OLD_TECH_COSTS[t.k] != null ? OLD_TECH_COSTS[t.k] : t.c) - 5 * t.age;
const techZustand = (S, p, t, can, plain) => has(p, t.k) ? 'owned'
  : p.avail[t.k] ? (plain ? 'avail' : can ? 'avail afford' : 'avail costly')
    : 'locked' + (ageRolled(p, t.f, t.age) ? ' aus' : '');
// Was auf einer Karte steht: Name, in der Ecke Preis oder Stufe, darunter der Text – Technologien wie Weltwunder
const karteInnen = (name, ecke, text) =>
  `<span class="kopf"><b>${name}</b>${ecke === '' ? '' : `<span class="c">${ecke}</span>`}</span><span class="eff">${text}</span>`;
/* Eine Karte. Der Rahmen darum (`.tk`, data-tk) nimmt Zeigen und Halten für die Vorschau an
   (js/ui/vorschau.js) – ein gesperrter Knopf selbst meldet beides nicht überall. */
function techKarte(k, state, kosten, name, eff, marken, knopf, stil) {
  return `<div class="tk" data-tk="${k}"${stil ? ` style="${stil}"` : ''}><button class="tech ${state}" ${knopf || 'disabled'}>` +
    karteInnen(name, kosten, eff) + (marken || '') + '</button></div>';
}
function techBoardHTML(S, pi, opts) {
  const plain = !!(opts || {}).plain, p = S.players[pi];
  // Erstes Spiel (v117): in Stufe 1 und 2 zwei, in Stufe 3 drei Felder (felderVon)
  const felder = felderVon(S), zeilen = [];
  let karten = '';
  for (let a = 0; a < 4; a++) {
    zeilen.push('auto');
    karten += `<div class="age-label" style="grid-row:${zeilen.length}">${AGES[a]}</div>`;
    const da = felder.map((_, f) => techsIn(f, a, S));
    const stufen = [1, 2, 3, 4, 5].filter(n => da.some(list => list.some(t => techStufe(S, t) === n)));
    const erste = zeilen.length;
    stufen.forEach(() => zeilen.push('1fr'));
    da.forEach((list, f) => list.forEach(t => {
      const owned = has(p, t.k), avail = p.avail[t.k] && !owned;
      const cost = techCost(S, pi, t);
      const can = !plain && avail && available(S, pi, 'sci') >= cost;
      // Sklaverei wird mit der ersten Technologie der Moderne obsolet – im Bogen sichtbar.
      const dead = t.k === 'sklaverei' && owned && !slaveryUsable(p);
      const eff = dead ? T('obsolet – seit der Moderne nicht mehr nutzbar') : techEffect(t, S);
      karten += techKarte(t.k, techZustand(S, p, t, can, plain) + (dead ? ' obsolete' : ''),
        owned ? '✓' : avail && !plain ? costText({ sci: cost }, String(cost)) : cost, t.n, eff,
        ownerMarks(S, t.k, pi), can ? `data-tech="${t.k}"` : '',
        `grid-area:${erste + stufen.indexOf(techStufe(S, t)) + 1}/${f + 1}`);
    }));
  }
  // in Kapitel 2 und 3 des Ersten Spiels gibt es keinen Forschungssieg, also auch keine Singularität (v120)
  if (forschungssiegAn(S)) {
    const sing = singularityReady(p, S), sc = techCost(S, pi, SINGULARITY);
    const singCan = !plain && sing && available(S, pi, 'sci') >= sc && !p.techs.singularitaet;
    const singState = p.techs.singularitaet ? 'owned'
      : sing ? (plain ? 'avail' : singCan ? 'avail afford' : 'avail costly') : 'locked';
    zeilen.push('auto', '1fr');
    karten += `<div class="age-label leer" style="grid-row:${zeilen.length - 1}"></div>` +
      techKarte('singularitaet', singState, sing && !plain && !p.techs.singularitaet ? costText({ sci: sc }, String(sc)) : sc,
        SINGULARITY.n, SINGULARITY.e, '', singCan ? 'data-tech="singularitaet"' : '', `grid-area:${zeilen.length}/1/auto/-1`);
  }
  return `<div class="bogen" style="--felder:${felder.length}"><div class="techkopf">${felder.map(f => `<h4>${f}</h4>`).join('')}</div>` +
    `<div class="techgrid" style="grid-template-rows:${zeilen.join(' ')}">${karten}</div></div>`;
}
/* Fenster mit dem Bogen, so breit, wie seine Felder brauchen (Klasse `tisch`, css/style.css).
   `von` { S, pi }: wessen Bogen es ist, wo es die Partie noch nicht gibt (Legephase, Fähigkeitswahl) – für die
   Vorschau (js/ui/vorschau.js); sonst das Reich am Zug. Dessen Bogen beginnt unter der Kopfzeile (Klasse `unter`,
   v124, Anweisung des Autors): Bevölkerung, Vorrat und Macht bleiben sichtbar, und ihre Knöpfe gehen weiter (boot.js). */
let bogenVon = null;
function bogenFenster(titel, html, von) {
  modal(titel, html);
  bogenVon = von || null;
  $('overlay').classList.add('wide', 'tisch');
  $('overlay').classList.toggle('unter', !von);
  $('overlay').style.setProperty('--felder', $('ov-body').querySelector('.bogen').style.getPropertyValue('--felder'));
}
// Ist der Technologiebogen der laufenden Partie offen?
const bogenOffen = () => $('overlay').classList.contains('show') && $('overlay').classList.contains('unter');
function techModal() {
  endFoundMode();
  const pi = S.cur;
  /* Freie Forschung, Rückschau und Kopieren (Spionage, Kundschafterei, Internet) standen bis
     v86 hier unter dem Bogen – seit v87 leben sie unter „Fähigkeiten" (abilSheet), mit der
     Zahl an der Leiste, wenn etwas davon gratis offen ist. */
  const layout = `<div class="tech-layout">
    <aside class="tech-aside">${yieldOverview(S, pi)}</aside>
    <div class="tech-main">${techBoardHTML(S, pi)}</div>
  </div>`;
  // Der Titel ist, was sich ausgeben lässt – mit den Münzen, die einspringen, also mehr als in der Kopfzeile (v122);
  // der englische Wortlaut kommt vom Autor (v123)
  bogenFenster(T('%s Wissenschaft insgesamt', available(S, pi, 'sci')), layout);
  $('ov-body').scrollTop = ui.bogenY || 0;
  $('ov-body').querySelectorAll('[data-tech]').forEach(b => b.onclick = () => {
    const e = mitForschung(S.cur, () => doResearch(S, S.cur, b.dataset.tech));   // v116: das Popup
    if (e) return toast(e);
    redraw(); if (S.over) { closeModal(); gameOver(); } else if (!futterZuerst()) techModal();
  });
  bogenAufdecken(pi);
}
/* Ein neues Zeitalter aufdecken (v120, Anweisung des Autors): Die erste Technologie eines Zeitalters würfelt
   in ihrem Feld das nächste aus. Seine Karten liegen dann noch einen Moment so blass da wie vorher und
   drehen sich eine nach der anderen um – verfügbar oder nicht. Gezeigt wird, was seit dem letzten Blick auf
   den Bogen dazugekommen ist (ui.bogen: je Reich die gesehenen Zeitalter, Stand zu Zugbeginn von
   bogenMerken); wer ein Zeitalter über „Fähigkeiten" oder ein Wunder öffnet, sieht es also beim nächsten
   Öffnen des Bogens. Nach dem Popup einer Forschung (forschDanach), im Takt von „Animationen"; bei „Keine",
   reduzierter Bewegung und auf dem Analysebrett steht gleich das Ergebnis. Bis es umgedreht ist, lässt sich
   eine Karte nicht drücken. */
const bogenAlter = p => Object.keys(p.rolled || {}).filter(k => p.rolled[k]);
function bogenMerken(pi) {
  const B = ui.bogen || (ui.bogen = {});
  if (!B[pi]) B[pi] = new Set(bogenAlter(S.players[pi]));
  return B[pi];
}
function bogenAufdecken(pi) {
  const gesehen = bogenMerken(pi), neu = bogenAlter(S.players[pi]).filter(k => !gesehen.has(k));
  neu.forEach(k => gesehen.add(k));
  if (!neu.length || !forschAn() || forschStill()) return;
  const karten = [...$('ov-body').querySelectorAll('.tk')].filter(el => {
    const t = TECH_BY_KEY[el.dataset.tk];
    return t && neu.includes(rolledKey(t.f, t.age)) && !has(S.players[pi], t.k);
  }).sort((x, y) => TECH_BY_KEY[x.dataset.tk].c - TECH_BY_KEY[y.dataset.tk].c);
  if (!karten.length) return;
  // Bis dahin sieht jede Karte aus wie vorher, auch ihr Preis: mit Münzen dazu steht er nur auf einer erforschbaren (costText)
  const danach = karten.map(el => {
    const karte = el.firstElementChild, preis = karte.querySelector('.c'), neu = [karte.className, preis.innerHTML];
    el.classList.add('zu');
    karte.className = 'tech locked'; preis.textContent = techCost(S, pi, TECH_BY_KEY[el.dataset.tk]);
    return neu;
  });
  const drehen = Math.round(forschDauer() * 0.24), abstand = Math.round(drehen * 0.55);
  forschDanach(() => {
    if (!karten[0].isConnected) return;                    // das Fenster ist schon wieder zu oder neu
    const warte = bogenZeigen(karten);
    karten.forEach((el, i) => setTimeout(() => {
      el.style.setProperty('--drehen', drehen + 'ms');
      el.classList.add('dreht');
      // auf der Kante, wo man die Karte nicht sieht, wechselt ihr Zustand
      setTimeout(() => {
        const karte = el.firstElementChild;
        [karte.className, karte.querySelector('.c').innerHTML] = danach[i];
        el.classList.add('offen');
      }, drehen / 2);
      setTimeout(() => el.classList.remove('zu', 'dreht', 'offen'), drehen * 2);
    }, warte + i * abstand));
  });
}
// Die Karten ins Bild rollen, falls sie nicht ganz zu sehen sind – gibt zurück, wie lange das dauert
function bogenZeigen(karten) {
  const box = $('ov-body'), rahmen = box.getBoundingClientRect(), quer = turning();
  const von = el => { const r = el.getBoundingClientRect(); return quer ? [rahmen.right - r.right, rahmen.right - r.left] : [r.top - rahmen.top, r.bottom - rahmen.top]; };
  const hoehe = quer ? rahmen.width : rahmen.height, kopf = 40;
  const oben = Math.min(...karten.map(el => von(el)[0])), unten = Math.max(...karten.map(el => von(el)[1]));
  if (oben >= kopf && unten <= hoehe) return 0;
  const f = box.offsetHeight ? hoehe / box.offsetHeight : 1;      // Maßstab großer Bildschirme (--ui)
  const um = (unten - oben + kopf > hoehe ? oben - kopf : unten > hoehe ? unten - hoehe + 12 : oben - kopf) / f;
  if (box.scrollBy) box.scrollBy({ top: um, behavior: 'smooth' });
  return 380;
}
function powerSheet() {
  endFoundMode();
  // payOpts, nicht die nackte Münzprüfung: im Bürgerkrieg zählt auch Nahrung mit.
  const pi = S.cur, price = powerPrice(S, pi);
  const maxN = Math.floor(available(S, pi, 'coins', payOpts(S, pi)) / price);
  /* Das Blatt zeigt die Entscheidung (v102): die Macht jetzt und die Käufe – was nicht bezahlbar
     ist, ist gesperrt. Kurs, Halbierung zu Zugbeginn und was die Ringe der Machtansicht
     bedeuten (v75: solange dieses Blatt offen ist, tragen Städte und Armeen Ringe), stehen in
     den Regeln; den Kurs nennt ohnehin jeder Knopf. */
  let h = `<h3 class="sheet-head">${T('Macht')}<span class="sheet-now">${P(S).power} ⚔︎</span></h3>`;
  [1, 5, maxN].forEach((n, i) => {
    if (n <= 0 || (i === 2 && maxN <= 5)) return;
    h += `<button class="opt" data-n="${n}" data-label="+${n} Macht"${n > maxN ? ' disabled' : ''}><span>${T('+%s Macht', n)}</span>
      <span class="cost">${costText({ coins: n * price }, n * price + yIcon(2), payOpts(S, pi))}</span></button>`;
  });
  sheet(h, { power: true, neu: powerSheet });
  if (!ui.powerView) { ui.powerView = true; redraw(); }
  $('sheet-body').querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
    if (!lehrDarf('macht')) return;     // Erstes Spiel, Stufe 3 (v117): Macht ohne Armee einmal abgelehnt
    const e = buyPower(S, S.cur, +b.dataset.n);
    if (e) toast(e);
    redraw(); powerSheet();             // die Ringe zeigen gleich den neuen Machtwert
  });
}
/* ------------------------------------------------------------------ Fähigkeiten (v87)
   Wunsch des Autors: ein Ort für die besonderen Fähigkeiten und alles, was über eine
   einzelne Stadt hinausgeht – in der Leiste an der Stelle des früheren Umschalters
   „Erträge" (der zeigte dasselbe wie der Gründungsmodus).
   · die eigene Zivilisationsfähigkeit (im Marathon beide) mit Wirkung; die aktiven zum
     Auslösen: Freie Forschung und Rückschau – bis v86 unten im Technologiebogen,
   · Wachsen in allen Städten: kostenlos (Dampfmaschine, bis v114 Verbundwerkstoffe) und bezahlt, mit dem, was
     tatsächlich abgeht – die Abkürzung, damit man nicht jede Stadt einzeln antippt,
   · Sklaverei in allen Städten, solange sie nicht obsolet ist,
   · kostenlose Technologien aus Wundern (Bibliothek, Oxford, Raumfahrt): das Fenster dazu
     geht weiter von selbst auf, hier bleiben sie greifbar, wenn man es geschlossen hat,
   · Kopieren: Spionage, Kundschafterei, Internet – bis v86 im Technologiebogen.
   Die Zahl an der Leiste zählt die ARTEN kostenloser Aktionen, die gerade gehen
   (freeActions); dieselben Knöpfe sind im Blatt hervorgehoben (.opt.free). Entschieden
   wird alles in der Regelmaschine (freeTechOptions, backPickOptions, growAllPlan,
   sacrificeError, copyableTechs …) – das Blatt ordnet und formatiert nur.
   `oben`: aus der Leiste geöffnet, also von oben; nach einer Aktion bleibt die Stelle. */
function abilSheet(oben) {
  if (!S || S.over || isAuto(P(S))) return;
  endFoundMode();
  const pi = S.cur, p = P(S);
  const rows = [], handlers = [];
  // label = deutscher Schlüssel (data-label, wie btn in openTile), titel = was dasteht; `tk`: die Technologie,
  // um die es geht – für die Vorschau beim Zeigen und Halten (v120)
  const knopf = (label, act, titel, sub, cost, fn, off, frei, tk) => {
    const id = 'f' + (handlers.length + 1) + Math.random().toString(36).slice(2, 6);
    rows.push(`<button class="opt${frei ? ' free' : ''}" id="${id}" data-label="${label}" data-act="${act}"${tk ? ` data-tk="${tk}"` : ''} ${off ? 'disabled' : ''}>` +
      `<span>${titel}${sub ? `<small>${sub}</small>` : ''}</span><span class="cost">${cost || ''}</span></button>`);
    handlers.push([id, fn]);
  };
  // Ein Kopierweg als Preisknopf in der Zeile einer Technologie (v105): gratis ist hervorgehoben
  const weg = (act, w, fn) => {
    const id = 'f' + (handlers.length + 1) + Math.random().toString(36).slice(2, 6);
    const name = esc(TECH_BY_KEY[w.k].n), frei = !w.coins;
    const preis = frei ? T('gratis') : costText({ coins: w.coins }, w.coins + yIcon(2));
    handlers.push([id, fn]);
    return `<button class="way${frei ? ' free' : ''}" id="${id}" data-label="${frei ? 'Gratis kopieren' : 'Kopieren'}" ` +
      `data-act="${act}" title="${name}" aria-label="${name}: ${frei ? preis : T('%s Münzen', w.coins)}" ${available(S, pi, 'coins') < w.coins ? 'disabled' : ''}>` +
      `${preis}</button>`;
  };
  const kopf = t => rows.push(`<h4 class="abil-h">${t}</h4>`);
  const notiz = t => rows.push(`<p class="sub abil-note">${t}</p>`);
  // Einzelne Wahl (Technologie, Kopie): Fehler melden, sonst neu zeichnen – auch das Ende
  // der Partie (Oxford kann die Singularität bringen)
  const tu = fn => () => {
    const e = mitForschung(pi, fn);       // v116: bringt es eine Technologie, das Popup
    if (e) return toast(e);
    redraw();
    if (S.over) { closeSheet(); return gameOver(); }
    if (futterZuerst()) return;           // v120: mit Gentechnik oder Massenmedien erst ein Defizit decken
    abilSheet();
  };
  // Sammelaktion: dazu ein Satz, wie viele Städte es waren – leer, wenn er nichts sagt, was man nicht sieht (v122)
  const alle = (fn, satz) => () => {
    const r = fn();
    redraw();
    const text = r.done ? satz(r) : commonReason(r.why) || T('Nicht möglich.');
    if (text) toast(text);
    abilSheet();
    bwBlattWeg();                         // die Peitschen (v125) sollen nicht hinter dem Blatt knallen
  };
  const gewachsen = x => x.done === x.of ? '' : T('Gewachsen: %s von %s Städten.', x.done, x.of);
  const staedte = n => n === 1 ? T('1 Stadt') : T('%s Städte', n);
  // Unterzeile einer Sammelaktion: alle, ein Teil (samt häufigstem Grund für den Rest) oder keine
  const sammelSub = (r, zusatz) => {
    const grund = commonReason(r.why);
    if (!r.of) return T('Keine Stadt.');
    if (!r.done) return grund || '';
    return (r.done === r.of ? staedte(r.done) : T('%s von %s Städten', r.done, r.of)) +
      (zusatz ? ' · ' + zusatz : '') + (r.done < r.of && grund ? ' · ' + T('übrige: %s', grund) : '');
  };
  const techSub = t => t.k === 'singularitaet' ? esc(SINGULARITY.e) : esc(techEffect(t, S));

  /* 1 Zivilisationsfähigkeit(en). Doppelt gedraftet wirkt eine nur einfach – steht also auch
     nur einmal da. */
  const gesehen = new Set();
  const abils = abilInfos(p).filter(a => !gesehen.has(a.id) && gesehen.add(a.id));
  /* Die Karte der Fähigkeit trägt ihren Stand (v102): bei der Freien Forschung je kostenloser
     Forschung ein Punkt, gefüllt solange offen – statt Überschrift und Satz. Kostenlose
     Knöpfe tragen kein „gratis": sie sind als kostenlos hervorgehoben (.opt.free). Die Punkte
     zeichnet pips (base.js) – dieselben stehen seit v103 am Knopf „Feld beanspruchen". */
  abils.forEach(a => {
    const china = a.civ === 'china' && a.k === 'basis';        // Mandat des Himmels (v111): ein Punkt
    const stand = a.k === 'gratistech' ? pips(freeTechsLeft(p), FREE_TECH_USES)
      : china ? pips(p.incomeNowUsed == null ? 1 : 0, 1) : '';
    rows.push(`<div class="abil-card"><b>${esc(a.n)}${stand}</b><small>${esc(abilEffect(a, S))}</small></div>`);
    if (a.k === 'gratistech') {
      // seit v101 zweimal je Partie, höchstens einmal je Runde – alles Erforschbare samt Singularität
      const ft = freeTechOptions(S, pi), rest = freeTechsLeft(p);
      if (rest) {
        ft.forEach(t => knopf('Freie Forschung', 'forschung:' + t.k, esc(t.n), techSub(t), '',
          tu(() => useFreeTech(S, pi, t.k)), false, true, t.k));
        if (!ft.length) notiz(p.freeTechUsed === S.round ? T('Diese Runde schon genutzt.')
          : evActive(S, pi, 'dunkles_zeitalter') ? T('Dunkles Zeitalter: Diese Runde kann nicht geforscht werden.')
            : T('Gerade ist keine passende Technologie verfügbar.'));
      }
    }
    if (a.k === 'rueckschau') {
      const bp = backPickOptions(S, pi);
      if (bp.length) {
        notiz(T('Rückschau: eine Technologie aus %s, früheres Zeitalter, kostenlos', FIELDS[backPick(p, S).f]));
        bp.forEach(t => knopf('Rückschau', 'rueckschau:' + t.k, esc(t.n), techSub(t), '',
          tu(() => useBackPick(S, pi, t.k)), false, true, t.k));
      } else notiz(T('Gerade nichts offen. Jede Technologie ab dem Mittelalter, die du erforschst, bringt hier eine kostenlose aus einem früheren Zeitalter desselben Feldes – nur im selben Zug.'));
    }
    // China „Mandat des Himmels" (v111): einmal je Partie das Einkommen sofort, zusätzlich
    if (china) {
      const offen = p.incomeNowUsed == null, y = income(S, pi);
      knopf('Einkommen sofort einsammeln', 'einkommen', T('Einkommen sofort einsammeln'),
        offen ? T('einmal je Partie, zusätzlich zum Einkommen zu Zugbeginn') : T('In Runde %s eingesammelt.', p.incomeNowUsed),
        offen ? [y.sci, y.food, y.coins].map((n, i) => '+' + Math.max(0, n) + yIcon(i)).join(' ') : '—',
        tu(() => collectIncomeNow(S, pi)), !offen, true);
    }
  });

  /* 2 Wachstum in allen Städten – kostenlos (Dampfmaschine, bis v114 Verbundwerkstoffe) und bezahlt;
     ohne Wachstum (Erstes Spiel, Stufe 1 – v117) nicht. Seit v122 (Anweisung des Autors) ohne Überschrift, wie die
     Sklaverei: die Knöpfe sagen es selbst. Was eine braucht – eine Liste von Technologien –, steht darunter. */
  if (wachstumAn(S) && has(p, GROW_FREE_TECH)) {
    const r = growAllPlan(S, pi, 'free');
    knopf('Alle Städte kostenlos wachsen', 'wachsen:gratis', T('Alle Städte kostenlos wachsen'),
      sammelSub(r, TECH_BY_KEY[GROW_FREE_TECH].n), '', alle(() => growAll(S, pi, 'free'), gewachsen), !r.done, r.done > 0);
  }
  if (wachstumAn(S)) {
    const r = growAllPlan(S, pi, 'paid');
    const preis = `${r.price.food}${yIcon(1)} ${r.price.coins}${yIcon(2)}`;
    knopf('Alle Städte wachsen', 'wachsen:bezahlt', T('Alle Städte wachsen'), sammelSub(r),
      r.done ? paidText(r.price, r.paid, preis) : '—', alle(() => growAll(S, pi, 'paid'), gewachsen), !r.done);
  }

  // 3 Sklaverei in allen Städten (nicht mehr, sobald sie obsolet ist)
  if (slaveryUsable(p)) {
    const st = citiesOf(S, pi), why = st.map(c => sacrificeError(S, pi, c)).filter(Boolean);
    const r = { done: st.length - why.length, of: st.length, why };
    knopf('In allen Städten opfern', 'opfern', T('In allen Städten opfern'),
      sammelSub(r, r.done ? T('je 1 Bevölkerung') : ''), r.done ? '+' + r.done * SLAVERY_COINS + yIcon(2) : '—',
      alle(() => mitBewegung(() => sacrificeAll(S, pi)), x => T('Geopfert: %s Bevölkerung, +%s Münzen.', x.done, x.done * SLAVERY_COINS)),
      !r.done);
  }

  // 4 kostenlose Technologien aus Wundern
  const pick = freePick(p), fp = freePickOptions(S, pi);
  if (pick && fp.length) {
    kopf(T('Kostenlose Technologie'));
    notiz(esc(pick.why) + ' · ' + T('%s gratis', pick.n));
    fp.forEach(t => knopf('Kostenlose Technologie', 'wunder:' + t.k, esc(t.n), techSub(t), '',
      tu(() => useFreePick(S, pi, t.k)), false, true, t.k));
  }

  /* 5 Kopieren (v105): Internet, Spionage und Kundschafterei sind je eine Kopie je Runde. Eine
     Zeile je Technologie, rechts je offenem Weg sein Preis als Knopf – gratis, Einfaches,
     Doppeltes der Grundkosten. Ein genutzter Weg verschwindet aus allen Zeilen; welcher Weg
     welcher ist, sagt der Preis (und title/aria-label), kein Satz. Bis v104 je Weg ein eigener
     Knopf und eine Zeile mit den Wirkungstexten. */
  if (COPY_WAYS.some(w => has(p, w.k))) {
    kopf(T('Technologien kopieren'));
    const cop = copyableTechs(S, pi);
    if (!copyWaysOpen(S, pi).length) notiz(T('Diese Runde schon kopiert.'));
    else if (!cop.length) notiz(T('Nichts zu kopieren – kein anderes Reich hat eine Technologie, die dir fehlt.'));
    cop.slice(0, 40).forEach(o => {
      const t = o.tech;
      const preise = o.ways.map(w => weg('kopie:' + w.k + ':' + t.k, w, tu(() => copyTech(S, pi, t.k, w.k)))).join('');
      rows.push(`<div class="copy-row" data-tk="${t.k}"><span>${esc(t.n)}<small>${techSub(t)}${ownerMarks(S, t.k, pi)}</small></span>` +
        `<span class="copy-ways">${preise}</span></div>`);
    });
  }

  sheet(`<h3>${T('Fähigkeiten')}</h3>` + rows.join(''), { neu: () => abilSheet() });
  if (oben) $('sheet').scrollTop = 0;
  handlers.forEach(([id, fn]) => { const el = $(id); if (el) el.onclick = fn; });
}
/* Eine Zeile des Protokolls ohne den Namen des Reichs davor – „Deutschland: …" und „Deutschland erforscht …" –, wo
   schon eine Überschrift es nennt: Analysebrett (v115), Blatt eines KI- oder Bot-Zugs (v122). */
function ohneReich(m, name) {
  const rest = name && m.startsWith(name + ': ') ? m.slice(name.length + 2) : name && m.startsWith(name + ' ') ? m.slice(name.length + 1) : m;
  return rest === m ? m : rest.charAt(0).toUpperCase() + rest.slice(1);
}
/* Protokollzeilen als HTML. Die Würfe, die zu einer Aktion geführt haben, hängen als
   aufklappbares Detail an dieser Aktionszeile: sichtbar ist nur, was passiert ist,
   die Würfe holt man sich per Antippen. Eine Bot-Runde besteht sonst zu gut der Hälfte
   aus 🎲-Zeilen und man findet die eigentliche Aktion nicht mehr.
   Die Zuordnung „Würfe davor gehören zur nächsten Aktionszeile" stimmt, weil die
   Regelmaschine erst würfelt und dann das Ergebnis protokolliert. Würfe, auf die keine
   Aktion folgt (Fehlschläge am Ende eines Zuges), stehen als eigener Sammelposten. */
function rollSummary(rolls) {
  // Aus „🎲 4 — Wachstum (2+)" wird der Grund gezogen; gleiche Gründe werden gezählt.
  const why = [], seen = new Map();
  for (const l of rolls) {
    const m = /—\s*(.+?)\s*(?:\(\d(?:[–-]\d)?\+?\))?\s*$/.exec(l.m);
    const w = m ? m[1] : T('Wurf');
    if (!seen.has(w)) { seen.set(w, 1); why.push(w); } else seen.set(w, seen.get(w) + 1);
  }
  const parts = why.slice(0, 3).map(w => seen.get(w) > 1 ? `${w} ×${seen.get(w)}` : w);
  if (why.length > 3) parts.push('…');
  return parts.join(', ');
}
function rollsBlock(rolls, lead) {
  const n = rolls.length;
  const tag = `<em class="rtag">🎲 ${n}</em>`;
  const inner = rolls.map(l => `<div class="logline roll">${l.m}</div>`).join('');
  const head = lead
    ? `<span class="lsum ${lead.c}">${lead.m}</span>${tag}`
    : `<span class="lsum">${rollSummary(rolls)}</span>${tag}`;
  return `<details class="rolls"><summary>${head}</summary>${inner}</details>`;
}
function logHtml(entries) {
  const out = [];
  let buf = [];
  for (const l of entries) {
    if (l.c === 'roll') { buf.push(l); continue; }
    // Rundenüberschriften bekommen keine Würfe angehängt – sie trennen die Züge.
    if (buf.length && l.c !== 'head') { out.push(rollsBlock(buf, l)); buf = []; continue; }
    if (buf.length) { out.push(rollsBlock(buf, null)); buf = []; }
    out.push(`<div class="logline ${l.c}">${l.m}</div>`);
  }
  if (buf.length) out.push(rollsBlock(buf, null));
  return out.join('');
}
function logModal() {
  modal(T('Protokoll'), logHtml(S.log.slice(-260)));
  const b = $('ov-body'); b.scrollTop = b.scrollHeight;
}
