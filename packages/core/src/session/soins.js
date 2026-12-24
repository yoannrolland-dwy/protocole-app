// Soins des douleurs (24/12/2026, tableau validé par Yoann : docs/douleurs/2026-12-24-proposition-soins.md).
//
// - `careBlock` : environ 10 minutes EN PLUS, à la fin d'Upper, Lower et Full Body, une fois par jour.
//   Une zone : son bloc. Deux zones ou plus : la version courte des deux plus douloureuses.
// - `mobilityPlan` : la Mobilité d'un matin de douleur, 30 minutes pour la douleur puis du général.
// Zone « déjà travaillée » par la séance (ou par une autre du jour) : on soigne autour, sans la recharger.
//
// Marque enregistrée : `soin: zone` sur l'exercice (`trainingLog`). Elle sert à ne proposer les soins
// qu'une fois par jour, à faire évoluer la dose, et à tenir ces exercices légers hors des tendances.
// Tout le reste est recalculé à partir des notes : rien d'autre n'est stocké.
//
// Le genou n'a ici que ses soins (choix de Yoann du 24/12/2026) : ses règles restent dans pain.js,
// recommender.js et la table HSR.

import { shiftDateKey, daysBetween } from "../dateUtils.js";
import { catalogEntry } from "./exoCatalog.js";
import { makeExercise } from "./engine.js";
import { seriesTarget } from "./perf.js";
import { ADAPT_ZONES, PAIN_JUMP, zoneOf, isNoted, entryOf, levelOf, zoneShort, painValue } from "../douleurs.js";

/* ---- Exercices : dose de base, et ce qui augmente quand la zone supporte ----
   `travail` : secondes par série, deux côtés compris (calcul des durées du tableau). `evolue` : "reps"
   (+2), "s" (+5 s) ou "poids" (consigne seule) ; absent : la dose ne bouge pas. `charge` : exercice lent
   avec charge, un jour sur deux au plus pour cette zone. */
const X = {
  isoGenou: { nom: "Iso leg extension unilatérale @60° (genou)", r: "45 s", rest: 60, travail: 45, evolue: "poids" },
  abducteurs: { nom: "Machine à abducteurs (poulie)", r: "12", rest: 60, travail: 36, evolue: "poids" },
  pont: { nom: "Pont fessier", r: "12", rest: 30, travail: 60, evolue: "reps" },
  levee: { nom: "Levée de jambe tendue, allongé", r: "8", rest: 15, travail: 24 },
  chatVache: { nom: "Chat-vache", r: "10", rest: 15, travail: 40 },
  birdDog: { nom: "Bird dog", r: "10", rest: 15, travail: 40, evolue: "reps" },
  lateral: { nom: "Gainage latéral", r: "20 s", rest: 15, travail: 20, evolue: "s" },
  essuie: { nom: "Essuie-glaces de hanches", r: "10", rest: 15, travail: 30 },
  repos: { nom: "Repos jambes sur un banc", r: "2 min", rest: 0, travail: 120 },
  lombaires: { nom: "Extension au banc à lombaires", r: "12", rest: 60, travail: 48, evolue: "reps" },
  isoMollets: { nom: "Iso mollets debout", r: "30 s", rest: 60, travail: 30, evolue: "s" },
  molletsAssis: { nom: "Mollets assis (machine)", r: "12", rest: 60, travail: 72, evolue: "poids", charge: "achille" },
  molletsUneJambe: { nom: "Mollets debout sur une jambe", r: "12", rest: 30, travail: 144, evolue: "reps", charge: "achille" },
  equilibre: { nom: "Équilibre sur une jambe", r: "30 s", rest: 15, travail: 60 },
  cheville: { nom: "Cheville : genou au mur", r: "10", rest: 20, travail: 60 },
  isoCoude: { nom: "Iso flexion coude prise marteau + supination", r: "30 s", rest: 45, travail: 30, evolue: "s" },
  curlLent: { nom: "Curl marteau, descente lente", r: "10", rest: 60, travail: 40, evolue: "poids", charge: "coude" },
  epaule: { nom: "Rotation externe épaule poulie basse", r: "12", rest: 45, travail: 72, evolue: "poids" },
  anges: { nom: "Anges au mur", r: "10", rest: 20, travail: 40 },
  cercles: { nom: "Grands cercles de bras", r: "10", rest: 15, travail: 30 },
  hautDuDos: { nom: "Rotation thoracique à quatre pattes", r: "8", rest: 15, travail: 24 },
  fente: { nom: "Fente basse (ouverture de hanche)", r: "30 s", rest: 15, travail: 30 },
  hanche: { nom: "Hanche 90/90 avec transitions", r: "45 s", rest: 20, travail: 90 },
  squatProfond: { nom: "Squat profond assisté", r: "30 s", rest: 20, travail: 30 },
  charniere: { nom: "Charnière de hanche", r: "10", rest: 15, travail: 30 },
  facePull: { nom: "Face pull", r: "12", rest: 60, travail: 36 },
  planche: { nom: "Core — Planche", r: "45-60 s", rest: 60, travail: 60 },
};
export const CARE_EXERCISES = Object.values(X).map((x) => x.nom);
const SETUP = 30; // secondes d'installation par exercice
/** Durée d'une liste [clé, séries], en minutes : repos compris, sauf après la dernière série. */
export const minutesOf = (list) => list.reduce((n, [k, s]) => n + s * (X[k].travail + X[k].rest) - X[k].rest + SETUP, 0) / 60;

