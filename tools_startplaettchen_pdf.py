#!/usr/bin/env python3
# SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
# Required Notice: Copyright 2026 Thomas Pantle
"""Druckbogen der 20 Startplättchen – nur die Plättchen, sonst nichts.

* **Optik wie im Spiel** – dieselben Geländefarben und dieselben Zeichen (Grasbüschel,
  Wellen, Bergdreieck …), maßstäblich aus `terrainGlyph` in js/ui/map.js übernommen. Keine
  Buchstaben, keine Ringe, kein dicker Umriss: jedes Feld hat genau die dünne Linie, die
  es auf dem Brett auch hat.
* **Nichts außer den Plättchen** – kein Hintergrund, keine Überschrift, keine Seitenzahl,
  keine Namen.
* **Abstand zwischen den Dreiecken** – sie stehen frei, mit Luft ringsum. Trotzdem dicht:
  die Dreiecke wechseln zeilenweise die Richtung (Spitze unten, Spitze oben, …), greifen
  also mit ihren Schrägen ineinander, ohne sich zu berühren. Dadurch stehen acht auf einer
  A4-Querseite statt vier bei stumpfem Raster.

Erzeugen:  node tools_startplaettchen_dump.js && python3 tools_startplaettchen_pdf.py
"""
import json, math
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor

D = json.load(open('tiles.json'))
PAGE = landscape(A4)                      # quer: der Block ist breiter als hoch
W, H = PAGE
RAND = 4 * mm                             # so wenig Rand wie der Drucker zulässt
LUFT = 4 * mm                             # Abstand zwischen den Dreiecken
SPIEL_R = 30.0                            # Feldradius im Spiel – die Zeichen sind dafür gebaut
TERR = {t['k']: t for t in D['terrain']}

# --- Geometrie: ein ▽ und ein △ greifen zu einem Parallelogramm ineinander
IJK = [(p, 4 - k - p, k) for k in range(5) for p in range(5 - k)]
DIRS = [(1, -1, 0), (1, 0, -1), (0, 1, -1), (-1, 1, 0), (-1, 0, 1), (0, -1, 1)]
SLOT_A = ('A', (0, -4, 0))                # Spitze unten
SLOT_B = ('B', (5, -5, 4))                # Spitze oben, greift in A


def slot_cells(slot):
    t, a = slot
    return [(a[0] + i, a[1] + j, a[2] + k) if t == 'A' else (a[0] - i, a[1] - j, a[2] - k)
            for i, j, k in IJK]


def mitte(c, R):
    """Würfelkoordinate → Punkt. y wächst nach unten wie im Spiel; gedreht wird beim Malen."""
    return (math.sqrt(3) * R * (c[0] + c[2] / 2), 1.5 * R * c[2])


def ecken(x, y, R):
    return [(x + R * math.sin(math.radians(60 * i)), y + R * math.cos(math.radians(60 * i)))
            for i in range(6)]


BLOCK = slot_cells(SLOT_A) + slot_cells(SLOT_B)


def block_box(R):
    p = [mitte(c, R) for c in BLOCK]
    w = math.sqrt(3) * R
    return (min(x for x, _ in p) - w / 2, min(y for _, y in p) - R,
            max(x for x, _ in p) + w / 2, max(y for _, y in p) + R)


# --- Maße eines einzelnen Dreiecks (beide Richtungen sind gleich groß)
def tri_box(slot, R):
    p = [mitte(c, R) for c in slot_cells(slot)]
    w = math.sqrt(3) * R
    return (min(x for x, _ in p) - w / 2, min(y for _, y in p) - R,
            max(x for x, _ in p) + w / 2, max(y for _, y in p) + R)


# --- Größe wählen: vier Dreiecke je Zeile, zwei Zeilen je Seite.
#     Die Dreiecke wechseln die Richtung und greifen mit ihren Schrägen ineinander;
#     der Vorschub ist deshalb nur 3 Feldbreiten statt 5 – plus die gewünschte Luft.
JE_ZEILE, ZEILEN = 4, 2
tx0, ty0, tx1, ty1 = tri_box(SLOT_A, 1.0)
TRI_B, TRI_H = tx1 - tx0, ty1 - ty0         # in R
VORSCHUB = 3 * math.sqrt(3)                 # Abstand zweier Dreiecksursprünge, in R
# Breite = erstes Dreieck + (n-1) × Vorschub, dazu je Lücke die Luft
R = min((W - 2 * RAND - (JE_ZEILE - 1) * LUFT) / (TRI_B + (JE_ZEILE - 1) * VORSCHUB),
        (H - 2 * RAND - (ZEILEN - 1) * LUFT) / (ZEILEN * TRI_H))


