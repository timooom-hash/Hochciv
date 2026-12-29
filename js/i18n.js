// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Thomas Pantle
/* Hochzeivilization – Sprachen.

   Deutsch ist die Quelle und die Vorgabe. Englisch kommt auf zwei Wegen dazu:

   1. **Datentexte** (Gelände, Technologien, Zivilisationen und ihre Fähigkeiten,
      Ereignisse, Weltwunder, Zeitalter, Felder, Schwierigkeitsgrade, Kartennamen …)
      stehen als Tabelle in DATA_EN. Beim Sprachwechsel werden die Felder `n` und `e`
      der Spielobjekte ausgetauscht – kein Aufrufer muss etwas davon wissen.
   2. **Oberflächentexte** laufen durch `T()`. Schlüssel ist der **deutsche Satz**; so
      bleibt der Code lesbar und es gibt keine erfundenen Schlüsselnamen. Platzhalter
      sind `%s`, in der Reihenfolge der Argumente.

   Fehlt eine Übersetzung, erscheint der deutsche Text und der Satz landet in
   `missingStrings()`. `node test.js` liest das aus und nennt die Lücken – so ist immer
   sichtbar, was noch fehlt, statt es zu verstecken.                                  */

const LANGS = [
  { k: 'de', n: 'Deutsch', flag: '🇩🇪' },
  { k: 'en', n: 'English', flag: '🇬🇧' },
];
let LANG = 'de';
const LANG_KEY = 'hochciv.lang';

/* ------------------------------------------------------------ Datentexte (en) */
const DATA_EN = {
  terrain: {
    G: 'Grassland', W: 'Forest', B: 'Mountains', F: 'River', M: 'Sea', I: 'Island',
    V: 'Volcano', X: 'No tile',
  },
  ages: ['Antiquity', 'Middle Ages', 'Industrial Age', 'Modern Age'],
  fields: ['Research', 'Production', 'Military', 'Special'],
  diff: {
    siedler: 'Settler', haeuptling: 'Chieftain', prinz: 'Prince',
    koenig: 'King', david: 'David',
  },
  kilevel: { leicht: 'Easy', mittel: 'Medium', schwer: 'Hard' },
  evmode: {
    hard: 'Hard', easy: 'Light',
  },
  maps: ['Original map'],
  shapes: {
    tri8: 'Tile map', tri9: 'Tile map', tri14: 'Tile map',
  },
  civ: {
    griechenland: 'Greece', england: 'England', russland: 'Russia',
    wikinger: 'Vikings', barbaren: 'Barbarians',
    // experimentelle Zivilisationen (v111)
    rom: 'Rome', venedig: 'Venice', azteken: 'Aztec Empire', aegypten: 'Egypt', deutschland: 'Germany',
    maya: 'Maya', china: 'China', usa: 'USA',
  },
  /* Stadtnamen (v115, Anweisung des Autors): die ersten zehn je Reich aus Civilization IV, so
     geschrieben wie in der Liste (civilization.fandom.com, Category:Cities (Civ4)); Griechen,
     Engländer und Azteken aus den Spieldaten von Civ4 (CIV4CivilizationInfos.xml), weil ihre
     Seiten nicht zu laden waren. Bei den Maya ohne die heutigen Namen in Klammern („Mutal (Tikal)").
     Deutsch: CITY_NAMES in js/civs.js (data/civs.json). Venedig gibt es in Civ4 nicht. */
  staedte: {
    griechenland: ['Athens', 'Sparta', 'Corinth', 'Thebes', 'Argos', 'Knossos', 'Mycenae', 'Pharsalos', 'Ephesus', 'Halicarnassus'],
    england: ['London', 'York', 'Nottingham', 'Hastings', 'Canterbury', 'Coventry', 'Warwick', 'Newcastle', 'Oxford', 'Liverpool'],
    russland: ['Moscow', 'St. Petersburg', 'Novgorod', 'Rostov', "Yaroslavl'", 'Yekaterinburg', 'Yakutsk', 'Vladivostok', 'Smolensk', 'Orenburg'],
    wikinger: ['Nidaros', 'Uppsala', 'Haithabu', 'Birka', 'Bjorgvin', 'Jelling', 'Roskilde', 'Tonsberg', 'Sigtuna', 'Lodose'],
    rom: ['Rome', 'Antium', 'Cumae', 'Neapolis', 'Pisae', 'Ravenna', 'Arretium', 'Mediolanum', 'Arpinum', 'Circei'],
    venedig: ['Venice'],
    azteken: ['Tenochtitlan', 'Teotihuacan', 'Tlatelolco', 'Texcoco', 'Tlaxcala', 'Calixtlahuaca', 'Xochicalco', 'Tlacopan', 'Atzcapotzalco', 'Tzintzuntzan'],
    aegypten: ['Thebes', 'Memphis', 'Heliopolis', 'Elephantine', 'Alexandria', 'Pi-Ramesses', 'Giza', 'Byblos', 'Akhetaten', 'Hieraconpolis'],
    deutschland: ['Berlin', 'Hamburg', 'Munich', 'Cologne', 'Frankfurt', 'Essen', 'Dortmund', 'Stuttgart', 'Dusseldorf', 'Bremen'],
    maya: ['Mutal', 'Lakamha', 'Chichen Itza', 'Uxmal', 'Mayapan', 'Calakmul', 'Oxhuitza', 'Xukpi', 'Quirigua', 'Izancanac'],
    china: ['Beijing', 'Shanghai', 'Guangzhou', 'Nanjing', 'Xian', 'Chengdu', 'Hangzhou', 'Tianjin', 'Macau', 'Shandong'],
    usa: ['Washington', 'New York', 'Boston', 'Philadelphia', 'Atlanta', 'Chicago', 'Seattle', 'San Francisco', 'Los Angeles', 'Houston'],
    barbaren: ['Cherokee', 'Anasazi', 'Teoihuacan', 'Olmec', 'Zapotec', 'Chinook', 'Apache', 'Chehalis', 'Illinois', 'Navajo'],
  },
  /* Fähigkeiten je Zivilisation – die Schlüssel wiederholen sich (immer 'basis' zuerst),
     deshalb nach Zivilisation geschachtelt. */
  abil: {
    griechenland: {
      basis: ['Cheap research', 'Techs cost 1/1/2/2/5 less (by age)'],
      gratistech: ['Free research', 'Twice per game, at most once per round: research one researchable technology of any age for free, the Singularity included'],
      rueckschau: ['Hindsight', 'With every technology researched, also get one of an earlier age for free (even a locked one)'],
    },
    england: {
      basis: ['Trading empire', 'Coins = food for all purposes (1:1 both ways)'],
      gruenden: ['Colonists', 'Founding cities costs only half (rounded up). Population growth costs double'],
      kuestenstaedte: ['Sea power', 'Every city adjacent to sea yields +1 science, food and coins'],
    },
    russland: {
      basis: ['Taiga', 'Every hex yields at least 1 food'],
      wachstum: ['Fertility', 'Population growth costs no food; one extra growth per city'],
      siedler: ['Settler treks', 'Cities are founded with 2 population and grow at the price of a city one size smaller'],
    },
    wikinger: {
      basis: ['Berserkers', 'Free army at the start; one army does not count towards army build costs'],
      kampfertrag: ['Raids', 'An army next to an enemy army or city yields 1 science, food and coin per point of superiority'],
      armeemacht: ['Warrior culture', 'Each of your armies grants +1 power – with Castles each of your cities as well'],
    },
    // experimentelle Zivilisationen (v111)
    rom: {
      basis: ['Legion', 'Each army has +50% power (rounded down) per adjacent army of your own'],
      viaappia: ['Via Appia', 'The Wheel (roads) can always be researched; trade routes yield double'],
    },
    venedig: {
      basis: ['Lagoon republic', 'Claim an unowned hex 3 times per round as with Colonialism (6 times together with it). Founds no cities. Population growth costs nothing, and cities grow twice as often'],
    },
    azteken: {
      basis: ['Flower wars', 'For each wonder you own, one army does not count towards army build costs'],
    },
    aegypten: {
      basis: ['Pharaohs', 'World wonders cost 1 coin less per technology researched'],
    },
    deutschland: {
      basis: ['Engineering', 'Technologies of the same kind add up: Mathematics and Electricity together make forest yield 3 science. With both: power loss = 1/6 · 2 coins = 1 power · movement = 12 · army cost 1 × count · +1 population when conquering · >%s of the population to win'],
    },
    maya: {
      basis: ['Cacao beans', 'Starts with 10 extra coins (in the first turn)'],
    },
    china: {
      basis: ['Mandate of Heaven', 'Once per game: collect your income immediately, in addition to the income at the start of your turn'],
    },
    usa: {
      basis: ['American dream', '+1 coin after every research, city founding, growth, army and world wonder built'],
    },
  },
  tech: {
    schrift: ['Writing', 'Population yields 2 science each'],
    mathematik: ['Mathematics', 'Forest yields 1 science'],
    astronomie: ['Astronomy', 'Sea yields 1 science'],
    philosophie: ['Philosophy', '+1/6 chance for tech availability'],
    papier: ['Paper', 'Grassland yields 1 science'],
    alchemie: ['Alchemy', '1:1 science → coins'],
    buchdruck: ['Printing', 'River yields 1 science'],
    universitaet: ['Universities', 'Population yields 3 science each'],
    wiss_methode: ['Scientific method', 'Tech costs −2/−3/−4/−5/−10 (by age)'],
    chemie: ['Chemistry', 'Mountains yield 2 science'],
    elektrizitaet: ['Electricity', 'Forest yields 2 science'],
    biologie: ['Biology', 'Grassland yields 2 science'],
    computertechnik: ['Computing', '1:1 coins → science'],
    gentechnik: ['Genetic engineering', 'One food per four science; also feeds 1:1'],
    raumfahrt: ['Spaceflight', 'One free technology with every wonder built'],
    ki: ['Artificial intelligence', 'Forest yields 3 science'],
    landwirtschaft: ['Agriculture', 'Grassland yields 2 food'],
    fischerei: ['Fishing', 'Sea yields 1 food'],
    rad: ['The wheel', 'Roads'],
    keramik: ['Pottery', 'One extra growth per city'],
    bergbau: ['Mining', 'Mountains yield 2 coins'],
    segeln: ['Sailing', 'Sea yields 2 food'],
    muehlentechnik: ['Mills', 'River yields 2 coins'],
    baukraene: ['Cranes', 'Wonders cost 2/4/6/8/… less'],
    gilden: ['Guilds', '1:1 coins → food'],
    dampfmaschine: ['Steam engine', 'One extra free growth per city'],
    eisenbahn: ['Railway', 'Railways'],
    kunstduenger: ['Fertiliser', 'Forest yields 1 food'],
    fliessband: ['Assembly line', 'Population yields 2 coins each'],
    verbundwerkstoffe: ['Composites', 'No coin cost for population growth; one extra growth per city'],
    gruene_revolution: ['Green revolution', 'Grassland yields 2 food, 1 coin'],
    containerlogistik: ['Container shipping', 'Sea yields 2 food, 2 coins'],
    robotik: ['Robotics', 'Population yields 3 coins each'],
    taktik: ['Tactics', 'Flanking from any two positions'],
    eisenverarbeitung: ['Ironworking', 'Power loss = 1/3'],
    belagerung: ['Siege engines', '+3 attack against cities'],
    stadtmauern: ['City walls', 'Cities have +5 defence'],
    burgenbau: ['Castles', 'Cities contain an immobile army'],
    stahl: ['Steel', '4 coins = 1 power'],
    militaerlogistik: ['Military logistics', '+1 movement per wonder you own'],
    schiesspulver: ['Gunpowder', 'Zone of control'],
    gewehre: ['Rifles', 'Power loss = 1/4'],
    panzerschiff: ['Ironclad', 'Movement = 6, movement on and across sea'],
    dynamit: ['Dynamite', 'Armies have double attack against cities'],
    maschinengewehr: ['Machine gun', 'Cities: +3 defence per population'],
    panzer: ['Tanks', '3 coins = 1 power'],
    luftwaffe: ['Air force', 'Movement = 9, ignores obstacles'],
    raketentechnik: ['Rocketry', 'Armies have one more ring of range'],
    atomwaffen: ['Nuclear weapons', 'Once per round pick a tile and its surroundings, destroying all armies there'],
    navigation: ['Navigation', 'Movement across sea'],
    demokratie: ['Democracy', 'Army cost 4 instead of 5 × count'],
    wallfahrt: ['Pilgrimage', '+3 to all yields per wonder you own'],
    sklaverei: ['Slavery', 'Sacrifice city population → 5 coins · becomes obsolete in the Modern Age'],
    rittertum: ['Chivalry', 'Only 1 population lost when conquering'],
    kundschafterei: ['Scouting', 'Copy 1 tech per round (2× its cost in coins)'],
    // dritte Stelle (v96): der ganze Text für den Regelbogen, wo die Kachel kürzer ist (`voll`)
    buerokratie: ['Bureaucracy', 'The capital produces double',
      'The capital produces double, as do trade routes, ecology, genetic engineering and claimed tiles'],
    kartografie: ['Cartography', 'No distance cost when founding'],
    theologie: ['Theology', '>1/2 of the population to win'],
    nationalismus: ['Nationalism', 'Army cost 2 instead of 5 × count'],
    spionage: ['Espionage', 'Copy 1 tech per round (1× its cost in coins)'],
    militaergericht: ['Military tribunal', 'No population lost when conquering'],
    kolonialismus: ['Colonialism', '3× per round: claim an unowned tile; found a city there even without a route',
      '3× per round: claim an unowned tile; found a city there even without a route. Claimed tiles count towards the capital (doubled with Bureaucracy)'],
    massenmedien: ['Mass media', 'One coin feeds three population'],
    un: ['United Nations', '>2/5 of the population to win'],
    oekologie: ['Ecology', '+1 to all yields per 2 population across the empire (rounded down)'],
    internet: ['Internet', 'Copy 1 tech per round'],
    singularitaet: ['Singularity', 'Requires at least one Modern Age technology in every field. You win the game.'],
  },
  event: {
    pest: ['The Plague', 'Every city loses half its population (rounded up).'],
    erdbeben: ['Earthquake', 'One of your wonders, chosen at random, is destroyed and cannot be rebuilt.'],
    piraterie: ['Piracy', 'Sea tiles yield nothing this round.'],
    kriegsmuedigkeit: ['War weariness', 'Your power value is reset to 0.'],
    sturmflut: ['Storm surge', 'Cities on sea or river lose a third of their population (rounded up) and cannot grow this round.'],
    duerre: ['Drought', 'Grassland yields nothing this round.'],
    revolution: ['Revolution', 'Your capital produces nothing this round but still consumes food as usual.'],
    barbaren: ['Barbarian invasion', 'A randomly chosen city (not the capital) is attacked by barbarians with power 10 or twice your own power value – whichever is more.'],
    dunkles_zeitalter: ['Dark Age', 'No research is possible this round.'],
    hochwasser: ['Flooding', 'Rivers yield nothing this round.'],
    vulkan: ['Volcanic eruption', 'A tile next to a randomly chosen city becomes a volcano. The city loses three quarters of its population (rounded up) or 3 population – whichever is more.'],
    waldbrand: ['Forest fires', 'Forests yield nothing this round.'],
    buergerkrieg: ['Civil war', 'All armies are destroyed. This round, armies and power may also be paid for with food.'],
    wirtschaftskrise: ['Economic crisis', 'No coins are produced this round.'],
    lawinen: ['Avalanches', 'Mountains yield nothing this round.'],
    hungersnot: ['Famine', 'No food is produced this round. The exchange rate coins → food is 4:1 (2:1 with Guilds).'],
    atomprotest: ['Anti-nuclear protests', 'Nuclear weapons can never be used again.'],
    blockade: ['Trade blockade', 'Islands yield nothing this round.'],
  },
  wonder: {
    mauer: ['The Great Wall', 'Your city defence counts your total population.'],
    leuchtturm: ['The Great Lighthouse', 'Sea tiles produce +1 of every yield.'],
    pyramiden: ['The Pyramids', '1:1 food → coins.'],
    orakel: ['The Oracle', 'You see next round\u2019s event in advance.'],
    stonehenge: ['Stonehenge', 'Your wonders cannot be destroyed.'],
    bibliothek: ['The Great Library', 'Immediately research one technology of the Middle Ages or earlier for free.'],
    gaerten: ['The Hanging Gardens', 'All your cities grow by 1 population for free.'],
    koloss: ['The Colossus', 'Build two free armies.'],
    zeus: ['The Statue of Zeus', '+3 power (permanent, not lost to power decay).'],
    taj: ['The Taj Mahal', 'Next round you receive double yields.'],
    palast: ['The Apostolic Palace', 'Events do not affect you.'],
    himeji: ['Himeji Castle', 'Reduces the cost of power by 1.'],
    oxford: ['The University of Oxford', 'Research two currently available technologies for free.'],
    angkor: ['Angkor Wat', 'The city immediately grows by 9 population for free.'],
    canal: ['Canal du Midi', 'You immediately receive 40 coins.'],
    pentagon: ['The Pentagon', 'Immediately receive 15 power.'],
    kreml: ['The Kremlin', 'The research cost of the Singularity rises by 50 for everyone.'],
    freiheit: ['The Statue of Liberty', 'All your cities grow by 3 population for free.'],
  },
  /* Spieltipps – dieselbe Reihenfolge wie TIPS in js/data.js, ein Eintrag je Zeile.
     Ein Tipp mehr dort heißt: ein Tipp mehr hier. */
  tips: [
    'Researching free technologies immediately with Greece\u2019s base ability is not always right. With Philosophy, researching later can be valuable too.',
    'Greece\u2019s Hindsight starts slowly but keeps getting better towards the end.',
    'The key to Greece\u2019s Hindsight is being able to research a technology of the Middle Ages as early as possible.',
    'Greece\u2019s Free research comes only twice per game and at most once per round. Used early, it buys tempo; keep one, and once you reach the Modern Age in all four fields it researches the Singularity for free \u2013 the research victory.',
    'England\u2019s Trading empire allows for great flexibility.',
    'With England\u2019s Sea power, settling by the sea can be better than inland cities \u2013 but it does not have to be.',
    'England\u2019s Colonists are only an advantage while there is still room to settle on the map. Plan accordingly.',
    'The free Viking army can make the decisive difference, both on the attack and on the defence.',
    'With the matching Viking ability, one successful raid can be enough to set off a snowball effect.',
    'With Warrior culture the Vikings need armies above all. Remember that permanent power from armies also counts towards the power reduction.',
    'With Russia\u2019s Taiga every hex yields at least 1 food. Sites among forest, mountains and sea that are worth little to others still feed Russia \u2013 it can settle there without competition.',
    'Russia\u2019s Settler treks let you use Slavery in a newly founded city right away.',
    'With Russia\u2019s Settler treks it matters all the more to plan the first settlements so that you can keep expanding in later rounds.',
    'Russia\u2019s Fertility generally means bigger cities earlier. You should look for growth and city technologies in the research and production fields especially early on.',
    'Slavery brings plenty of coins early but costs growth and efficiency in the long run. Better have a plan for how those early coins pay off.',
    'Pottery makes up nicely for the drawback of Slavery.',
    'Early Guilds and Slavery make for fast growth.',
    'In a single turn you can first use Slavery in all your cities and then research Computing.',
    'If several opponents use Slavery a lot, an economic victory is often easier to reach.',
    'Be on your guard when a neighbour is able to research Siege engines.',
    'A well-built road network can bring in as much income as another income technology.',
    'Researching Alchemy early brings a lot of flexibility with it.',
    'Ideally the Scientific method pays for itself in the very same turn.',
    'With Computing it is far easier to generate the research needed for the Singularity.',
    'Guilds can generate an early settling lead.',
    'The steam engine allows for a much better growth curve.',
    'Tactics makes both defence and offence easier.',
    'Technologies that make power cheaper often pay off the very first time you buy power.',
    'If you have to defend early or regularly, a technology with less power reduction can work as an economic technology.',
    'Combine Castles with Gunpowder.',
    'With Gunpowder, armies at key points can keep a whole empire safe.',
    'When you can research Dynamite, it might be a good moment to go on the offensive.',
    'Rocketry allows you to attack and defend several cities at once.',
    'Combine Rocketry with Gunpowder.',
    'Combine Rocketry with Tactics.',
    'Combine Castles with Tactics.',
    'Castles let you flank with a city and an army.',
    'Nuclear weapons can be used as a defensive get-out-of-jail-free card.',
    'Bureaucracy is good for the economy.',
    'Scouting is generally not efficient, but priceless for key technologies.',
    'Cartography can be useful either for an early settling lead or for one late, far-away settlement.',
    'Espionage helps enormously in winning the tiebreaker.',
    'Without Theology or the United Nations, an economic victory becomes very hard to win.',
  ],
  tile: {
    'Weite Ebene': 'Open Plain', 'Kornkammer': 'Breadbasket', 'Flusstal': 'River Valley',
    'Hochland': 'Highland', 'Steppe': 'Steppe', 'Taiga': 'Taiga', 'Karst': 'Karst',
    'Gebirgskette': 'Mountain Range', 'Waldland': 'Woodland', 'Urwald': 'Rainforest',
    'Bergsee': 'Mountain Lake', 'Zwei Ströme': 'Two Rivers', 'Marschland': 'Marshland',
    'Küste': 'Coast', 'Bucht': 'Bay', 'Fjorde': 'Fjords', 'Halbinsel': 'Peninsula',
    'Atoll': 'Atoll', 'Inselgruppe': 'Island Group', 'Ferne Riffe': 'Distant Reefs',
  },
};