/* ---- Les blocs de fin de séance : [exercice, séries] ---- */
const DOS_2 = [["chatVache", 1], ["levee", 2], ["birdDog", 2], ["lateral", 4], ["pont", 2]];
const DOS_3 = [["repos", 1], ["chatVache", 2], ["levee", 2], ["birdDog", 2], ["essuie", 2]];
const GENOU = [["isoGenou", 5], ["pont", 1]];
const GENOU_AUTOUR = [["abducteurs", 3], ["pont", 2], ["levee", 2]];
const ACHILLE_TENUES = [["isoMollets", 5], ["pont", 2]];
const ACHILLE_AUTOUR = [["cheville", 2], ["equilibre", 3], ["pont", 2]];
const COUDE_TENUES = [["isoCoude", 5], ["epaule", 2]];
const COUDE_AUTOUR = [["epaule", 2], ["anges", 2], ["hautDuDos", 2], ["cercles", 2]];
/** zone → { repos: { palier: bloc }, travaillee: { palier: bloc }, tenues, court: { repos, travaillee } }.
 *  `tenues` : à la place d'un bloc chargé quand la zone a déjà été chargée la veille. */
export const CARE_BLOCKS = {
  genou: {
    repos: { 1: GENOU, 2: GENOU, 3: GENOU }, travaillee: { 1: GENOU_AUTOUR, 2: GENOU_AUTOUR, 3: GENOU_AUTOUR },
    court: { repos: [["isoGenou", 3]], travaillee: [["abducteurs", 3]] },
  },
  dos: {
    repos: { 1: [["levee", 2], ["birdDog", 2], ["lateral", 4], ["lombaires", 2]], 2: DOS_2, 3: DOS_3 },
    travaillee: { 1: DOS_2, 2: DOS_2, 3: DOS_3 },
    court: { repos: [["levee", 2], ["birdDog", 1], ["lateral", 2]], travaillee: [["levee", 2], ["birdDog", 1], ["lateral", 2]] },
  },
  achille: {
    repos: { 1: [["molletsUneJambe", 3]], 2: [["isoMollets", 3], ["molletsAssis", 3]], 3: ACHILLE_TENUES },
    travaillee: { 1: ACHILLE_AUTOUR, 2: ACHILLE_AUTOUR, 3: [["equilibre", 2], ["pont", 2], ["abducteurs", 3]] },
    tenues: ACHILLE_TENUES,
    court: { repos: [["isoMollets", 3]], travaillee: [["equilibre", 3]] },
  },
  coude: {
    repos: { 1: [["curlLent", 3], ["epaule", 2]], 2: COUDE_TENUES, 3: [["isoCoude", 4], ["epaule", 2]] },
    travaillee: { 1: COUDE_AUTOUR, 2: COUDE_AUTOUR, 3: COUDE_AUTOUR },
    tenues: COUDE_TENUES,
    court: { repos: [["isoCoude", 3]], travaillee: [["epaule", 2]] },
  },
};