# --- Zeichen wie im Spiel (js/ui/map.js, terrainGlyph). Dort wächst y nach unten,
#     hier nach oben – deshalb kehren alle y-Abstände ihr Vorzeichen um.
def q_curve(p, x0, y0, qx, qy, x1, y1):
    """Quadratische Bézier als kubische – reportlab kennt nur kubische."""
    p.moveTo(x0, y0)
    p.curveTo(x0 + 2 / 3 * (qx - x0), y0 + 2 / 3 * (qy - y0),
              x1 + 2 / 3 * (qx - x1), y1 + 2 / 3 * (qy - y1), x1, y1)


def glyph(c, t, x, y, R):
    s = R / SPIEL_R                       # Maßstab gegenüber dem Spiel
    def X(d): return x + d * s
    def Y(d): return y - d * s            # y im Spiel zeigt nach unten
    c.setLineCap(1)
    if t == 'G':
        c.setStrokeColor(HexColor('#7b8a52')); c.setLineWidth(1.4 * s)
        for dx in (-5, 5):
            c.line(X(dx), Y(4), X(dx), Y(-1))
    elif t == 'M':
        c.setStrokeColor(HexColor('#6f97a8')); c.setLineWidth(1.6 * s)
        for i in (0, 1):
            yy = i * 7 - 2
            p = c.beginPath()
            q_curve(p, X(-9), Y(yy), X(-4.5), Y(yy - 4), X(0), Y(yy))
            c.drawPath(p, stroke=1, fill=0)
            p = c.beginPath()
            q_curve(p, X(0), Y(yy), X(4.5), Y(yy + 4), X(9), Y(yy))
            c.drawPath(p, stroke=1, fill=0)
    elif t == 'F':
        c.setStrokeColor(HexColor('#4a7f9c')); c.setLineWidth(2.2 * s)
        p = c.beginPath()
        q_curve(p, X(-7), Y(8), X(0), Y(2), X(-7), Y(0))
        c.drawPath(p, stroke=1, fill=0)
        p = c.beginPath()
        q_curve(p, X(-7), Y(0), X(-14), Y(-2), X(-7), Y(-8))
        c.drawPath(p, stroke=1, fill=0)
    elif t == 'B':
        p = c.beginPath()
        p.moveTo(X(-8), Y(6)); p.lineTo(X(0), Y(-7)); p.lineTo(X(8), Y(6)); p.close()
        c.setFillColor(HexColor('#f2ece0')); c.setStrokeColor(HexColor('#7a6a58'))
        c.setLineWidth(1 * s); c.drawPath(p, stroke=1, fill=1)
    elif t == 'W':
        c.setFillColor(HexColor('#3f5f38'))
        for i in (-1, 0, 1):
            p = c.beginPath()
            p.moveTo(X(i * 8 - 5), Y(6)); p.lineTo(X(i * 8), Y(-4)); p.lineTo(X(i * 8 + 5), Y(6))
            p.close(); c.drawPath(p, stroke=0, fill=1)
    elif t == 'I':
        c.setFillColor(HexColor('#9fb37a')); c.setStrokeColor(HexColor('#7c8a5a'))
        c.setLineWidth(1 * s)
        c.circle(x, y, 5 * s, stroke=1, fill=1)


def hexfeld(c, x, y, R, farbe):
    p = c.beginPath()
    pts = ecken(x, y, R)
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.close()
    c.setFillColor(HexColor(farbe))
    c.setStrokeColor(HexColor('#8a8258'))
    c.setLineWidth(max(0.25, R / 30))
    c.drawPath(p, stroke=1, fill=1)


def zeichne_tri(c, tile, slot, ox, oy, R):
    """Ein Plättchen; (ox, oy) = linke obere Ecke seines Rahmens."""
    x0, y0, _, _ = tri_box(slot, R)
    for cz, feld in zip(slot_cells(slot), tile['cells']):
        mx, my = mitte(cz, R)
        x, y = ox + mx - x0, oy - (my - y0)          # y nach oben drehen
        hexfeld(c, x, y, R, TERR[feld['t']]['c'])
        glyph(c, feld['t'], x, y, R)


tiles = D['tiles']
je_seite = JE_ZEILE * ZEILEN
c = canvas.Canvas('Startplaettchen.pdf', pagesize=PAGE)
c.setTitle('Hochzeivilization – Startplättchen')
for s0 in range(0, len(tiles), je_seite):
    for n, tile in enumerate(tiles[s0:s0 + je_seite]):
        sp, ze = n % JE_ZEILE, n // JE_ZEILE
        # jedes zweite Dreieck steht auf dem Kopf – so greifen die Schrägen ineinander
        slot = SLOT_A if sp % 2 == 0 else SLOT_B
        ox = RAND + sp * (VORSCHUB * R + LUFT)
        oy = H - RAND - ze * (TRI_H * R + LUFT)
        zeichne_tri(c, tile, slot, ox, oy, R)
    c.showPage()
c.save()
print(f'Startplaettchen.pdf: {len(tiles)} Plättchen, {math.ceil(len(tiles) / je_seite)} Seiten, '
      f'Feldbreite {math.sqrt(3) * R / mm:.1f} mm, Luft {LUFT / mm:.0f} mm')