/* Deutsche Originale, beim ersten Wechsel gesichert – damit das Zurückschalten nicht
   auf eine zweite Tabelle angewiesen ist. */
let DATA_DE = null;
function snapshotGerman() {
  if (DATA_DE) return;
  const pair = o => [o.n, o.e];
  DATA_DE = {
    terrain: Object.fromEntries(Object.values(TERRAIN).map(t => [t.key, t.name])),
    ages: AGES.slice(), fields: FIELDS.slice(),
    diff: Object.fromEntries(DIFFICULTIES.map(d => [d.k, d.n])),
    kilevel: Object.fromEntries(KI_LEVELS.map(d => [d.k, d.n])),
    evmode: Object.fromEntries(EVENT_MODES.map(m => [m.k, m.n])),
    maps: MAPS.map(m => m.name),
    shapes: Object.fromEntries(Object.values(TILE_SHAPES).map(s => [s.key, s.name])),
    // Barbaren gehören dazu, sonst bleibt ihr Name beim Zurückschalten englisch
    civ: Object.fromEntries(ALL_CIVS.map(c => [c.k, c.n])
      .concat(typeof BARB_CIV === 'object' ? [[BARB_CIV.k, BARB_CIV.n]] : [])),
    abil: Object.fromEntries(ALL_CIVS.map(c => [c.k, Object.fromEntries(c.abilities.map(a => [a.k, pair(a)]))])),
    // Technologien mit dem ganzen Text für den Regelbogen an dritter Stelle (`voll`, v96)
    tech: Object.fromEntries(TECHS.map(t => [t.k, pair(t).concat(t.voll != null ? [t.voll] : [])])
      .concat([['singularitaet', pair(SINGULARITY)]])),
    event: Object.fromEntries(Object.values(EVENT_BY_KEY).map(e => [e.k, pair(e)])),
    wonder: Object.fromEntries(WONDERS.map(w => [w.k, pair(w)])),
    tile: Object.fromEntries(TILE_POOL.map(t => [t.n, t.n])),
    tips: TIPS.slice(),
  };
}
/* Schreibt die Texte der gewählten Sprache in die Spielobjekte. */
function applyDataLang() {
  snapshotGerman();
  const D = LANG === 'de' ? DATA_DE : DATA_EN;
  // dritte Stelle: der ganze Text für den Regelbogen (`voll`, v96 – nur Technologien)
  const set = (o, v) => { if (!v) return; o.n = v[0]; if (v[1] != null) o.e = v[1]; if (v[2] != null) o.voll = v[2]; };
  Object.values(TERRAIN).forEach(t => { t.name = (LANG === 'de' ? DATA_DE : DATA_EN).terrain[t.key] || t.name; });
  D.ages.forEach((n, i) => { AGES[i] = n; });
  D.fields.forEach((n, i) => { FIELDS[i] = n; });
  DIFFICULTIES.forEach(d => { d.n = D.diff[d.k] || d.n; });
  KI_LEVELS.forEach(d => { d.n = D.kilevel[d.k] || d.n; });
  EVENT_MODES.forEach(m => { m.n = D.evmode[m.k] || m.n; });
  MAPS.forEach((m, i) => { m.name = D.maps[i] || m.name; });
  Object.values(TILE_SHAPES).forEach(s => { s.name = D.shapes[s.key] || s.name; });
  ALL_CIVS.forEach(c => {             // samt den experimentellen (v111)
    c.n = D.civ[c.k] || c.n;
    c.abilities.forEach(a => set(a, D.abil[c.k] && D.abil[c.k][a.k]));
  });
  if (typeof BARB_CIV === 'object') BARB_CIV.n = D.civ.barbaren || BARB_CIV.n;
  TECHS.forEach(t => set(t, D.tech[t.k]));
  set(SINGULARITY, D.tech.singularitaet);
  Object.values(EVENT_BY_KEY).forEach(e => set(e, D.event[e.k]));
  WONDERS.forEach(w => set(w, D.wonder[w.k]));
  // Spieltipps: reine Anzeigetexte, Zuordnung über die Position in der Liste
  D.tips.forEach((n, i) => { if (n) TIPS[i] = n; });
  // Plättchennamen: Schlüssel ist der deutsche Name, deshalb über den Vorrat gehen
  TILE_POOL.forEach(t => {
    if (!t.de) t.de = t.n;
    t.n = LANG === 'de' ? t.de : (DATA_EN.tile[t.de] || t.de);
  });
}