/* ---- Lecture des notes et des séances ---- */
const doneIn = (e) => (e.series || []).some((s) => s.fait);
const LOWER = ["Lower A", "Lower B", "Lower C", "Full Body"];
const UPPER = ["Upper A", "Upper B", "Full Body"];
/** Types de séance qui font travailler la zone. */
const WORKS = { genou: [...LOWER, "Basket"], dos: LOWER, achille: [...LOWER, "Basket"], coude: [...UPPER, "Escalade"] };
export const CARE_TYPES = [...new Set([...UPPER, ...LOWER])];

/** Lecture d'une zone un matin : { niveau, note }, ou null si rien n'est noté ce jour-là. */
function readOn(state, zone, date) {
  if (zone === "genou") {
    const k = entryOf(state.knee, date);
    return k?.pain == null ? null : { niveau: levelOf(k.pain), note: k.pain };
  }
  const e = entryOf(state.log, date);
  return isNoted(e, zone) ? zoneOf(e, zone) : null; // bilan incomplet : zone pas notée, pas « rien »
}
const PREVIOUS_DAYS = 3; // au-delà, un matin plus ancien ne compte plus comme « la veille »
/** Palier des soins : une hausse compte tout de suite, une baisse seulement au deuxième matin de suite. */
export function careLevel(state, zone, today) {
  for (let i = 1; i <= PREVIOUS_DAYS; i++) {
    const r = readOn(state, zone, shiftDateKey((zone === "genou" ? state.genou?.le : state.le?.[zone]) ?? state.date, -i));
    if (r) return Math.max(today, r.niveau);
  }
  return today;
}

/** Hausse de la douleur le lendemain de `date` (en points), ou null s'il manque une des deux notes. */
function reaction(state, zone, date) {
  const a = readOn(state, zone, date)?.note, b = readOn(state, zone, shiftDateKey(date, 1))?.note;
  return a == null || b == null ? null : b - a;
}

const WINDOW = 60; // jours de soins relus pour la dose
const MAX_STEP = 2;
/**
 * Où en est la dose d'un exercice de soin : { cran: 0-2, monter, redescendre }.
 * Deux soins de suite sans hausse le lendemain : un cran de plus. `PAIN_JUMP` points ou plus : le cran
 * d'avant. `monter` / `redescendre` : ce que dit le tout dernier soin (consigne de poids).
 */
export function careDose(state, zone, nom, training) {
  let cran = 0, calmes = 0, monter = false, redescendre = false;
  (training || [])
    .filter((s) => s.date < state.date && daysBetween(s.date, state.date) <= WINDOW && (s.exercices || []).some((e) => e.nom === nom && e.soin === zone && doneIn(e)))
    .map((s) => s.date).filter((d, i, l) => l.indexOf(d) === i).sort()
    .forEach((d) => {
      const r = reaction(state, zone, d);
      if (r == null) return;
      monter = redescendre = false;
      if (r >= PAIN_JUMP) { cran = Math.max(0, cran - 1); calmes = 0; redescendre = true; }
      else if (r > 0) calmes = 0;
      else if (++calmes === 2) { cran = Math.min(MAX_STEP, cran + 1); calmes = 0; monter = true; }
    });
  return { cran, monter, redescendre };
}

const sessionsOn = (training, date) => (training || []).filter((s) => s.date === date);
/** Un soin déjà fait ce jour-là (au moins une série cochée) ? */
export const careDone = (training, date) => sessionsOn(training, date).some((s) => (s.exercices || []).some((e) => e.soin && doneIn(e)));
const LOADED = Object.values(X).filter((x) => x.charge);
/** La zone a-t-elle été chargée la veille (séance qui la travaille, ou soin lent avec charge) ? */
const loadedBefore = (state, zone, training) => sessionsOn(training, shiftDateKey(state.date, -1)).some((s) => WORKS[zone].includes(s.type)
  || (s.exercices || []).some((e) => LOADED.some((x) => x.charge === zone && x.nom === e.nom) && doneIn(e)));

// Matin d'avant les chiffres : le milieu de son palier, seulement pour ranger les zones entre elles.
const rank = (z) => z.note ?? [0, 2, 5, 8][z.niveau];

/**
 * Zones à soigner, la plus douloureuse d'abord ; à égalité, d'abord une zone que rien n'a fait travailler.
 * → [{ zone, niveau, note, palier, travaillee, tenues }]. `type` : séance qu'on ouvre.
 */
export function careZones(state, { type, training = [] } = {}) {
  if (!state) return [];
  const types = [type, ...sessionsOn(training, state.date).map((s) => s.type)];
  const found = [
    ...ADAPT_ZONES.filter((z) => state.levels?.[z.key]).map((z) => ({ zone: z.key, niveau: state.levels[z.key], note: state.notes?.[z.key] ?? null })),
    ...(state.genou ? [{ zone: "genou", niveau: state.genou.niveau, note: state.genou.note }] : []),
  ].map((z) => ({
    ...z, palier: careLevel(state, z.zone, z.niveau),
    travaillee: types.some((t) => WORKS[z.zone].includes(t)) || (z.zone === "genou" && !state.genou.base),
    tenues: loadedBefore(state, z.zone, training) || (z.zone === "achille" && !!state.basket),
  }));
  return found.sort((a, b) => rank(b) - rank(a) || Number(a.travaillee) - Number(b.travaillee));
}

/* ---- De la liste [exercice, séries] aux exercices du carnet ---- */
const STOP = "Arrête si la douleur dépasse 5/10.";
const STOP_DOS = "Arrête si la douleur dépasse 5/10 ou descend plus bas dans la jambe.";
const plus = (r, n) => String(Number.parseInt(r, 10) + n) + r.replace(/^\d+/, "");

function careExercise(key, series, z, state, { training = [], hsrWeek } = {}) {
  const x = X[key];
  const c = catalogEntry(x.nom);
  const dose = x.evolue ? careDose(state, z.zone, x.nom, training) : { cran: 0 };
  // 7 ou plus : la dose de base, jamais davantage.
  const cran = z.palier >= 3 ? 0 : dose.cran;
  const r = x.evolue === "reps" ? plus(x.r, 2 * cran) : x.evolue === "s" ? plus(x.r, 5 * cran) : x.r;
  const made = makeExercise({ ...c.ex, s: series, r, rest: x.rest, opt: false }, null, { training, hsrWeek, nSeries: series, soin: true });
  const light = (z.zone === "genou" && key === "isoGenou" && z.note >= 6) || (key === "isoCoude" && z.palier >= 3) || key === "facePull";
  const tips = [
    light ? "Plus léger que d'habitude." : null,
    x.evolue === "poids" && !light && z.palier < 3 && dose.monter ? "Deux soins sans hausse : ajoute un peu de poids." : null,
    x.evolue === "poids" && dose.redescendre ? "La douleur a monté après le dernier soin : reprends un poids plus léger." : null,
    z.zone === "dos" ? STOP_DOS : STOP,
  ].filter(Boolean);
  return { ...made, series: made.series.map((s) => ({ ...s, val: seriesTarget(r, c.ex.mode) })), added: true, zone: "soins", soin: z.zone, conseil: tips.join(" ") };
}

const MAX_ZONES = 2;
/** Zones, exercices [clé, séries, zone] et durée du bloc de fin de séance, ou null (rien à soigner, séance
 *  sans soins, ou soins déjà faits aujourd'hui). */