/* ------------------------------------------------------- Oberflächentexte (en) */
const UI_EN = {
  /* --- Namen und Zeichen, die gleich bleiben (damit sie nicht als Lücke gemeldet werden) */
  'Hochzeivilization': 'Hochzeivilization', 'Bot': 'Bot', '👥': '👥',
  '🇩🇪': '🇩🇪', '🇬🇧': '🇬🇧', '⚔︎': '⚔︎',

  /* --- Menü */
  'Neues Spiel': 'New game',
  'Spiel fortsetzen': 'Continue game',
  'Karte bearbeiten': 'Edit map',
  'Regeln & Technologien': 'Rules & technologies',
  'Spielstand laden': 'Load save',
  '%s · nur online': '%s · online only',

  /* --- Aufbau */
  'Vier Reiche': 'Four empires',
  'Drei Reiche': 'Three empires',
  '1 gegen 1': '1 vs 1',
  'Karte': 'Map',
  'Mensch': 'Human',
  'Fähigkeit': 'Ability',
  'Ereignisstärke': 'Event strength',
  'Marathon': 'Marathon',
  'Marathon · Fähigkeiten draften': 'Marathon · draft abilities',
  'Fähigkeiten wählen': 'Choose abilities',
  'Marathonkarte (%s × %s)': 'Marathon map (%s × %s)',
  'Nicht am Zug.': 'Not your turn.',
  'Diese Fähigkeit liegt nicht zur Wahl.': 'This ability is not available.',
  '%s wählt Fähigkeit %s von 2.': '%s chooses ability %s of 2.',
  'Bogen': 'Techs',
  '%s · Starttechnologien': '%s · starting technologies',
  'Techs %s günstiger (je Zeitalter, im Marathon doppelt)': 'Techs %s cheaper (by age, doubled in marathon)',
  'Techkosten %s (je Zeitalter, im Marathon doppelt)': 'Tech costs %s (by age, doubled in marathon)',
  'Techkosten %s (je Zeitalter)': 'Tech costs %s (by age)',
  'Startausgleich: +%s Münzen (%s. in der Zugfolge).': 'Starting compensation: +%s coins (position %s in turn order).',
  'Startausgleich: +1 Münze (%s. in der Zugfolge).': 'Starting compensation: +1 coin (position %s in turn order).',
  'Startausgleich: Im allerersten Zug bekommen der Zweite, Dritte und Vierte in der Zugfolge %s, %s bzw. %s Münzen dazu – zu zweit bekommt der Zweite %s.':
    'Starting compensation: on their very first turn, the second, third and fourth in turn order get %s, %s and %s extra coins – with two empires, the second gets %s.',
  '%s von %s Hauptstädten erobert': '%s of %s capitals captured',
  'ohne Hauptstadt': 'without a capital',
  'Militärsieg (Hauptstädte von %s erobert)': 'Military victory (capitals of %s captured)',
  '%s erobert die Hauptstadt von %s – %s von %s Hauptstädten für den Militärsieg.': '%s captures the capital of %s – %s of %s capitals for a military victory.',
  ' · Marathon': ' · marathon',
  '%s: Fähigkeiten %s.': '%s: abilities %s.',
  'Alter Techtree': 'Old tech tree',
  'Spiel beginnen': 'Start game',
  'Plättchenkarte: die offenen Dreiecke liegen gleich, das eigene legt jede*r selbst – Lage wählen, Hauptstadt setzen, verdeckt.':
    'Tile map: the open triangles are placed right away, your own one you place yourself – choose an orientation, set the capital, face down.',
  'Startdreiecke': 'Start triangles',
  'Die inneren Dreiecke liegen alle offen, die Startdreiecke außen daran: zu zweit an zwei gegenüberliegenden Kanten des Sechsecks, zu dritt an jeder zweiten, zu viert an jeder zweiten Außenkante der zehn.':
    'The inner triangles all lie open, the start triangles outside them: with two empires on two opposite edges of the hexagon, with three on every other edge, with four on every other outer edge of the ten.',
  'Zufall': 'Random',
  'Zufällig': 'Random',
  'Zufällige Zivilisation': 'Random civilisation',
  'Zivilisation': 'Civilisation',
  'Wird beim Spielstart ausgelost.': 'Drawn when the game starts.',
  'Eigene Karte': 'Custom map',
  'Mindestens eine menschliche Zivilisation.': 'At least one human civilisation.',

  /* --- Spielbildschirm, Aktionsleiste, Kopfzeile */
  'Runde 1': 'Round 1',
  'letzte Runde (%s)': 'final round (%s)',
  '>%s der Bevölkerung zum Sieg': '>%s of the population to win',
  'Nahrung': 'Food',
  'Münzen': 'Coins',
  'Macht': 'Power',
  'Forschen': 'Research',
  'Forschung': 'Research',
  'Welt': 'World',
  'Protokoll': 'Log',
  'Zug beenden': 'End turn',

  /* --- Legephase */
  'Startplättchen': 'Starting tile',
  'Drehen': 'Rotate',
  'Fertig': 'Done',

  /* --- Protokoll, Regeln und Meldungen aus der Spielmaschine */
  ' (Bot)': ' (bot)',
  '%s Weltwunder mit %s zerstört – nicht wieder baubar.':
    '%s wonders destroyed with %s – cannot be rebuilt.',
  '%s Wissenschaft': '%s science',
  '%s Wissenschaft insgesamt': '%s total research',          // Wortlaut des Autors (v123)
  ' und ': ' and ',
  ' · Mensch vor Bot': ' · human before bot',
  ' · Weltwunder': ' · wonders',
  ' – Nahrung bleibt bei 0.': ' – food stays at 0.',
  ' – bei mehreren Ansprüchen geht der Sieg an den Menschen.': ' – with several claims the win goes to the human.',
  ' – die Bevölkerung kann aus Wissenschaft/Münzen versorgt werden.': ' – the population can be fed from science/coins.',
  '%s erforscht %s (%s).': '%s researches %s (%s).',
  '%s erforscht %s.': '%s researches %s.',
  '%s erforscht die Singularität!': '%s researches the Singularity!',
  '%s erfüllt eine weitere Siegbedingung: %s.': '%s meets another victory condition: %s.',
  '%s erobert %s von %s (Bevölkerung %s).': '%s captures %s from %s (population %s).',
  '%s flankiert und zerstört eine Armee von %s.': '%s flanks and destroys an army of %s.',
  '%s hat ein Weltwunder der Stufe 3 – Kultursieg zu Beginn des nächsten Zuges.': '%s owns a level 3 wonder – cultural victory at the start of the next turn.',
  '%s meldet ebenfalls einen Sieg an – am Rundenende entscheiden Punkte.': '%s also claims a victory – points decide at the end of the round.',
  '%s zerstört %s von %s.': '%s destroys %s of %s.',
  '%s übernimmt %s Weltwunder:': '%s takes over %s wonders:',
  '%s übernimmt %s freistehende(s) Weltwunder.': '%s takes over %s free-standing wonder(s).',
  '%s: %s auf %s/%s (%s Münzen).': '%s: %s on %s/%s (%s coins).',
  '%s: %s kopiert (%s, %s Münzen).': '%s: copied %s (%s, %s coins).',
  '%s: %s kopiert (Internet, gratis).': '%s: copied %s (Internet, free).',
  '%s: %s zerstört – kann nicht wieder gebaut werden.': '%s: %s destroyed – cannot be rebuilt.',
  '%s: +%s Macht für %s Münzen → %s.': '%s: +%s power for %s coins → %s.',
  '%s: +15 Macht (Das Pentagon).': '%s: +15 power (The Pentagon).',
  '%s: +40 Münzen (Canal du Midi).': '%s: +40 coins (Canal du Midi).',
  '%s: Armee %s → %s/%s.': '%s: army %s → %s/%s.',
  '%s: Armee gebaut (%s Münzen) – muss die Stadt noch verlassen.': '%s: army built (%s coins) – it still has to leave the city.',
  '%s: Armee zieht nach %s/%s.': '%s: army moves to %s/%s.',
  'Kontrollzone – sie hält für diesen Zug an.': 'Zone of control – it stops for this turn.',
  'Kontrollzone – die Armee hält für diesen Zug an.': 'Zone of control – the army stops for this turn.',
  'Kontrollzone – hält bis zum nächsten Zug': 'zone of control – stopped until next turn',
  'Bewegung %s': 'Movement %s',
  'Nur in eigenem oder neutralem Gebiet.': 'Only in your own or neutral territory.',
  'Schon vorhanden.': 'Already built.',
  'Interner Fehler (%s): %s – das Spiel läuft weiter. Bitte melden.': 'Internal error (%s): %s – the game continues. Please report it.',
  'Interner Fehler – das Spiel läuft weiter. Näheres im Protokoll.': 'Internal error – the game continues. Details in the log.',
  'KI-Zug': 'AI turn',
  'Bot-Zug': 'bot turn',
  'Zugwechsel': 'change of turn',
  'Zugbeginn': 'start of turn',
  'Kampf': 'combat',
  '%s: Atomschlag auf %s/%s – %s Armee(n) zerstört.': '%s: nuclear strike on %s/%s – %s army/armies destroyed.',
  '%s: Barbaren mit Macht %s greifen %s an.': '%s: barbarians with power %s attack %s.',
  '%s: Beutezüge ergeben %s (%s) – gutgeschrieben zu Beginn der nächsten Runde.': '%s: raids yield %s (%s) – credited at the start of the next round.',
  '%s: Bevölkerung in %s geopfert → +%s Münzen.': '%s: population in %s sacrificed → +%s coins.',
  '%s: Bürgerkrieg zerstört %s Armee(n).': '%s: civil war destroys %s army/armies.',
  '%s: Der Apostolische Palast schützt vor dem Ereignis.': '%s: the Apostolic Palace shields you from the event.',
  '%s: Die Pest kostet %s Bevölkerung.': '%s: the plague costs %s population.',
  '%s: %s verliert %s Bevölkerung.': '%s: %s loses %s population.',
  '%s: Feld %s/%s beansprucht.': '%s: claimed tile %s/%s.',
  '%s: Feld %s/%s ist jetzt ein Vulkan (unpassierbar, kein Ertrag).': '%s: tile %s/%s is now a volcano (impassable, no yield).',
  '%s: Machtwert auf 0 zurückgesetzt.': '%s: power value reset to 0.',
  '%s: Raumfahrt – eine Technologie gratis erforschbar.': '%s: spaceflight – one technology can be researched for free.',
  '%s: Siedler gründet %s auf %s/%s.': '%s: settler founds %s on %s/%s.',
  '%s: Siedler zieht auf %s/%s (nächstes siedelbares Feld).': '%s: settler moves to %s/%s (nearest settleable tile).',
  '%s: %s gegründet auf %s/%s (%s Nahrung, Bevölkerung %s).': '%s: %s founded on %s/%s (%s food, population %s).',
  '%s: %s wächst auf %s (%s Nahrung, %s Münzen).': '%s: %s grows to %s (%s food, %s coins).',
  '%s: %s wächst auf %s.': '%s: %s grows to %s.',
  '%s: %s wächst kostenlos auf %s.': '%s: %s grows to %s for free.',
  '%s: %s wächst kostenlos um %s auf %s (%s).': '%s: %s grows by %s to %s for free (%s).',
  '%s: %s gebaut in %s (Stufe %s, %s Münzen).': '%s: %s built in %s (level %s, %s coins).',
  '%s: %s gebaut in %s (Stufe %s).': '%s: %s built in %s (level %s).',
  'Stadt auf %s/%s': 'city at %s/%s',
  '%s: Stonehenge – Weltwunder können nicht zerstört werden.': '%s: Stonehenge – wonders cannot be destroyed.',
  '%s: Sturmflut kostet %s Bevölkerung.': '%s: the storm surge costs %s population.',
  '%s: kein Weltwunder – Erdbeben ohne Folgen.': '%s: no wonder – the earthquake has no effect.',
  '%s: keine Stadt außer der Hauptstadt – kein Vulkan.': '%s: no city besides the capital – no volcano.',
  '%s: keine Stadt außer der Hauptstadt – keine Invasion.': '%s: no city besides the capital – no invasion.',
  '%s: kostenlose Armee in %s – muss die Stadt noch verlassen.': '%s: free army in %s – it still has to leave the city.',
  '%s: kostenloses Wachstum (%s) nicht möglich – Nahrungsgrenze.': '%s: free growth (%s) not possible – food limit.',
  '%s: neue Armee in %s.': '%s: new army in %s.',
  '%s: nächste Runde doppelte Erträge (Taj Mahal).': '%s: double yields next round (Taj Mahal).',
  '%s: verfügbar in %s (%s):': '%s: available in %s (%s):',
  'Armee %s/%s: +%s': 'Army %s/%s: +%s',
  'Armee bauen': 'Build army',
  'Atomwaffen nicht erforscht.': 'Nuclear weapons not researched.',
  'Atomwaffenproteste: Atomwaffen können nicht mehr eingesetzt werden.': 'Anti-nuclear protests: nuclear weapons can no longer be used.',
  'Barbaren vor %s: Angriff %s > Verteidigung %s (Zug %s/2).': 'Barbarians before %s: attack %s > defence %s (turn %s/2).',
  'Barbarenangriff auf %s abgewehrt (Angriff %s ≤ Verteidigung %s). Die Barbaren ziehen ab.': 'Barbarian attack on %s repelled (attack %s ≤ defence %s). The barbarians withdraw.',
  'Barbareninvasion: Stadt': 'Barbarian invasion: city',
  'Belagerung von %s gebrochen (Angriff %s ≤ Verteidigung %s).': 'Siege of %s broken (attack %s ≤ defence %s).',
  'Beute (schon gutgeschrieben)': 'Loot (already credited)',
  'Beutezüge des letzten Zuges: je %s Wissenschaft, Nahrung und Münzen.': 'Raids from the last turn: %s science, food and coins each.',
  'Beutezüge zu Zugende': 'Raids at the end of the turn',
  'Das Spiel endet am Ende dieser Runde (Runde %s).': 'The game ends at the end of this round (round %s).',
  'Diese Quelle ernährt die Bevölkerung nicht.': 'This source does not feed the population.',
  'Die Bevölkerung ist schon vollständig versorgt.': 'The population is already fully fed.',
  'Die große Bibliothek': 'The Great Library',
  'Die letzte Bevölkerung darf nicht geopfert werden.': 'The last population cannot be sacrificed.',
  'Diese Nahrung ist schon ausgegeben.': 'That food has already been spent.',
  'Diese Runde nur noch kostenloses Wachstum.': 'Only free growth left this round.',
  'Diese Runde schon eingesetzt.': 'Already used this round.',
  'Diese Runde schon gewachsen.': 'Already grown this round.',
  'Diese Runde schon per %s kopiert.': 'Already copied via %s this round.',
  'Diese Runde schon kopiert.': 'Already copied this round.',
  'Nicht kopierbar.': 'Not copyable.',
  'Diese Stadt hat diese Runde schon geopfert.': 'This city has already sacrificed this round.',
  'Diese Stadt hat schon zwei Wunder.': 'This city already has two wonders.',
  'Diese Technologie gehört zur Weltwunder-Erweiterung.': 'This technology belongs to the wonders expansion.',
  'Dieses Wunder ist nicht verfügbar.': 'This wonder is not available.',
  'Dort steht eine Stadt.': 'There is a city there.',
  'Dort steht schon eine Armee.': 'There is already an army there.',
  'Dunkles Zeitalter: Diese Runde kann nicht geforscht werden.': 'Dark Age: no research is possible this round.',
  'Eine Armee steht noch in einer Stadt – sie muss erst herausziehen.': 'An army is still inside a city – it has to move out first.',
  'Eine kostenlose Armee wartet noch – sie kommt erst, wenn die Hauptstadt frei ist.': 'A free army is still waiting – it arrives once the capital is clear.',
  'Eine kostenlose Armee wartet noch – sie kommt erst, wenn die Stadt auf %s/%s frei ist.': 'A free army is still waiting – it arrives once the city at %s/%s is clear.',
  'Einkommen: %s Wissenschaft, %s Nahrung, %s Münzen.': 'Income: %s science, %s food, %s coins.',
  'Eisenbahn noch nicht erforscht.': 'Railway not researched yet.',
  'Erdbeben: Wunder (1–%s)': 'Earthquake: wonder (1–%s)',
  'Ereignis: keines (Spalte ins Leere gewürfelt).': 'Event: none (the column die came up empty).',
  'Erst mehr Wunder der Stufe %s bauen (Stufe %s muss seltener bleiben).': 'Build more level %s wonders first (level %s has to stay rarer).',
  'Feld besetzt.': 'Tile occupied.',
  'Feld nicht erreichbar.': 'Tile not reachable.',
  'Forschungssieg (Singularität)': 'Research victory (Singularity)',
  'Fremde Stadt.': 'Not your city.',
  'Gentechnik': 'Genetic engineering',
  'Gentechnik nicht erforscht.': 'Genetic engineering not researched.',
  'Hängende Gärten': 'Hanging Gardens',
  'Kampf um %s: Angriff %s > Verteidigung %s (Zug %s/2).': 'Battle for %s: attack %s > defence %s (turn %s/2).',
  'Kein Feld.': 'No tile.',
  'Kein Reich mit Sieganspruch ist noch im Spiel – es geht weiter.': 'No empire with a victory claim is left in the game – play continues.',
  'Kein Weg dorthin – Gelände oder gegnerische Armeen sperren ihn.':
    'No route there – terrain or enemy armies block it.',
  'Kein Weg dorthin – gegnerisches Gebiet sperrt ihn.':
    'No route there – enemy territory blocks it.',
  'Kein kostenloses Wachstum verfügbar.': 'No free growth available.',
  'Kolonialismus nicht erforscht.': 'Colonialism not researched.',
  'Kultursieg (Weltwunder der Stufe 3)': 'Cultural victory (level 3 wonder)',
  'Macht −%s (1/%s, aufgerundet) → %s.': 'Power −%s (1/%s, rounded up) → %s.',
  'Massenmedien nicht erforscht.': 'Mass media not researched.',
  'Militärsieg (Hauptstadt von %s erobert)': 'Military victory (captured the capital of %s)',
  'Mindestens 3 Felder Abstand zu allen Städten.': 'At least 3 tiles away from every city.',
  'Nahrungsdefizit von %s': 'Food deficit of %s',
  'Zu wenig Nahrungseinkommen.': 'Not enough food income.',
  'Neue Städte wachsen erst nächste Runde.': 'New cities only grow from next round.',
  'Nicht auf Meer.': 'Not on sea.',
  'Nicht auf einem Vulkan.': 'Not on a volcano.',
  'Nicht direkt neben einer gegnerischen Armee.': 'Not right next to an enemy army.',
  'Nicht auf oder direkt neben gegnerischem Gebiet.': 'Not on or right next to enemy territory.',
  'Nicht erreichbar – dafür fehlt Navigation oder Panzerschiff.': 'Not reachable – navigation or an ironclad is missing.',
  'Nicht genug Wissenschaft.': 'Not enough science.',
  'Nicht möglich.': 'Not possible.',
  'Nichts abzugeben.': 'Nothing to give.',
  'Nichts zurückzunehmen.': 'Nothing to take back.',
  'Nur herrenlose Felder können beansprucht werden.': 'Only unowned tiles can be claimed.',
  'Diese Runde schon %s Felder beansprucht.': 'Already claimed %s tiles this round.',
  'Nur in eigener Stadt.': 'Only in your own city.',
  'Ohne Weltwunder-Erweiterung.': 'Without the wonders expansion.',
  'Rad noch nicht erforscht.': 'The wheel is not researched yet.',
  'Runde %s — %s%s': 'Round %s — %s%s',
  'Rückschau': 'Hindsight',
  'Schon erforscht.': 'Already researched.',
  'Siedlerziel auswürfeln (1–%s)': 'Roll settler target (1–%s)',
  'Sklaverei ist mit dem Eintritt in die Moderne obsolet.': 'Slavery became obsolete with the start of the Modern Age.',
  'Sklaverei nicht erforscht.': 'Slavery not researched.',
  'Stadt %s/%s: +%s': 'City %s/%s: +%s',
  'Stonehenge: %s Weltwunder überstehen die Zerstörung von %s.': 'Stonehenge: %s wonders survive the destruction of %s.',
  'Sturmflut: Diese Stadt kann diese Runde nicht wachsen.': 'Storm surge: this city cannot grow this round.',
  'Städte am Meer': 'Cities by the sea',
  'Handelsrouten': 'Trade routes',
  'Wallfahrt': 'Pilgrimage',
  'Mit Bürokratie zählt das doppelt.': 'With Bureaucracy this counts double.',
  'Unbekanntes Wunder.': 'Unknown wonder.',
  'Universität von Oxford': 'University of Oxford',
  'Verfügbare Weltwunder: ': 'Available wonders: ',
  'Verfügbarkeit %s%s': 'Availability %s%s',
  'Vulkanausbruch: Feld (1–%s)': 'Volcanic eruption: tile (1–%s)',
  'Vulkanausbruch: Stadt': 'Volcanic eruption: city',
  'Weltwunder bauen': 'Build wonder',
  'Weltwunder im Stapel': 'World wonders in the pool',
  'Wer bis dahin ebenfalls eine Siegbedingung erfüllt, kommt in den Punktvergleich.': 'Anyone who also meets a victory condition by then joins the points comparison.',
  'Wirtschaftssieg (%s von %s Weltbevölkerung, Schwelle %s)': 'Economic victory (%s of %s world population, threshold %s)',
  'Wissenschaft': 'Science',
  'Wunder auswürfeln (1–%s)': 'Roll wonder (1–%s)',
  'Wunderstadt auswürfeln (1–%s)': 'Roll wonder city (1–%s)',
  'Zu wenig Münzen (%s nötig).': 'Not enough coins (%s needed).',
  'Zu wenig Münzen.': 'Not enough coins.',
  'Zu wenig Nahrung (%s nötig).': 'Not enough food (%s needed).',
  'Zu wenig Nahrung und Münzen.': 'Not enough food and coins.',
  'Zu wenig Nahrung.': 'Not enough food.',
  'die Hauptstadt': 'the capital',
  'eine Stadt': 'a city',
  'flankiert eine gegnerische Armee': 'flanks an enemy army',
  'flankiert einen Angreifer auf %s': 'flanks an attacker on %s',
  'greift eine gegnerische Stadt an': 'attacks an enemy city',
  'kehrt ins eigene Reich zurück': 'returns to its own empire',
  'keine verfügbar → eine auswürfeln (1–%s)': 'none available → roll one (1–%s)',
  'schließt die Belagerung ab': 'completes the siege',
  'stürmt die belagerte Hauptstadt': 'storms the besieged capital',
  '%s · Forschung vor dem Legen': '%s · research before placing',
  '%s: verfügbar (vor dem Legen ausgewürfelt):': '%s: available (rolled before placing):',
  // Bis v121 standen diese auch im englischen Spiel deutsch da (v122): Protokoll, Würfe, Spielende
  'leicht': 'light',
  'hart': 'hard',
  'Wurf': 'Roll',
  'Siedeln': 'Settle',
  'verteidigt %s': 'defends %s',
  'zieht an den Reichsrand': 'moves to the edge of its empire',
  'mehrere gleich gute Ziele (1–%s)': 'several equally good targets (1–%s)',
  'Richtung 1=O 2=SO 3=SW 4=W 5=NW 6=NO': 'Direction 1=E 2=SE 3=SW 4=W 5=NW 6=NE',
  'Technologiefeld (1–4)': 'Technology field (1–4)',
  'Technologie in %s / %s (1–%s)': 'Technology in %s / %s (1–%s)',
  '%s: nichts mehr zu forschen in %s.': '%s: nothing left to research in %s.',
  '%s: Siedler findet keinen Platz.': '%s: the settler finds no site.',
  '%s: Der Koloss stellt zwei kostenlose Armeen.': '%s: the Colossus provides two free armies.',
  'Ereignis: Zeile': 'Event: row',
  'Ereignis: Spalte (%s)': 'Event: column (%s)',
  'Rundenende: %s gewinnt. %s': 'End of the round: %s wins. %s',
  'Rundenende: %s gewinnt nach Punkten (%s)': 'End of the round: %s wins on points (%s)',
  '%s · Punktvergleich am Rundenende: %s': '%s · points at the end of the round: %s',
  'Unbekannte Technologie.': 'Unknown technology.',
  'Zu wenig Mittel.': 'Not enough resources.',
  '%s: %s %s versorgen %s Bevölkerung – Nahrung %s':
    '%s: %s %s feed %s population – food %s',

  /* --- Blätter, Fenster und Meldungen der Oberfläche */
  ' (du)':
    ' (you)',
  ' · Bot':
    ' · bot',
  '%s %s einsetzen':
    'Use %s %s',
  '%s %s zurücknehmen':
    'Take back %s %s',
  '%s könnte sie erforschen':
    '%s could research it',
  '%s%s hat sie erforscht':
    '%s%s has researched it',
  '%s/2 in dieser Stadt':
    '%s/2 in this city',
  '+%s Macht':
    '+%s power',
  'Plättchen ansehen': 'Look at the tile',
  'Alle Plättchen liegen schon.': 'All tiles are already placed.',
  'Andere Reiche':
    'Other empires',
  'Angriffswert %s':
    'Attack value %s',
  'Armee':
    'Army',
  'Armee bewegen':
    'Move army',
  'Atomschlag auf dieses Feld':
    'Nuclear strike on this tile',
  'Atomschlag ausgeführt':
    'Nuclear strike carried out',
  'Atomwaffenproteste: Atomwaffen sind gesperrt.':
    'Anti-nuclear protests: nuclear weapons are blocked.',
  'Barbaren belagern %s Stadt/Städte.':
    'Barbarians are besieging %s city/cities.',
  'Belagerung %s/2':
    'Siege %s/2',
  /* --- Kampf nachspielen (v90) */
  '%s Kämpfe – Tippen auf die Karte überspringt': '%s fights – tap the map to skip',
  '%s Kämpfe': '%s fights',
  'Armee zerstört': 'army destroyed',
  'hält': 'holds',
  'Stadt zerstört': 'city destroyed',
  'erobert': 'captured',
  'Belagerung gebrochen': 'siege broken',
  'Bev.':
    'Pop.',
  'Bevölkerung':
    'Population',
  'Bevölkerung opfern':
    'Sacrifice population',
  'Bevölkerungswachstum':
    'Grow population',
  'Bewegung 1/10 Punkt · Handelsroute +%s':
    'movement 1/10 point · trade route +%s',
  'Bewegung ½ Punkt · Handelsroute +%s':
    'movement ½ point · trade route +%s',
  'Bleibt nutzbar':
    'Left to use',
  'Bürgerkrieg: auch mit Nahrung zahlbar':
    'civil war: can also be paid with food',
  'Das Land produziert':
    'The land produces',
  'Das Orakel sieht für die nächste Runde: %s':
    'The Oracle sees for next round: %s',
  'Datei nicht lesbar':
    'File not readable',
  'Davon aus %s bestritten':
    'Of that, %s covers',
  'Deine Armeen in Reichweite: %s · Angriffswert %s':
    'Your armies in range: %s · attack value %s',
  'Nächstes Wunder: %s': 'Next wonder: %s',
  'Der Apostolische Palast schützt dich davor.':
    'The Apostolic Palace shields you from it.',
  'Die Bevölkerung isst (%s)':
    'The population eats (%s)',
  'Eine beliebige Technologie desselben Feldes aus einem früheren Zeitalter, kostenlos.':
    'Any technology of the same field from an earlier age, for free.',
  'Eisenbahn bauen':
    'Build railway',
  'Eisenbahn noch nicht erforscht':
    'railway not researched yet',
  'Ereignis: %s':
    'Event: %s',
  'Erst die Hauptstadt setzen.':
    'Set the capital first.',
  'Ertrag nächster Zug':
    'Yield next turn',
  'Feld beanspruchen':
    'Claim tile',
  'Für diese Spielerzahl gibt es keine Plättchenkarte.':
    'There is no tile map for this number of players.',
  'Melden Mensch und Bot in derselben Runde einen Sieg an, gewinnt der Mensch – auch mit weniger Punkten.':
    'If a human and a bot both claim a victory in the same round, the human wins – even with fewer points.',
  'Hauptstadt auf ein markiertes Feld tippen':
    'tap a highlighted tile to place the capital',
  'Hauptstädte nur auf Land.':
    'Capitals on land only.',
  'Hier lässt sich nichts weiter bauen.':
    'Nothing more can be built here.',
  'Karte geladen':
    'Map loaded',
  'Karte gespeichert':
    'Map saved',
  'Kein Ereignis in dieser Runde':
    'No event this round',
  'Keine Aktionen in dieser Runde.':
    'No actions this round.',
  'Keine Wunder verfügbar.':
    'No wonders available.',
  'Kostenlos wachsen':
    'Grow for free',
  'Nahrung diese Runde':
    'Food this round',
  'Nahrungsdefizit %s – Nahrung bleibt bei 0.':
    'Food deficit %s – food stays at 0.',
  '%s gratis': '%s free',
  'Zug beenden?': 'End turn?',
  'Noch möglich: %s.': 'Still possible: %s.',
  'Freie Forschung': 'Free research',
  'Zurück': 'Back',
  'Nur auf Land – und nicht so nah an einem fremden Startplättchen.':
    'On land only – and not that close to another starting tile.',
  'Nur auf dem eigenen Plättchen.':
    'Only on your own tile.',
  'Punkte':
    'Points',
  'Reich':
    'Empire',
  'Runde %s':
    'Round %s',
  'Rückschau: eine Technologie aus %s, früheres Zeitalter, kostenlos':
    'Hindsight: one technology from %s, earlier age, free',
  'Spiel beenden':
    'Quit game',
  'Spielstand exportieren':
    'Export save',
  'Spielstand geladen':
    'Save loaded',
  'Stadt gründen':
    'Found city',
  'Straße bauen':
    'Build road',
  'Stufe %s':
    'Level %s',
  'Summe':
    'Total',
  'Technologien kopieren':
    'Copy technologies',
  'Techs':
    'Techs',
  'Ungedeckt: %s – die Nahrung bleibt bei 0, die Bevölkerung nimmt keinen Schaden.':
    'Uncovered: %s – food stays at 0, the population takes no harm.',
  'Es fehlen %s – erst decken.': '%s missing – cover that first.',
  'Erst die Bevölkerung versorgen: %s Nahrung fehlen.': 'Feed your population first: %s food missing.',
  'Weiter':
    'Continue',
  'Wunder':
    'Wonders',
  'Zurück zum Menü':
    'Back to the menu',
  'Tipp':
    'Tip',
  'diese Runde schon eingesetzt':
    'already used this round',
  'diese Runde schon geopfert':
    'already sacrificed this round',
  'diese Stadt hat schon zwei Wunder':
    'this city already has two wonders',
  'durch Atomwaffenproteste dauerhaft gesperrt':
    'permanently blocked by anti-nuclear protests',
  'freistehend':
    'free-standing',
  'gratis':
    'free',
  'hier liegt schon eine Eisenbahn':
    'there is already a railway here',
  'keines':
    'none',
  'nichts baubar (Münzen oder Stufenregel)':
    'nothing buildable (coins or level rule)',
  'nur herrenlose Felder':
    'unowned tiles only',
  'obsolet – seit der Moderne nicht mehr nutzbar':
    'obsolete – unusable since the Modern Age',
  'und':
    'and',
  'zerstört alle Armeen hier und ringsum, auch eigene':
    'destroys every army here and around, including your own',

  /* --- Kurzregeln */
  'Aktionen in beliebiger Reihenfolge, beliebig oft.':
    'Actions in any order, as often as you like.',
  'Alle Technologien':
    'All technologies',
  'Alt. %s':
    'Alt. %s',
  'Die Nahrungsproduktion darf nicht negativ werden: Wachstum wird blockiert, sobald das Einkommen dadurch unter 0 fiele – gerechnet auf dem dauerhaften Wert, ein Ereignis dieser Runde zählt dafür nicht. Gentechnik und Massenmedien heben die Grenze auf: zu Zugbeginn ernährt jede Münze drei Bevölkerung, jede Wissenschaft eine – höchstens bis zur Höhe dessen, was die Bevölkerung isst, also kein allgemeiner Umtausch. Fehlt Nahrung, kommt das vor jeder anderen Aktion. Gentechnik bringt zusätzlich Nahrung ins Einkommen: je vier Wissenschaft eine.':
    'Food production must not go negative: growth is blocked as soon as income would fall below 0 – measured on the permanent value, an event of this round does not count. Genetic engineering and mass media lift that limit: at the start of your turn each coin feeds three population and each science one – at most up to what the population eats, so no general exchange. If food is missing, this comes before any other action. Genetic engineering also adds food to your income: one food per four science.',
  'Einkommen aus allen Feldern rund um deine Städte plus Bevölkerung.':
    'Income from all tiles around your cities plus population.',
  'Ereignisse (Erweiterung)':
    'Events (expansion)',
  'Feld':
    'Tile',
  'Ertragstechnologien nennen, was ein Feld bzw. jede Bevölkerung damit insgesamt bringt. Für dasselbe Gelände und denselben Ertrag zählt nur die beste: Mit Mathematik bringt Wald 1 Wissenschaft, mit Elektrizität 2, mit Künstlicher Intelligenz 3 – auch mit allen dreien.':
    'Yield technologies state what a tile, or each population, then yields in total. For the same terrain and the same yield only the best one counts: with Mathematics a forest yields 1 science, with Electricity 2, with Artificial intelligence 3 – even with all three.',
  'Geländeerträge je Feld':
    'Terrain yields per tile',
  'Grund':
    'Base',
  'Handelsrouten: jede eigene Stadt außer der Hauptstadt, die über einen durchgehenden Weg mit ihr verbunden ist, bringt +%s auf alle drei Erträge – über eine reine Eisenbahn +%s. Gemischte Strecken zählen als Straße. Der Weg darf durch herrenloses und fremdes Gebiet führen; nur eine fremde Stadt unterbricht ihn.':
    'Trade routes: every city of yours except the capital that is connected to it by an unbroken road yields +%s on all three yields – via a pure railway +%s. Mixed routes count as road. The route may run through unclaimed and foreign territory; only a foreign city breaks it.',
  'Bewegung, Straßen und Eisenbahn':
    'Movement, roads and railways',
  'Jede Armee hat je Zug 3 Bewegungspunkte (mit Panzerschiff 6, mit Luftwaffe 9); ein Schritt aufs Nachbarfeld kostet 1 – oder den Rest, wenn weniger übrig ist. Armeen ziehen nicht auf Städte und nicht auf andere Armeen. Eine Armee, die in einer Stadt entsteht, muss sie im selben Zug verlassen.':
    'Each army has 3 movement points per turn (6 with Ironclad, 9 with Air force); a step to a neighbouring tile costs 1 – or whatever is left, if that is less. Armies never move onto cities or onto other armies. An army that appears in a city must leave it in the same turn.',
  'Straßen (ab Rad) und Eisenbahnen (ab Eisenbahn, auch ohne Rad) baust du, indem du ein Feld antippst – auf Land, in deinem Gebiet oder auf herrenlosen Feldern, nicht auf Städten. Straße 1 Münze, Eisenbahn 2 Münzen, auf einer Straße 1.':
    'You build roads (from The wheel) and railways (from Railway, no wheel needed) by tapping a tile – on land, in your territory or on unclaimed tiles, not on cities. Road 1 coin, railway 2 coins, 1 on a road.',
  'Ein Schritt kostet ½, wenn beide Felder mindestens eine Straße haben, und 1/10, wenn beide eine Eisenbahn haben. Ein Stadtfeld zählt als Straße bzw. Eisenbahn, sobald ein Nachbarfeld eine hat. Straßen und Eisenbahnen gehören niemandem – auch gegnerische Armeen fahren darauf.':
    'A step costs ½ when both tiles have at least a road, and 1/10 when both have a railway. A city tile counts as road or railway as soon as a neighbouring tile has one. Roads and railways belong to no one – enemy armies use them too.',
  'Kontrollzone (Schießpulver)':
    'Zone of control (Gunpowder)',
  'Mit Schießpulver hat jede deiner Armeen eine Kontrollzone: die sechs Felder ringsum, mit Raketentechnik auch den zweiten Ring. Mit Burgenbau gilt das auch für deine Städte.':
    'With Gunpowder each of your armies has a zone of control: the six tiles around it, with Rocketry the second ring too. With Castles the same holds for your cities.',
  'Eine fremde Armee, die ein Feld in einer Kontrollzone betritt, hält dort an: Ihre übrige Bewegung verfällt für diesen Zug, auch auf Straße und Eisenbahn. Durch eine Kontrollzone kommt sie also nicht hindurch – eine Straße oder Eisenbahn, die hindurchführt, ist für sie dort unterbrochen.':
    'A foreign army that enters a tile in a zone of control stops there: its remaining movement is lost for this turn, on roads and railways too. So it cannot pass through a zone of control – a road or railway running through one is cut there for that army.',
  'Eine Armee, die ihren Zug in einer Kontrollzone beginnt, darf heraus; betritt sie dabei wieder ein Feld einer Kontrollzone, hält sie dort an. Die Luftwaffe ignoriert Kontrollzonen. Handelsrouten unterbrechen sie nicht.':
    'An army that starts its turn in a zone of control may move out; if it enters a zone-of-control tile again on the way, it stops there. The Air force ignores zones of control. They do not cut trade routes.',
  'Kampf: Angriff = Macht je Armee, Verteidigung = Bevölkerung + benachbarte Armeen, in der Hauptstadt doppelt. Zwei Züge in Folge stärker → Stadt erobert.':
    'Combat: attack = power per army, defence = population + adjacent armies, double in the capital. Stronger two turns in a row → city captured.',
  'Kosten 10/20/30/40 … für das 1./2./3./4. Wunder. Stufe 2 muss seltener sein als Stufe 1, Stufe 3 seltener als Stufe 2. Je Stadt zwei Wunder. Ein Wunder der Stufe 3 gewinnt zu Beginn des nächsten Zuges.':
    'Cost 10/20/30/40 … for your 1st/2nd/3rd/4th wonder. Level 2 must stay rarer than level 1, level 3 rarer than level 2. Two wonders per city. A level 3 wonder wins at the start of your next turn.',
  'Kosten links, Wirkung rechts. Verfügbar wird eine Technologie erst, wenn sie ausgewürfelt ist.':
    'Cost on the left, effect on the right. A technology only becomes available once it has been rolled.',
  'Kurzregeln':
    'Rules in brief',
  'Macht halbiert sich (aufgerundet).':
    'Power halves (rounded up).',
  'Ressourcen gelten nur für den laufenden Zug – nur Macht bleibt liegen. 2 Münzen zählen als 1 Nahrung oder 1 Wissenschaft.':
    'Resources only count for the current turn – only power carries over. 2 coins count as 1 food or 1 science.',
  'Sieg':
    'Victory',
  'Sieg: Singularität · mehr als %s der Weltbevölkerung (UN %s, Theologie %s; geprüft am Ende jeder Runde, wenn alle gleich oft gezogen haben – dann endet das Spiel sofort) · gegnerische Hauptstadt · Weltwunder der Stufe 3. Außer beim Militärsieg endet das Spiel erst am Rundenende; mehrere Ansprüche entscheiden Punkte (Bevölkerung + Wunder + Technologien).':
    'Victory: Singularity · more than %s of the world population (UN %s, Theology %s; checked at the end of every round, when everyone has had the same number of turns – the game then ends at once) · an enemy capital · a level 3 wonder. Except for a military victory the game only ends at the end of the round; if several claim it, points decide (population + wonders + technologies).',
  'Stadt (je Bevölkerung)':
    'City (per population)',
  'Weltwunder (Erweiterung)':
    'Wonders (expansion)',
  'Zivilisationen — je drei wählbare Fähigkeiten (Bots haben keine)':
    'Civilisations — three selectable abilities each (bots have none)',
  'Zu Rundenbeginn wird gewürfelt: Zeile, dann Spalte. Hart trifft jede Runde, leicht etwa jede zweite. Bots sind nie betroffen.':
    'At the start of a round you roll: row, then column. Hard hits every round, light roughly every other one. Bots are never affected.',
  'Zugablauf':
    'Turn sequence',



  'Eisenbahn': 'Railway',
  'Straße': 'Road',
  '(%s offen)': '(%s open)',

  'Mit Ereignissen – das erste fällt zu Beginn der ersten Runde.': 'With events – the first one comes at the start of round one.',
  'ausgeschieden': 'eliminated',

  /* --- Kartenansichten (v75): Gründungsmodus, Machtringe (der Umschalter „Erträge" ist seit v87 weg) */
  'Ringe auf der Karte, ein Teilstück je Punkt: in der Farbe des Besitzers seine Verteidigung bzw. sein Machtwert, in fremder Farbe der Angriff bzw. die Flankierer. Überwiegt ein fremder Anteil, läuft die Belagerung bzw. fällt die Armee – bei Gleichstand hält der Verteidiger. Über %s Punkte nur noch als Anteil.':
    'Rings on the map, one segment per point: the owner’s colour is its defence or power value, other colours are attackers or flankers. If another share is larger, the siege runs or the army falls – on a tie the defender holds. Above %s points only the share is shown.',
  'Rot umrandet: ein anderes Feld bringt von etwas mehr und von nichts weniger.':
    'Red outline: another spot yields more of something and less of nothing.',

  /* --- KI (js/ki.js): Sitzart im Aufbau, Stufe, Protokoll */
  'KI': 'AI',
  ' (KI)': ' (AI)',
  ' · KI': ' · AI',
  'Die KI spielt nach denselben Regeln wie ein Mensch: sie bezahlt alles, hat ihre Zivilisationsfähigkeit, und Ereignisse treffen sie.':
    'The AI plays by the same rules as a human: it pays for everything, has its civilization ability, and events affect it.',
  'KI: %s': 'AI: %s',
  'forscht %s': 'researches %s',
  'Freie Forschung: %s': 'Free research: %s',
  'Rückschau: %s': 'Hindsight: %s',
  'gratis: %s': 'free: %s',
  'kopiert %s': 'copies %s',
  'Stadt wächst': 'city grows',
  'Stadt wächst kostenlos': 'city grows for free',
  'gründet eine Stadt auf %s/%s': 'founds a city at %s/%s',
  'opfert Bevölkerung': 'sacrifices population',
  'beansprucht Feld %s/%s': 'claims tile %s/%s',
  'baut %s': 'builds %s',
  'kauft %s Macht': 'buys %s power',
  'greift die Stadt auf %s/%s an': 'attacks the city at %s/%s',
  'verteidigt die Stadt auf %s/%s': 'defends the city at %s/%s',
  'flankiert eine Armee auf %s/%s': 'flanks an army at %s/%s',
  'baut Straße zur Stadt auf %s/%s': 'builds a road to the city at %s/%s',
  'baut Eisenbahn zur Stadt auf %s/%s': 'builds a railway to the city at %s/%s',

  /* --- Fähigkeiten (v87): Blatt in der Leiste, Sammelaktionen, Kopieren */
  'Fähigkeiten': 'Abilities',
  'Diese Runde schon genutzt.': 'Already used this round.',
  // Freie Forschung (v101): zweimal je Partie
  'Gerade ist keine passende Technologie verfügbar.': 'No suitable technology is available right now.',
  'Gerade nichts offen. Jede Technologie ab dem Mittelalter, die du erforschst, bringt hier eine kostenlose aus einem früheren Zeitalter desselben Feldes – nur im selben Zug.':
    'Nothing open right now. Every technology from the Middle Ages on that you research brings a free one here from an earlier age of the same field – in the same turn only.',
  'Kostenlose Technologie': 'Free technology',
  'Wachstum': 'Growth',
  'Alle Städte kostenlos wachsen': 'Grow all cities for free',
  'Alle Städte wachsen': 'Grow all cities',
  'Gewachsen: %s von %s Städten.': 'Grown: %s of %s cities.',
  '1 Stadt': '1 city',
  '%s Städte': '%s cities',
  '%s von %s Städten': '%s of %s cities',
  'übrige: %s': 'others: %s',
  'Keine Stadt.': 'No city.',
  'In allen Städten opfern': 'Sacrifice in all cities',
  'je 1 Bevölkerung': '1 population each',
  'Geopfert: %s Bevölkerung, +%s Münzen.': 'Sacrificed: %s population, +%s coins.',
  'Nichts zu kopieren – kein anderes Reich hat eine Technologie, die dir fehlt.':
    'Nothing to copy – no other empire has a technology you lack.',

  /* --- Karteneditor */
  'Größe': 'Size',
  'Exportieren': 'Export',
  'Importieren': 'Import',
  'Zurücksetzen': 'Reset',
  'Zeilen': 'Rows',
  'Spalten': 'Columns',
  'hochzeiv-karte.json': 'hochzeiv-map.json',
  'hochzeiv-spielstand.json': 'hochzeiv-save.json',
  // title und aria-label aus index.html
  'Schließen': 'Close',

  /* --- Züge von KI und Bots nachspielen (v94) */
  '%s gründet %s Städte': '%s founds %s cities',
  '%s gründet eine Stadt': '%s founds a city',
  '%s baut %s Armeen': '%s builds %s armies',
  '%s baut eine Armee': '%s builds an army',
  '%s zieht %s Armeen': '%s moves %s armies',
  '%s zieht eine Armee': '%s moves an army',
  '%s erhält eine kostenlose Armee': '%s receives a free army',
  '%s lässt %s Städte wachsen': '%s grows %s cities',
  '%s lässt eine Stadt wachsen': '%s grows a city',
  '%s opfert Bevölkerung': '%s sacrifices population',
  '%s baut Eisenbahn': '%s builds railways',
  '%s baut Straßen': '%s builds roads',
  '%s baut eine Straße': '%s builds a road',
  '%s beansprucht Land': '%s claims land',
  '%s baut %s': '%s builds %s',
  '%s erforscht %s': '%s researches %s',
  '%s kopiert %s': '%s copies %s',
  '%s kauft Macht – jetzt %s': '%s buys power – now %s',
  '%s zündet einen Atomschlag': '%s launches a nuclear strike',
  'Tippen auf die Karte überspringt': 'Tap the map to skip',
  /* Einstellung (v95): Auswahl statt Häkchen */
  'Animationen': 'Animations',
  'Stadtnamen': 'City names',
  // Analysebrett (v115)
  'Analysebrett': 'Analysis board',
  'Zum Anfang': 'To the start',
  'Schritt zurück': 'Step back',
  'Schritt vor': 'Step forward',
  'Zum Ende': 'To the end',
  'Variante löschen': 'Delete variation',
  'Analyse beenden': 'Close analysis',
  'An': 'On',
  'Aus': 'Off',
  'Langsam': 'Slow',
  'Schnell': 'Fast',
  'Keine': 'None',

  /* --- Erstes Spiel (v92; seit v118 die vier Stufen, s. v117 unten) */
  'Erstes Spiel': 'First game',

  /* --- v102: Menü, Aufbau, Kopfzeile, Blätter, Spielarten in den Regeln */
  'Regeln': 'Rules',
  'Bots': 'Bots',
  'Beginnt': 'Starts',
  'Ereignisse': 'Events',
  'Weltwunder': 'World wonders',
  'Noch %s von %s': '%s of %s left',
  'Nochmal spielen · %s': 'Play again · %s',
  '%s gewinnt': '%s wins',
  '%s gewinnen gemeinsam': '%s win together',
  'Machtringe auf der Karte': 'Power rings on the map',
  'Spielarten': 'Game modes',
  'Plättchenkarte': 'Tile map',
  'Wirtschaftssieg über %s der Weltbevölkerung (Theologie %s, Vereinte Nationen %s).':
    'Economic victory above %s of the world population (Theology %s, United Nations %s).',
  'Immer die Plättchenkarte.': 'Always the tile map.',
  'Immer die Plättchenkarte aus acht Dreiecken.': 'Always the tile map of eight triangles.',
  'Vier Reiche auf einer Zufallskarte, viermal so groß wie die Originalkarte. Technologien kosten je Zeitalter das %s-Fache, die Singularität %s; Griechenlands Rabatt und die Wissenschaftliche Methode zählen %s-fach. Der Militärsieg verlangt %s eroberte Hauptstädte; eine eroberte ist danach eine gewöhnliche Stadt, ihr altes Reich spielt ohne Hauptstadt weiter. Vor dem ersten Zug draften alle ihre Fähigkeiten: je zwei, in Schlangenreihenfolge.':
    'Four empires on a random map, four times the size of the original map. Technologies cost %s times as much per age, the Singularity %s; Greece\'s discount and the Scientific Method count %s times. A military victory needs %s conquered capitals; a conquered one becomes an ordinary city, and its old empire plays on without a capital. Before the first turn everyone drafts their abilities: two each, in snake order.',
  'Jeder Platz wählt frei, auch zweimal dieselbe Zivilisation; Doppelte bekommen Ziffern und eine eigene Farbe. Gezogen wird in der Reihenfolge der Plätze.':
    'Every seat chooses freely, even the same civilisation twice; duplicates get numerals and a colour of their own. Turns follow the order of the seats.',
  // v111: experimentelle Zivilisationen
  'Experimentelle Zivilisationen': 'Experimental civilisations',
  'Experimentell': 'Experimental',
  'Experimentelle Zivilisationen — im Aufbau zuschaltbar, nicht im Marathon':
    'Experimental civilisations — can be switched on in the setup, not in the Marathon',
  '(nur mit Weltwundern)': '(only with world wonders)',
  'Venedig gründet keine Städte.': 'Venice founds no cities.',
  '%s: +%s Münze.': '%s: +%s coin.',
  '%s: +%s Münzen im ersten Zug.': '%s: +%s coins in the first turn.',
  'Das kann nur China.': 'Only China can do that.',
  'Schon eingesammelt – einmal je Partie.': 'Already collected – once per game.',
  '%s sammelt sofort Einkommen ein: %s Wissenschaft, %s Nahrung, %s Münzen.':
    '%s collects income right away: %s science, %s food, %s coins.',
  'sammelt Einkommen sofort ein': 'collects income right away',
  'Einkommen sofort einsammeln': 'Collect income now',
  'einmal je Partie, zusätzlich zum Einkommen zu Zugbeginn': 'once per game, in addition to the income at the start of your turn',
  'In Runde %s eingesammelt.': 'Collected in round %s.',

  /* --- v117: Erstes Spiel, die vier Stufen (js/lehrgang.js, js/ui/lehrgang.js); v118: Spielende */
  'Kapitel %s: %s': 'Chapter %s: %s',
  'Rückgängig': 'Undo',
  'Rückgängig machen geht nur im Tutorial.': 'You can only undo in the tutorial.',
  'Weiter · %s': 'Next · %s',
  'Sieg: Singularität – das Spiel endet mit der laufenden Runde.': 'Victory: Singularity – the game ends with the current round.',
  'Sieg: mehr als %s der Weltbevölkerung, geprüft am Ende jeder Runde, wenn alle gleich oft gezogen haben.':
    'Victory: more than %s of the world population, checked at the end of each round, once everyone has had the same number of turns.',
  'Sieg: gegnerische Hauptstadt – sofort.': 'Victory: the enemy capital – at once.',
  'In dieser Partie gibt es keinen Forschungssieg.': 'There is no research victory in this game.',
  'Forschung und Expansion': 'Research and expansion',
  'Wachstum und Wirtschaftssieg': 'Growth and economic victory',
  'OK': 'OK',
  'In dieser Partie wachsen Städte nicht.': 'Cities don\'t grow in this game.',
  'In dieser Partie gibt es keine Armeen.': 'There are no armies in this game.',
  'In dieser Partie gibt es keine Macht.': 'There is no power in this game.',
  'Handelsroute +%s': 'Trade route +%s',
  'die Hälfte': 'half',
  'ein Drittel': 'a third',
  'ein Viertel': 'a quarter',
  'ein Sechstel': 'a sixth',
  'für das Doppelte ihrer Kosten in Münzen': 'for twice its cost in coins',
  'für ihre Kosten in Münzen': 'for its cost in coins',
  'kostenlos': 'for free',
  // die Popups der Stufen
  'von Griechenland': 'of Greece',
  'von England': 'of England',
  'von Russland': 'of Russia',
  'des Wikingerreichs': 'of the Vikings',
  'Du bist das Oberhaupt %s und führst dein Volk von der Steinzeit bis zur Singularität.':
    'You are the leader %s and will lead your people from the Stone Age to the Singularity.',
  'Gründe als Erstes eine zweite Stadt.': 'Start by founding a second city.',
  // Kapitel 1 bis 3: die Fenster zu Beginn (Kapitel 3 seit v123, 1 und 2 seit v124, js/ui/lehrkapitel.js)
  'Jeden Zug bekommst du, was die sechs Felder um deine Stadt bringen.': 'Each turn you get what the six tiles around your city yield.',
  '„Stadt gründen“ zeigt, was jedes Feld bringt und was eine Stadt dort kostet.':
    '“Found city” shows what each tile yields and what a city there costs.',
  'Die zweite Stadt kostet %s Nahrung, dann %s,\u00a0%s,\u00a0%s\u00a0… – und dazu die Schritte ab der Hauptstadt.':
    'The second city costs %s food, then %s,\u00a0%s,\u00a0%s\u00a0… – plus the steps from your capital.',
  'Ab dem nächsten Zug bringt auch sie den Ertrag ihrer sechs Felder.': 'From the next turn on, it brings you the yields of its six tiles, too.',
  'Technologien steigern deine Erträge – hier jeden Wald um %s Wissenschaft.': 'Technologies raise your yields – here, every forest by %s science.',
  'Deine erste Technologie eines Zeitalters öffnet das nächste – in ihrer Spalte.': 'Your first technology of an age opens the next age – in its column.',
  'Ein Würfel entscheidet, was dort verfügbar ist: etwa die Hälfte, mindestens eine.': 'A die decides what is available there: about half, at least one.',
  'Fehlt Nahrung oder Wissenschaft, springen Münzen ein: %s für 1.': 'If food or science runs short, coins step in: %s for 1.',
  'Was am Ende deines Zugs übrig ist, verfällt. Der nächste bringt neues Einkommen.': 'What is left at the end of your turn expires. The next turn brings new income.',
  'Je eine Technologie der Moderne pro Spalte, dann die Singularität: Du gewinnst!': 'One Modern Age technology per column, then the Singularity: you win!',
  'Deine Städte können jetzt wachsen: jede einmal je Zug um 1 Bevölkerung.': 'Your cities can now grow: each once per turn, by 1 population.',
  'Jede Bevölkerung bringt 1 Wissenschaft und 1 Münze, isst aber 1 Nahrung.': 'Each population brings 1 science and 1 coin but eats 1 food.',
  'Wachsen kostet je Bevölkerung, die schon da ist, 1 Nahrung und 1 Münze.': 'Growing costs 1 food and 1 coin per population already there.',
  'Fiele dein Nahrungseinkommen unter 0, wächst keine Stadt mehr.': 'If your food income would drop below 0, no city can grow.',
  'Du gewinnst mit mehr als %s der Weltbevölkerung.': 'You win with more than %s of the world population.',
  'Gezählt wird am Rundenende – nach dem Zug deines Gegners.': 'It counts when the round ends – after your opponent\'s turn.',
  'Unter „Forschen“ warten neue Technologien – probiere sie aus.': 'New technologies are waiting under “Research” – try them out.',
  'Überspringen': 'Skip',
  'Armeen baust du in deinen Städten.': 'You build armies in your cities.',
  'Jede Armee zieht bis zu %s Felder je Zug.': 'Each army moves up to %s tiles per turn.',
  'Bevor dein Zug endet, muss jede Armee die Stadt verlassen.': 'Every army must leave the city before your turn ends.',
  'Flankiere eine gegnerische Armee: zwei deiner Armeen auf gegenüberliegenden Seiten.':
    'Flank an enemy army: two of yours on opposite sides.',
  'Endet ein Zug, greifen alle Armeen dieses Reichs von selbst an – hier mit Macht %s gegen %s.':
    'When a player\'s turn ends, all their armies attack automatically – here, power %s against %s.',
  'Deine ist größer – ihre Armee ist zerstört.': 'Yours is higher – their army is destroyed.',
  'Eine Armee neben einer gegnerischen Stadt greift am Ende deines Zugs die Stadt an.': 'An army next to an enemy city attacks the city at the end of your turn.',
  'Deine Macht zählt gegen ihre Bevölkerung: %s gegen %s.': 'Your power counts against its population: %s against %s.',
  'Erfolg: Die Stadt ist belagert. Es zählen nur erfolgreiche Angriffe – zwei in Folge erobern sie.':
    'Success: the city is under siege. Only successful attacks count – two in a row conquer it.',
  'Dann stellt der Gegner in seinem Zug eine Armee neben die Stadt.': 'Then, on their turn, the opponent moves an army next to the city.',
  'Ihre Macht kommt zur Verteidigung dazu: %s + %s = %s.': 'Its power is added to the defence: %s + %s = %s.',
  'Die Belagerung bleibt. Gebrochen ist sie erst, wenn dein nächster Angriff nicht höher als %s ist.':
    'The siege goes on. It is only broken if your next attack is not higher than %s.',
  'Eine zweite Armee verdoppelt deinen Angriff: %s × %s = %s.': 'A second army doubles your attack: %s × %s = %s.',
  'Mehr Macht zählt für jede Armee: %s × %s = %s.': 'More power counts for every army: %s × %s = %s.',
  'Dein Zug endet: der zweite erfolgreiche Angriff in Folge. Die Stadt gehört dir!': 'Your turn ends: the second successful attack in a row. The city is yours!',
  'Sie wird geplündert und verliert dabei %s Bevölkerung.': 'It gets plundered and loses %s population.',
  'Eine Stadt mit höchstens %s Bevölkerung wird dabei zerstört.': 'A city with %s population or less is razed instead.',
  'Eroberst du die gegnerische Hauptstadt, gewinnst du. Sie verteidigt doppelt.':
    'Take the enemy capital and you win. It defends at double strength.',
  'Diese Armee ist deine militärische Präsenz auf der Karte. Eigene Stärke hat sie nicht: Sie kämpft mit deiner Macht ⚔︎ – im Moment %s.':
    'This army is your military presence on the map. It has no strength of its own: it fights with your power ⚔︎ – right now %s.',
  'Macht kaufst du mit Münzen unter „Macht“, %s Münzen je Punkt. Zu Beginn jedes deiner Züge verlierst du %s davon.':
    'You buy power with coins under “Power”, %s coins each. At the start of each of your turns you lose %s of it.',
  'Macht wirkt nur über Armeen – ohne Armee bringt sie nichts. Baue zuerst eine Armee in einer deiner Städte.':
    'Power only works through armies – without an army it does nothing. First build an army in one of your cities.',
  '%s greift %s an: Angriff %s gegen Verteidigung %s. Ist %s im nächsten Zug wieder stärker, fällt die Stadt.':
    '%s is attacking %s: attack %s against defence %s. If %s is stronger again next turn, the city falls.',
  '%s hat %s angegriffen: Angriff %s gegen Verteidigung %s – deine Verteidigung hat gehalten. Zwei Siege in Folge nähmen die Stadt aber ein.':
    '%s attacked %s: attack %s against defence %s – your defence held. But two wins in a row would take the city.',
  'So wehrst du dich: Zieh Armeen neben die Stadt und kaufe Macht – jede Armee daneben zählt deine Macht zur Verteidigung. Oder flankiere den Angreifer und zerstöre ihn.':
    'How to fight back: move armies next to the city and buy power – each army next to it adds your power to the defence. Or flank the attacker and destroy it.',
  '%s hat deine Armee flankiert – von zwei Seiten zugleich.': '%s flanked your army – from two sides at once.',
  'Die Macht von %s (%s) war größer als deine (%s), deshalb ist deine Armee zerstört.':
    'The power of %s (%s) was greater than yours (%s), so your army was destroyed.',
  'Deine Macht (%s) war mindestens so groß wie die von %s (%s), deshalb hat deine Armee gehalten.':
    'Your power (%s) was at least as great as that of %s (%s), so your army held.',
  'Jede Zivilisation hat eine Fähigkeit. Du spielst England mit %s: Jede Stadt am Meer bringt +%s Wissenschaft, Nahrung und Münzen.':
    'Every civilization has an ability. You play England with %s: every city next to the sea brings +%s science, food and coins.',
  'Vor der Partie legst du dein Startplättchen: „%s“ wechselt seine Lage, ein Tipp auf ein markiertes Feld setzt deine Hauptstadt. Mit %s lohnt sich eine Hauptstadt am Meer.':
    'Before the game you place your starting tile: “%s” turns it, and tapping a highlighted tile sets your capital. With %s, a capital by the sea pays off.',
  'Die Fähigkeiten aller Reiche siehst du unter „%s“ – hier unten und im Spiel über den Namen deines Reichs oben links.':
    'You can see every empire\'s ability under “%s” – down here, and in the game via your empire\'s name at the top left.',
  'Der Technologiebogen hat jetzt sein viertes und letztes Feld: %s. Darin stecken viele Sonderwirkungen – billigere Armeen, eine niedrigere Schwelle für den Wirtschaftssieg, weniger Verlust beim Erobern, Spionage und mehr.':
    'The technology board now has its fourth and final field: %s. It holds many special effects – cheaper armies, a lower threshold for the economic victory, smaller losses when conquering, spying and more.',
  // die Erklärungen der neuen Technologien
  'Beim Würfeln um die Verfügbarkeit reicht eine 3 statt einer 4: In jedem Zeitalter, das du danach öffnest, ist jede Technologie mit 2/3 statt 1/2 Chance verfügbar.':
    'A 3 instead of a 4 is enough on the availability roll: in every age you open afterwards, each technology is available with a 2/3 instead of a 1/2 chance.',
  'Wissenschaft kann Münzen bezahlen, 1 zu 1.': 'Science can pay for coins, 1 for 1.',
  'Jede Technologie kostet weniger: %s in der Antike, %s im Mittelalter, %s in der Industrialisierung, %s in der Moderne und %s bei der Singularität.':
    'Every technology costs less: %s in Antiquity, %s in the Middle Ages, %s in the Industrial Age, %s in the Modern Age and %s for the Singularity.',
  'Jede Technologie kostet weniger: %s in der Antike, %s im Mittelalter, %s in der Industrialisierung und %s in der Moderne.':
    'Every technology costs less: %s in Antiquity, %s in the Middle Ages, %s in the Industrial Age and %s in the Modern Age.',
  'Münzen bezahlen Wissenschaft %s zu 1 statt %s zu 1.': 'Coins pay for science %s for 1 instead of %s for 1.',
  'Je %s Wissenschaft deines Einkommens bringen zusätzlich 1 Nahrung. Und zu Zugbeginn kann Wissenschaft deine Bevölkerung ernähren, 1 zu 1 – Wachstum endet dann nicht mehr bei 0 Nahrung.':
    'Every %s science of your income also brings 1 food. And at the start of your turn, science can feed your population 1 for 1 – growth then no longer stops at 0 food.',
  'Tippe auf ein Feld zwischen deinen Städten und baue dort für 1 Münze eine Straße. Verbindet eine durchgehende Straße eine Stadt mit deiner Hauptstadt, bringt diese Handelsroute jeden Zug +%s Wissenschaft, Nahrung und Münzen.':
    'Tap a tile between your cities and build a road there for 1 coin. Once an unbroken road connects a city with your capital, this trade route brings +%s science, food and coins every turn.',
  'Jede Stadt kann einmal mehr je Zug wachsen.': 'Each city can grow one more time per turn.',
  'Münzen bezahlen Nahrung %s zu 1 statt %s zu 1.': 'Coins pay for food %s for 1 instead of %s for 1.',
  'Jede Stadt kann einmal mehr je Zug wachsen – kostenlos.': 'Each city can grow one more time per turn – for free.',
  'Eisenbahnen baust du wie Straßen, für 2 Münzen (auf einer Straße für 1). Verbindet eine durchgehende Eisenbahn eine Stadt mit deiner Hauptstadt, bringt diese Handelsroute jeden Zug +%s statt +%s Wissenschaft, Nahrung und Münzen.':
    'You build railways like roads, for 2 coins (1 on a road). Once an unbroken railway connects a city with your capital, this trade route brings +%s instead of +%s science, food and coins every turn.',
  'Wachsen kostet keine Münzen mehr, und jede Stadt kann einmal mehr je Zug wachsen.':
    'Growing no longer costs coins, and each city can grow one more time per turn.',
  'Zum Flankieren brauchst du keine gegenüberliegenden Seiten mehr: Zwei beliebige deiner Armeen neben einer gegnerischen Armee genügen.':
    'Flanking no longer needs opposite sides: any two of your armies next to an enemy army will do.',
  'Zu Beginn deines Zugs verlierst du nur noch %s deiner Macht statt %s.': 'At the start of your turn you lose only %s of your power instead of %s.',
  'Jede deiner Armeen greift Städte mit %s mehr an.': 'Each of your armies attacks cities with %s more.',
  'Jede deiner Städte verteidigt mit %s mehr – deine Hauptstadt mit %s.': 'Each of your cities defends with %s more – your capital with %s.',
  'In jeder deiner Städte steht eine unbewegliche Armee: Sie zählt deine Macht zur Verteidigung der Stadt und flankiert gegnerische Armeen neben ihr mit.':
    'Each of your cities holds an immobile army: it adds your power to the city\'s defence and helps flank enemy armies next to it.',
  'Macht kostet %s statt %s Münzen.': 'Power costs %s instead of %s coins.',
  'Deine Armeen haben eine Kontrollzone: Eine gegnerische Armee, die ein Feld daneben betritt, muss dort für diesen Zug anhalten.':
    'Your armies have a zone of control: an enemy army that enters a tile next to one must stop there for this turn.',
  'Deine Armeen ziehen %s statt %s Felder weit – auch auf das und über das Meer.':
    'Your armies move %s instead of %s tiles – also onto and across the sea.',
  'Deine Armeen greifen Städte mit doppelter Stärke an.': 'Your armies attack cities with double strength.',
  'Deine Städte verteidigen mit %s mehr je Bevölkerung.': 'Your cities defend with %s more per population.',
  'Deine Armeen ziehen %s Felder weit und überfliegen alle Hindernisse – auch gegnerische Armeen und Städte; nur anhalten dürfen sie dort nicht.':
    'Your armies move %s tiles and fly over every obstacle – even enemy armies and cities; they just cannot stop there.',
  'Deine Armeen reichen zwei Ringe weit: Sie greifen an, verteidigen und flankieren aus bis zu 2 Feldern Entfernung.':
    'Your armies reach two rings: they attack, defend and flank from up to 2 tiles away.',
  'Einmal je Runde kannst du auf ein beliebiges Feld tippen und einen Atomschlag auslösen: Alle Armeen darauf und ringsum werden zerstört – auch deine.':
    'Once per round you can tap any tile and launch a nuclear strike: all armies on it and around it are destroyed – yours too.',
  'Deine Armeen können übers Meer ziehen (anhalten dürfen sie dort nicht), und neue Städte lassen sich übers Meer erreichen.':
    'Your armies can move across the sea (but not stop there), and new cities can be reached across the sea.',
  'Armeen kosten %s statt %s Münzen je Armee – deine nächste %s statt %s.':
    'Armies cost %s instead of %s coins per army – your next one %s instead of %s.',
  'Jede Stadt mit mindestens 2 Bevölkerung kann einmal je Zug 1 Bevölkerung für %s Münzen opfern (Stadt antippen). Mit deiner ersten Technologie der Moderne ist damit Schluss.':
    'Once per turn, every city with at least 2 population can sacrifice 1 population for %s coins (tap the city). Your first Modern Age technology ends this.',
  'Eine eroberte Stadt verliert keine Bevölkerung mehr.': 'A conquered city loses no population at all.',
  'Eine eroberte Stadt verliert nur %s statt %s Bevölkerung.': 'A conquered city loses only %s instead of %s population.',
  'Einmal je Runde kannst du eine Technologie kopieren, die ein anderes Reich hat – %s (unter „Fähigkeiten“).':
    'Once per round you can copy a technology another empire has – %s (under “Abilities”).',
  'Deine Hauptstadt bringt das Doppelte – samt Umland, Handelsrouten, Ökologie, Gentechnik und beanspruchten Feldern.':
    'Your capital yields double – including the tiles around it, trade routes, Ecology, Genetic engineering and claimed tiles.',
  'Neue Städte kosten nichts mehr für die Entfernung zur Hauptstadt.': 'New cities no longer cost anything for their distance from your capital.',
  'Für den Wirtschaftssieg reicht mehr als %s der Weltbevölkerung statt %s.':
    'The economic victory needs only more than %s of the world population instead of %s.',
  '%s-mal je Runde kannst du ein herrenloses Feld kostenlos beanspruchen (antippen): Es bringt dir dann seinen Ertrag, und dort darfst du auch ohne Weg gründen.':
    '%s times per round you can claim an unowned tile for free (tap it): it then yields for you, and you may found a city there even without a path.',
  'Zu Beginn deines Zugs können Münzen deine Bevölkerung ernähren: 1 Münze ernährt %s. Wachstum endet dann nicht mehr bei 0 Nahrung.':
    'At the start of your turn, coins can feed your population: 1 coin feeds %s. Growth then no longer stops at 0 food.',
  'Je 2 Bevölkerung in deinem ganzen Reich bringen +1 Wissenschaft, Nahrung und Münzen.':
    'Every 2 population in your whole empire brings +1 science, food and coins.',
  'Jedes deiner Weltwunder bringt jeden Zug +%s Wissenschaft, Nahrung und Münzen.':
    'Each of your world wonders brings +%s science, food and coins every turn.',
  'Weltwunder kosten dich weniger: das nächste %s statt %s Münzen.': 'World wonders cost you less: the next one %s instead of %s coins.',
  'Deine Armeen ziehen je eigenem Weltwunder 1 Feld weiter.': 'Your armies move 1 tile further for each world wonder you own.',
  'Jedes Weltwunder, das du baust, bringt dir eine kostenlose Technologie – aus einem Zeitalter, das in ihrem Feld schon offen ist.':
    'Every world wonder you build brings you a free technology – from an age that is already open in its field.',
  'Erforschbar, sobald du in jedem Feld eine Technologie der Moderne hast. Damit gewinnst du am Ende der laufenden Runde.':
    'Can be researched once you have a Modern Age technology in every field. It wins you the game at the end of the current round.',
  'Jedes Grasland um deine Städte bringt %s.': 'Every grassland tile around your cities brings %s.',
  'Jeder Wald um deine Städte bringt %s.': 'Every forest around your cities brings %s.',
  'Jedes Gebirge um deine Städte bringt %s.': 'Every mountain tile around your cities brings %s.',
  'Jeder Fluss um deine Städte bringt %s.': 'Every river around your cities brings %s.',
  'Jedes Meerfeld um deine Städte bringt %s.': 'Every sea tile around your cities brings %s.',
  'Jede Bevölkerung bringt %s.': 'Every population brings %s.',
  '%s statt %s': '%s instead of %s',
  '%s Nahrung': '%s food',
  '%s Münze': '%s coin',
  '%s Münzen': '%s coins',
  'Du hast schon etwas mindestens ebenso Gutes.': 'You already have something at least as good.',
};
const MISSING = new Set();
/* Übersetzt einen deutschen Satz. Platzhalter `%s` werden der Reihe nach ersetzt. */
function T(de, ...args) {
  let out = de;
  if (LANG !== 'de') {
    const tbl = LANG === 'en' ? UI_EN : null;
    if (tbl && Object.prototype.hasOwnProperty.call(tbl, de)) out = tbl[de];
    else MISSING.add(de);
  }
  args.forEach(a => { out = out.replace('%s', a); });
  return out;
}
const missingStrings = () => [...MISSING];
const clearMissing = () => MISSING.clear();

function setLang(k, opts) {
  if (!LANGS.some(l => l.k === k)) return LANG;
  LANG = k;
  applyDataLang();
  if (!(opts && opts.quiet)) {
    try { localStorage.setItem(LANG_KEY, k); } catch { /* privater Modus */ }
  }
  return LANG;
}
function initLang() {
  let k = 'de';
  try { k = localStorage.getItem(LANG_KEY) || 'de'; } catch { /* egal */ }
  setLang(LANGS.some(l => l.k === k) ? k : 'de', { quiet: true });
}