export function carePlan(state, { type, training = [] } = {}) {
  if (!CARE_TYPES.includes(type) || careDone(training, state?.date)) return null;
  const all = careZones(state, { type, training });
  if (!all.length) return null;
  const list = [];
  const picked = all.slice(0, MAX_ZONES);
  picked.forEach((z) => {
    const b = CARE_BLOCKS[z.zone];
    const side = z.travaillee ? "travaillee" : "repos";
    const full = !z.travaillee && z.tenues && b.tenues && b.repos[z.palier].some(([k]) => X[k].charge) ? b.tenues : b[side][z.palier];
    (all.length > 1 ? b.court[side] : full).forEach(([k, s]) => { if (!list.some(([o]) => o === k)) list.push([k, s, z]); });
  });
  return { zones: picked, attente: all.slice(MAX_ZONES), list, minutes: Math.round(minutesOf(list)) };
}

/** Exercices du bloc de fin de séance, déjà présents dans la séance exclus. → { exos, zones, minutes } ou null. */
export function careBlock(state, { type, training = [], hsrWeek, names = new Set() } = {}) {
  const plan = carePlan(state, { type, training });
  if (!plan) return null;
  const exos = plan.list.map(([k, s, z]) => careExercise(k, s, z, state, { training, hsrWeek })).filter((e) => !names.has(e.nom));
  return exos.length ? { exos, zones: plan.zones, minutes: plan.minutes } : null;
}

/* ---- Mobilité d'un matin de douleur ---- */
export const PAIN_MINUTES = 30;
const TOTAL_MIN = 44;
const TOTAL_MAX = 50;
const MOB = {
  dos: {
    1: { zone: [["chatVache", 3], ["levee", 4], ["birdDog", 3], ["lateral", 6], ["pont", 3]], autour: [["fente", 4], ["hanche", 2], ["essuie", 2], ["hautDuDos", 4], ["charniere", 2]],
      general: [["isoGenou", 3], ["squatProfond", 2], ["cheville", 2], ["anges", 1], ["epaule", 2], ["planche", 1]] },
    3: { zone: [["repos", 1], ["chatVache", 4], ["levee", 4], ["birdDog", 3], ["lateral", 4], ["essuie", 3], ["pont", 3]], autour: [["hautDuDos", 4], ["hanche", 2], ["anges", 2]],
      general: [["isoGenou", 3], ["cheville", 2], ["epaule", 2], ["fente", 2], ["cercles", 1], ["planche", 1]] },
  },
  achille: {
    1: { zone: [["isoMollets", 5], ["molletsAssis", 3]], autour: [["cheville", 3], ["equilibre", 4], ["pont", 3], ["abducteurs", 3]],
      general: [["isoGenou", 3], ["chatVache", 1], ["hautDuDos", 2], ["birdDog", 1], ["hanche", 2], ["squatProfond", 2], ["anges", 1], ["lateral", 2], ["planche", 1]] },
    3: { zone: [["isoMollets", 5]], autour: [["equilibre", 4], ["pont", 3], ["abducteurs", 3], ["levee", 4], ["fente", 4], ["hanche", 2]],
      general: [["isoGenou", 3], ["chatVache", 1], ["hautDuDos", 2], ["birdDog", 1], ["anges", 1], ["epaule", 2], ["lateral", 2], ["planche", 1]] },
  },
  genou: {
    1: { zone: [["isoGenou", 5]], autour: [["pont", 3], ["abducteurs", 3], ["levee", 2], ["hanche", 2], ["equilibre", 4], ["cheville", 2]],
      general: [["chatVache", 1], ["hautDuDos", 2], ["birdDog", 1], ["anges", 1], ["epaule", 2], ["lateral", 2], ["charniere", 1], ["cercles", 1], ["planche", 1]] },
  },
  coude: {
    1: { zone: [["isoCoude", 5]], autour: [["epaule", 4], ["anges", 3], ["hautDuDos", 4], ["cercles", 2], ["chatVache", 3], ["facePull", 2], ["fente", 4], ["birdDog", 2]],
      general: [["isoGenou", 3], ["hanche", 2], ["squatProfond", 2], ["cheville", 2], ["levee", 2], ["planche", 1]] },
    3: { zone: [["isoCoude", 4]], autour: [["epaule", 4], ["anges", 3], ["hautDuDos", 4], ["cercles", 3], ["chatVache", 3], ["fente", 4], ["hanche", 2]],
      general: [["isoGenou", 3], ["birdDog", 1], ["squatProfond", 2], ["cheville", 2], ["levee", 2], ["planche", 1]] },
  },
};
const DOS_ACHILLE = {
  zone: [["chatVache", 2, "dos"], ["levee", 4, "dos"], ["birdDog", 3, "dos"], ["lateral", 4, "dos"], ["pont", 3, "dos"], ["isoMollets", 5, "achille"]],
  autour: [["cheville", 2, "achille"], ["equilibre", 3, "achille"], ["fente", 2, "dos"]],
  general: [["isoGenou", 3], ["hautDuDos", 2], ["hanche", 2], ["squatProfond", 2], ["anges", 1], ["planche", 1]],
};
// Autres combinaisons : composées sur le même principe (rien n'était écrit pour elles dans le tableau).
const PAIR = {
  dos: { 1: [["chatVache", 2], ["levee", 4], ["birdDog", 3], ["lateral", 4]], 3: [["repos", 1], ["chatVache", 2], ["levee", 4], ["birdDog", 2], ["essuie", 2]] },
  achille: { 1: [["isoMollets", 5], ["molletsAssis", 3]], 3: [["isoMollets", 5], ["equilibre", 3]] },
  genou: { 1: [["isoGenou", 5], ["abducteurs", 3]] },
  coude: { 1: [["isoCoude", 5], ["epaule", 2]], 3: [["isoCoude", 4], ["epaule", 2]] },
};
const AROUND = {
  dos: [["pont", 3], ["hautDuDos", 4], ["fente", 2], ["hanche", 2], ["essuie", 2]],
  achille: [["equilibre", 3], ["pont", 3], ["cheville", 2], ["abducteurs", 3]],
  genou: [["pont", 3], ["levee", 2], ["hanche", 2], ["equilibre", 3], ["cheville", 2]],
  coude: [["anges", 3], ["hautDuDos", 4], ["cercles", 2], ["chatVache", 3], ["birdDog", 2]],
};
const GENERAL = [["isoGenou", 3], ["chatVache", 1], ["hautDuDos", 2], ["hanche", 2], ["squatProfond", 2], ["anges", 1], ["epaule", 2], ["birdDog", 1], ["levee", 2], ["lateral", 2], ["cheville", 2], ["cercles", 1], ["fente", 2], ["pont", 2], ["essuie", 2], ["charniere", 1], ["equilibre", 2]];

/** Exercices écartés un matin donné, quelle que soit la combinaison. */
function forbidden(zones) {
  const out = new Set();
  zones.forEach((z) => {
    if (z.zone === "genou") ["squatProfond", "fente"].forEach((k) => out.add(k)); // pas de flexion profonde
    if (z.zone === "dos" && z.palier >= 3) ["squatProfond", "charniere"].forEach((k) => out.add(k));
    if (z.zone === "achille") {
      out.add("molletsUneJambe");
      if (z.palier >= 3 || z.tenues) out.add("molletsAssis");
      if (z.palier >= 3) ["cheville", "squatProfond"].forEach((k) => out.add(k)); // pas d'étirement appuyé
    }
  });
  return out;
}
const tierOf = (table, palier) => table[palier >= 3 && table[3] ? 3 : 1];
const tag = (list, zone) => list.map(([k, s, z]) => [k, s, z ?? zone]);
const has = (lists, k) => lists.some((l) => l.some(([o]) => o === k));

function composed(zones, no) {
  const zone = [], autour = [], general = [];
  // Gainage latéral : appui sur l'avant-bras, donc deux séries au plus avec un coude à 4 ou plus (règle du 23/12/2026).
  const elbow = zones.some((z) => z.zone === "coude" && z.palier >= 2);
  const add = (to, [k, s, z]) => { if (!no.has(k) && !has([zone, autour, general], k)) to.push([k, k === "lateral" && elbow ? Math.min(s, 2) : s, z]); };
  zones.forEach((z) => (zones.length > 2
    ? CARE_BLOCKS[z.zone].court.repos.map(([k, s]) => (k === "isoGenou" ? [k, 5] : [k, s])) // iso genou à 5 séries quand il fait mal
    : tierOf(PAIR[z.zone], z.palier)).forEach(([k, s]) => add(zone, [k, s, z.zone])));
  const pains = () => minutesOf([...zone, ...autour]);
  for (let i = 0; i < 5 && pains() < PAIN_MINUTES; i++) for (const z of zones) {
    const item = AROUND[z.zone][i];
    if (item && pains() < PAIN_MINUTES) add(autour, [item[0], item[1], z.zone]);
  }
  const total = () => minutesOf([...zone, ...autour, ...general, ["planche", 1]]);
  for (const item of GENERAL) if (total() < TOTAL_MIN) add(general, item);
  // Trois ou quatre zones : presque tout est déjà pris au-dessus. Une série de plus où il en manque.
  for (const item of general) if (total() < TOTAL_MIN && !["isoGenou", "lateral"].includes(item[0])) item[1] += 1;
  general.push(["planche", 1]);
  return { zone, autour, general };
}

/**
 * La Mobilité d'un matin de douleur : { zones, zone, autour, general } (listes [clé, séries, zone]), ou null
 * sans douleur. `zone` + `autour` : 30 minutes ; le tout : de 44 à 50 minutes.
 */
export function mobilityPlan(state, { training = [] } = {}) {
  const zones = careZones(state, { type: "Mobilité", training });
  if (!zones.length) return null;
  const no = forbidden(zones);
  if (zones.length === 1) {
    const [z] = zones;
    // Tendon d'Achille chargé la veille, ou basket le soir : la version sans mollets chargés.
    const p = tierOf(MOB[z.zone], z.zone === "achille" && z.tenues ? 3 : z.palier);
    return { zones, zone: tag(p.zone, z.zone), autour: tag(p.autour, z.zone), general: p.general };
  }
  const soft = zones.length === 2 && zones.every((z) => ["dos", "achille"].includes(z.zone) && z.palier < 3);
  return { zones, ...(soft ? DOS_ACHILLE : composed(zones, no)) };
}
export const planMinutes = (p) => ({ douleur: minutesOf([...p.zone, ...p.autour]), total: minutesOf([...p.zone, ...p.autour, ...p.general]) });

/** Exercices de la Mobilité d'un matin de douleur. → { exos, zones, minutes } ou null. */
export function mobilityExercises(state, { training = [], hsrWeek } = {}) {
  const plan = mobilityPlan(state, { training });
  if (!plan) return null;
  const by = new Map(plan.zones.map((z) => [z.zone, z]));
  const care = (list, title) => list.map(([k, s, zone]) => ({ ...careExercise(k, s, by.get(zone), state, { training, hsrWeek }), zone: title }));
  const general = plan.general.map(([k, s]) => {
    const { ex } = catalogEntry(X[k].nom);
    return { ...makeExercise({ ...ex, s, opt: false }, null, { training, hsrWeek, nSeries: s }), zone: "general" };
  });
  return { exos: [...care(plan.zone, "douleur"), ...care(plan.autour, "autour"), ...general], zones: plan.zones, minutes: planMinutes(plan) };
}

const join = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} et ${words.at(-1)}`);
const THE = { dos: "le dos", achille: "le tendon d'Achille", coude: "le coude", genou: "le genou" };
/** « le dos et le coude » */
export const zonesText = (zones) => join(zones.map((z) => THE[z.zone]));
/** « Dos 5/10, genou 3/10 » */
export const careWords = (zones) => zones.map((z, i) => { const n = z.zone === "genou" ? "Genou" : zoneShort(z.zone); return `${i ? n.toLowerCase() : n} ${painValue(z)}`; }).join(", ");
export const MOBILITY_TOTAL = { min: TOTAL_MIN, max: TOTAL_MAX };
