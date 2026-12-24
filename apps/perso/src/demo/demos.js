// Démonstrations 3D des exercices (13/11/2026, refaites le 23/12/2026) : mobilité, haltères et barre,
// poulies et machines, échauffement basket.
// Une entrée par NOM d'exercice (le même nom que dans les gabarits). Poses en angles anatomiques,
// décrites dans rig.js. Textes écrits pour PROTOCOLE. Données seules : ce fichier est chargé avec
// l'app (`hasDemo`), le dessin (scene.js, body.js, equipment.js) seulement à l'ouverture.
//
// Champs d'une démonstration :
// - `frames` : positions clés (timeline.js) ;
// - `muscles` : `main` (citron vif) et `second` (citron atténué), noms de muscles.js, avec L ou R à
//   la fin quand un seul côté travaille ;
// - `view` : caméra de départ (face, profilG, profilD, dos, dessus, ou { az, el } en degrés) ;
// - `pin` : appui qui ne glisse pas ; `touch` : points qui doivent toucher le sol (tests) ;
// - `rest` : points posés sur un banc ou une cale, à cette hauteur (au lieu du sol) ;
// - `sides` : exercice d'un seul côté, on peut voir l'autre ; `side` : le côté qui travaille ici ;
// - `fixedElbow` : coude qui garde le même pli tout le long (tests) ;
// - `props` : matériel dessiné par equipment.js (tapis, mur, rack, banc, machine `station`…) ;
// - `jump` : le corps quitte le sol (saut) : les tests acceptent un déplacement rapide ;
// - `sentir`, `eviter` : un repère chacun.
import { mirrorPose } from "./timeline.js";

const LR = (key, v) => ({ [key + "L"]: v, [key + "R"]: v });
/** La même cible des deux côtés, en miroir. */
const both = (key, [x, y, z]) => ({ [key + "L"]: [x, y, z], [key + "R"]: [-x, y, z] });
const rad = (d) => (d * Math.PI) / 180;

// À quatre pattes : genoux au sol (repère z = 0), mains à plat sous les épaules.
// Bascule du buste `P`, flexion des genoux `K` ; la hanche suit pour que le tibia reste au sol.
const quad = (P = 83, K = 90, extra = {}) => ({
  root: [P, 0, 0], ...LR("hip", [P + K - 90, 0, 0]), ...LR("knee", K), ...LR("ankle", -70),
  ...both("hand", [0.185, 0.025, 0.5]), ...both("palm", [0.12, 0, 1]), ...both("elbow", [0.5, 0, -1]), ...extra,
});
const KNEES = { p: "knL", z: 0 };

// Sur le dos : bassin au repère z = 0, tête vers −Z, pieds vers +Z, bras au sol le long du corps.
const ARMS_FLOOR = { ...both("hand", [0.44, 0.032, -0.05]), ...both("palm", [0.5, 0, 0.85]), ...both("elbow", [1, 0, -0.4]) };
const FEET_FLOOR = { ...both("foot", [0.17, 0.085, 0.43]), ...both("kneePole", [0, 1, 0.1]) };

// Debout, pieds posés : bassin placé à la main, jambes guidées par les pieds.
const stand = (y, z, pitch, extra = {}) => ({
  pos: [0, y, z], root: [pitch, 0, 0], ...both("foot", [0.11, 0.085, 0]), ...LR("yaw", 6), ...LR("sh", [0, 7, 0]), ...LR("el", 10), ...extra,
});
/** Debout, genoux pliés de `knee` degrés, bassin à la profondeur `z`, buste penché de `pitch` : la
 *  hauteur du bassin s'en déduit. `x`, `fz` : place des pieds. */
const stance = (knee, z, pitch, extra = {}, x = 0.11, fz = 0) => {
  const leg2 = 0.43 ** 2 + 0.42 ** 2 + 2 * 0.43 * 0.42 * Math.cos(rad(knee));
  const y = 0.085 + 0.04 * Math.cos(rad(pitch)) + Math.sqrt(leg2 - (x - 0.095) ** 2 - (z - 0.04 * Math.sin(rad(pitch)) - fz) ** 2);
  return stand(y, z, pitch, { ...both("foot", [x, 0.085, fz]), ...extra });
};
const FEET4 = ["toeL", "heelL", "toeR", "heelR"];

// Bancs : assise à 45 cm.
const SEATED = { points: ["pelvis"], y: 0.45 };
const SEATED_FEET = { ...both("foot", [0.22, 0.085, 0.47]), ...LR("yaw", 14), ...both("kneePole", [0.3, 1, 0.5]) };
// Prises, main serrée : le côté du pouce. Pronation (les pouces se regardent), ou neutre.
const PRONE = both("grip", [-1, 0, 0]);
const NEUTRAL = LR("grip", [0, 0, 1]);
const UPRIGHT = LR("grip", [0, 1, 0]);
// Barre posée sur le haut du dos : mains tenues dans le repère du buste, elle suit le corps.
const BAR_ON_BACK = { handFrame: "chest", ...both("hand", [0.41, 0.195, -0.125]), ...both("elbow", [0.25, -1, -0.75]), ...PRONE };
const SQUAT_FEET = { ...both("foot", [0.17, 0.085, 0]), ...LR("yaw", 15), ...both("kneePole", [0.3, 0, 1]) };
// Squat sur sécurités : en bas, 60° de flexion du genou, barre au-dessus du milieu du pied
// (calculé) ; la barre y repose sur les sécurités.
const SQUAT_SAFETY = 1.316 - 0.014 - 0.025;

// Machines : assise à 45 ou 50 cm, pieds à plat.
const ON_SEAT = { ...both("foot", [0.18, 0.085, 0.45]), ...LR("yaw", 8), ...both("kneePole", [0.2, 1, 0.6]) };
const DIPS_PIVOT = [0.47, -0.52]; // axe des bras de la machine à dips : hauteur, profondeur
const LEG_SEAT = { points: ["pelvis"], y: 0.5 };
const HOLD_SEAT = { ...both("hand", [0.29, 0.545, 0.03]), ...both("elbow", [0.6, -0.2, -1]), ...NEUTRAL };
const LEG_EXT_BASE = { root: [-10, 0, 0], ...LR("hip", [80, 0, 0]), ...HOLD_SEAT };
const LEG_CURL_BASE = { root: [-15, 0, 0], ...LR("hip", [75, 0, 0]), ...HOLD_SEAT };
// Presse à 45° : buste incliné de 55° en arrière, pieds sur une glissière à 45° (positions des
// pieds calculées pour 90°, 60° et 10° de flexion du genou), semelles à plat sur le plateau.
const PRESS_SEAT = { points: ["pelvis"], y: 0.4 };
const PRESS_FEET = { 90: [0.15, 1.012, 0.312], 60: [0.15, 1.111, 0.411], 10: [0.15, 1.191, 0.492] };
const PRESS_BASE = { root: [-55, 0, 0], neck: [14, 0, 0], ...both("hand", [0.31, 0.47, 0.03]), ...both("elbow", [0.6, -0.5, -0.6]), ...LR("grip", [0, 0.6, 0.8]) };
const pressPose = (foot) => ({ ...PRESS_BASE, ...both("foot", foot), ...both("kneePole", [0.15, 1, 0.3]), sole: -135 });
const CALF_PRESS = { ...PRESS_BASE, ...LR("hip", [84, 3, 0]), ...LR("knee", 8) };

// Curl marteau : bras pendants, puis coudes pliés à 120°.
const CURL_LOW = stand(0.975, 0, 0, { ...LR("sh", [0, 13, 0]), ...LR("el", 6), ...LR("grip", [0, 0, 1]) });
const CURL_HIGH = stand(0.975, 0, 0, { ...LR("sh", [2, 13, 0]), ...LR("el", 120), ...LR("grip", [0, 0.72, -0.7]) });
/** Debout sur la jambe gauche, tendue : l'appui sur l'avant-pied en `h` (haut de la cale), talon levé de
 *  `tip` degrés (négatif : sous la cale). Le bassin se place au-dessus de l'appui. */
const oneLeg = (tip, h, pitch, extra = {}) => {
  const c = Math.cos(rad(tip)), s = Math.sin(rad(tip)), X = 0.035, Z = 0;
  const ay = h + 0.085 * c + 0.105 * s, az = Z + 0.085 * s - 0.105 * c + 0.105, hz = Z + (h ? 0.085 : 0.045);
  const y = ay + Math.sqrt(0.8495 ** 2 - (0.095 - X) ** 2 - (hz - az) ** 2) + 0.04 * Math.cos(rad(pitch));
  return { pos: [0, y, hz + 0.04 * Math.sin(rad(pitch))], root: [pitch, 0, 0], footL: [X, h + 0.085, Z], yawL: 4, tipL: tip, kneePoleL: [0.05, 0, 1], ...extra };
};

export const DEMOS = {
  // Repères (fiche mobilité, § 1) : bras verticaux et tendus, bassin au-dessus des genoux ; le dos seul bouge.
  "Chat-vache": {
    view: { az: 78, el: 10 }, muscles: { main: ["abdos", "lombaires"], second: ["obliques", "trapezes"] }, pin: KNEES, touch: ["knL", "knR", "haL", "haR"], props: { mat: true },
    frames: [
      { d: 1.2, hold: 0.3, cue: "À quatre pattes, mains sous les épaules, genoux sous les hanches", pose: quad(83, 90, { spine: [-2, 0, 0], chest: [4, 0, 0] }) },
      { d: 2.4, hold: 0.8, cue: "Expirer : repousser le sol, arrondir tout le dos, menton vers la poitrine",
        pose: quad(52.5, 90, { spine: [22, 0, 0], chest: [30, 0, 0], neck: [32, 0, 0], ...LR("scap", [0, 0.02]) }) },
      { d: 2.4, hold: 0.8, cue: "Inspirer : laisser descendre le ventre, ouvrir la poitrine, regard devant",
        pose: quad(101.5, 90, { spine: [-16, 0, 0], chest: [-14, 0, 0], neck: [-30, 0, 0], ...LR("scap", [0, -0.015]) }) },
    ],
    sentir: "Le dos qui bouge vertèbre par vertèbre, du bassin jusqu'à la nuque.",
    eviter: "Plier les coudes ou forcer en bout de course : l'amplitude vient du dos, pas des bras.",
  },

  // Repères (fiche mobilité, § 2) : bras d'appui vertical, main derrière la tête, rotation du thorax
  // de -20° (enroulé) à +45-50° (ouvert), bassin immobile ; la tête suit.
  "Rotation thoracique à quatre pattes": (() => {
    const arm = { palmL: [0.1, 0, 1], elbowL: [1, 0, -0.5], frameR: "head", handR: [-0.112, -0.03, -0.075], palmR: [0.85, 0.25, -0.5], palmNR: [0.5, 0, 0.87] };
    return {
      view: { az: -38, el: 20 }, muscles: { main: ["obliques"], second: ["milieuDos", "trapezes", "lombaires"] },
      pin: KNEES, touch: ["knL", "knR", "haL"], sides: true, side: "R", props: { mat: true },
      frames: [
        { d: 1.8, hold: 0.4, cue: "Une main derrière la tête : le coude descend vers le poignet d'appui",
          pose: quad(80, 90, { ...arm, handL: [0.12, 0.025, 0.5], spine: [15, 6, 0], chest: [4, 20, 0], neck: [2, 6, 0], elbowR: [0.1, -1, 0.35] }) },
        { d: 2.6, hold: 1, cue: "Le coude monte vers le plafond, le regard le suit, le bassin ne bouge pas",
          pose: quad(80, 90, { ...arm, handL: [0.12, 0.025, 0.5], spine: [-14, -10, 0], chest: [-4, -40, 0], neck: [-4, -28, 0], elbowR: [-0.8, 1, 0.1] }) },
      ],
      sentir: "La rotation entre les omoplates, pas dans le bas du dos.",
      eviter: "Laisser le bassin tourner ou partir sur le côté : les hanches restent au-dessus des genoux.",
    };
  })(),

  "Bascule vers les talons": {
    view: "profilG", muscles: { main: ["fessiers", "adducteurs"], second: ["dorsaux", "lombaires"] }, pin: KNEES, touch: ["knL", "knR", "haL", "haR"], props: { mat: true },
    frames: [
      { d: 2, hold: 0.4, cue: "À quatre pattes, dos long", pose: quad(83, 90, { spine: [-2, 0, 0], chest: [4, 0, 0] }) },
      { d: 2.6, hold: 1, cue: "Reculer les fesses vers les talons, les mains restent en place, le dos reste long",
        pose: quad(80, 134, { spine: [2, 0, 0], neck: [-6, 0, 0] }) },
    ],
    sentir: "Les hanches qui se plient, un étirement sous les bras et le long du dos.",
    eviter: "Arrondir le bas du dos pour aller plus loin : on s'arrête dès que le bassin part en rétroversion.",
  },

  "Fente basse (ouverture de hanche)": {
    view: { az: -68, el: 10 }, muscles: { main: ["flechisseursR"], second: ["quadricepsR", "fessiersR"] }, pin: { p: "knR", z: 0 }, touch: ["knR", "toeL", "heelL"], sides: true, side: "R", props: { mat: true },
    frames: [
      { d: 2, hold: 0.4, cue: "Un genou au sol, l'autre pied devant, buste droit",
        pose: { root: [0, 0, 0], hipR: [0, 0, 0], kneeR: 90, ankleR: -70, footL: [0.095, 0.085, 0.5], ...LR("sh", [2, 8, 0]), ...LR("el", 14) } },
      { d: 2.6, hold: 1.6, cue: "Rentrer le bassin et serrer le fessier arrière : la hanche s'ouvre de 10-15°, sans cambrer",
        pose: { root: [-5, 0, 0], spine: [5, 0, 0], hipR: [-18, 0, 0], kneeR: 77, ankleR: -70, footL: [0.095, 0.085, 0.5], ...LR("sh", [2, 8, 0]), ...LR("el", 14) } },
    ],
    sentir: "Un étirement à l'avant de la hanche de la jambe arrière.",
    eviter: "Cambrer le bas du dos : c'est le bassin qui avance, les côtes restent basses.",
  },

  // Les pieds pivotent presque sur place : ce sont les genoux qui basculent, et le buste qui se tourne
  // vers la jambe avant.
  "Hanche 90/90 avec transitions": (() => {
    // Vers la gauche : jambe gauche devant (cuisse et tibia à angle droit), droite sur le côté.
    const left = { root: [-4, 45, 0], ...LR("sh", [38, 12, 0]), ...LR("el", 40),
      footL: [-0.02, 0.07, 0.56], kneePoleL: [1, 0.02, 0.3], looseL: 1, yawL: 45,
      footR: [-0.62, 0.07, 0.08], kneePoleR: [0.2, 0.02, 1], looseR: 1, yawR: -45 };
    const up = { root: [-14, 0, 0], ...LR("sh", [50, 12, 0]), ...LR("el", 40),
      footL: [0.31, 0.085, 0.4], kneePoleL: [0.1, 1, 0.2], looseL: 0, yawL: 25, footR: [-0.31, 0.085, 0.4], kneePoleR: [-0.1, 1, 0.2], looseR: 0, yawR: 25 };
    return {
      view: { az: 12, el: 30 }, muscles: { main: ["fessiers", "moyenFessier"], second: ["adducteurs", "obliques"] }, pin: { p: "pelvis", z: 0 }, touch: ["pelvis"], props: { mat: { width: 1.5 } },
      frames: [
        { d: 2.2, hold: 1.4, cue: "Jambe avant et jambe arrière pliées à 90°, buste grand", pose: left },
        { d: 2, hold: 0.2, cue: "Les genoux remontent, les pieds pivotent au sol", pose: up },
        { d: 2.2, hold: 1.4, cue: "Et basculent de l'autre côté, sans s'aider des mains si possible", pose: mirrorPose(left) },
        { d: 2, hold: 0.2, cue: "Les genoux remontent", pose: up },
      ],
      sentir: "La rotation dans les deux hanches, une vers l'extérieur, l'autre vers l'intérieur.",
      eviter: "S'effondrer vers l'arrière : le buste reste grand, quitte à réduire l'amplitude.",
    };
  })(),

  "Essuie-glaces de hanches": (() => {
    const pose = (k) => ({ root: [-90, 0, 0], ...ARMS_FLOOR, ...both("foot", [0.3, 0.085 + 0.015 * Math.abs(k), 0.55]), kneePoleL: [k, 1, 0.2], kneePoleR: [k, 1, 0.2], ...LR("loose", Math.abs(k) * 0.6) });
    return {
      view: { az: 25, el: 42 }, muscles: { main: ["moyenFessier", "adducteurs"], second: ["obliques"] }, pin: { p: "pelvis", z: 0 }, touch: ["ribs", "head"], props: { mat: { width: 1.1 } },
      frames: [
        { d: 1.6, hold: 0.3, cue: "Sur le dos, genoux pliés à 90°, pieds écartés d'environ 60 cm", pose: pose(0) },
        { d: 2, hold: 0.8, cue: "Laisser tomber les deux genoux d'un côté (30-45°), épaules lourdes", pose: pose(0.85) },
        { d: 2, hold: 0.3, cue: "Revenir au centre", pose: pose(0) },
        { d: 2, hold: 0.8, cue: "Puis de l'autre côté, sans décoller les épaules", pose: pose(-0.85) },
      ],
      sentir: "Les hanches qui tournent, un léger étirement sur le côté du bassin.",
      eviter: "Décoller l'épaule opposée pour gagner de l'amplitude.",
    };
  })(),

  "Pont fessier": {
    view: { az: 80, el: 10 }, muscles: { main: ["fessiers"], second: ["ischios", "lombaires"] }, pin: { p: "shL", z: -0.49 }, touch: ["head"], props: { mat: true },
    frames: [
      { d: 2, hold: 0.5, cue: "Sur le dos, pieds à plat, talons proches des fesses", pose: { root: [-90, 0, 0], ...ARMS_FLOOR, ...FEET_FLOOR } },
      { d: 1.6, hold: 2, cue: "Pousser dans les talons, monter le bassin, serrer les fessiers 2 secondes",
        pose: { root: [-114, 0, 0], spine: [-4, 0, 0], neck: [26, 0, 0], ...ARMS_FLOOR, ...FEET_FLOOR } },
    ],
    sentir: "Les fessiers qui travaillent, pas le bas du dos ni l'arrière des cuisses seuls.",
    eviter: "Monter en cambrant : épaules, bassin et genoux alignés suffisent.",
  },

  "Squat profond assisté": (() => {
    const F = { ...both("foot", [0.17, 0.085, 0]), ...LR("yaw", 20), ...both("kneePole", [0.4, 0, 1]), ...LR("grip", [0, 1, 0]), ...both("elbow", [0.4, -1, -0.2]) };
    return {
      view: { az: 72, el: 10 }, muscles: { main: ["fessiers", "adducteurs", "quadriceps"], second: ["mollets", "lombaires"] }, touch: FEET4, props: { post: { z: 0.46 } },
      frames: [
        { d: 2.4, hold: 0.5, cue: "Debout face au montant, pieds un peu plus larges que le bassin",
          pose: stance(8, -0.03, 2, { ...F, handL: [0, 1.28, 0.46], handR: [0, 1.17, 0.46] }, 0.17) },
        { d: 3, hold: 2.4, cue: "Descendre aussi bas que possible, talons au sol, genoux dans l'axe des pieds",
          pose: stand(0.3, -0.24, 22, { ...F, spine: [6, 0, 0], neck: [-14, 0, 0], handL: [0, 0.83, 0.46], handR: [0, 0.72, 0.46] }) },
      ],
      sentir: "Les hanches et les chevilles qui s'ouvrent, le poids réparti sur tout le pied.",
      eviter: "Décoller les talons ou laisser les genoux rentrer vers l'intérieur.",
    };
  })(),

  "Levée de jambe tendue, allongé": {
    view: { az: 82, el: 10 }, muscles: { main: ["ischiosL"], second: ["flechisseursL", "abdos"] }, pin: { p: "pelvis", z: 0 }, touch: ["ribs", "head", "heelR"], sides: true, side: "L", props: { mat: true },
    frames: [
      { d: 2.2, hold: 0.5, cue: "Sur le dos, les deux jambes tendues, bas du dos au sol",
        pose: { root: [-90, 0, 0], ...ARMS_FLOOR, hipL: [2, 0, 0], ankleL: 5, ankleR: 5 } },
      { d: 2.4, hold: 1, cue: "Monter une jambe tendue, pointe du pied vers soi, puis redescendre lentement",
        pose: { root: [-90, 0, 0], ...ARMS_FLOOR, hipL: [72, 0, 0], ankleL: 12, ankleR: 5 } },
    ],
    sentir: "L'arrière de la cuisse qui s'étire sur la jambe levée.",
    eviter: "Plier le genou ou décoller le bas du dos : mieux vaut monter moins haut.",
  },

  // Repères : genou à 15-25°, fixe ; dos plat ; les bras pendent à la verticale.
  "Charnière de hanche": {
    view: { az: 82, el: 6 }, muscles: { main: ["ischios", "fessiers"], second: ["lombaires"] }, touch: FEET4, props: {},
    frames: [
      { d: 2.2, hold: 0.5, cue: "Debout, pieds largeur du bassin, genoux déverrouillés", pose: stance(15, -0.01, 1) },
      { d: 2.6, hold: 1, cue: "Reculer les fesses, dos plat, jusqu'à sentir l'arrière des cuisses",
        pose: stance(20, -0.2, 58, { neck: [-12, 0, 0], ...LR("sh", [56, 7, 0]) }) },
    ],
    sentir: "L'arrière des cuisses qui s'étire, le poids vers les talons.",
    eviter: "Arrondir le dos ou plier les genoux comme pour un squat : ce sont les hanches qui reculent.",
  },

  "Grands cercles de bras": {
    view: { az: 60, el: 6 }, muscles: { main: ["deltAnt", "deltLat", "deltPost"], second: ["pecs", "dorsaux", "trapezes"] }, touch: FEET4, cut: true, props: {},
    frames: [
      { d: 0.9, hold: 0, cue: "Debout, côtes basses, bras tendus", pose: stand(0.975, 0, 0, LR("sh", [0, 8, 0])) },
      { d: 0.9, hold: 0, cue: "Les bras montent devant", pose: stand(0.975, 0, 0, LR("sh", [90, 8, 0])) },
      { d: 0.9, hold: 0, cue: "Passent près des oreilles", pose: stand(0.975, 0, 0, LR("sh", [180, 8, 0])) },
      { d: 0.9, hold: 0, cue: "Et redescendent derrière, le plus loin possible sans cambrer", pose: stand(0.975, 0, 0, LR("sh", [270, 30, 0])) },
      { d: 0.9, hold: 0, cue: "Debout, côtes basses, bras tendus", pose: stand(0.975, 0, 0, LR("sh", [360, 8, 0])) },
    ],
    sentir: "Les épaules qui tournent sur toute leur amplitude, sans à-coup.",
    eviter: "Cambrer ou avancer les côtes quand les bras passent derrière.",
  },

  // Dos des mains au mur, paumes vers l'avant ; coudes de 90° à ~40° en haut.
  "Anges au mur": (() => {
    const F = { ...both("foot", [0.11, 0.085, 0.14]), ...both("palm", [0, 1, 0]), ...LR("palmN", [0, 0, 1]), ...LR("scap", [0, -0.015]) };
    return {
      view: { az: 22, el: 6 }, muscles: { main: ["trapezes", "milieuDos", "coiffe"], second: ["deltLat", "deltPost"] }, touch: FEET4,
      props: { wall: { z: -0.125, side: "back" } },
      frames: [
        { d: 2.4, hold: 0.6, cue: "Talons à 15-20 cm du mur ; dos, tête et bras contre le mur, coudes à 90°, bras à hauteur des épaules",
          pose: stance(10, 0, 0, { ...F, ...both("hand", [0.47, 1.68, -0.095]), ...both("elbow", [1, -0.9, -0.1]) }, 0.11, 0.14) },
        { d: 2.8, hold: 0.8, cue: "Glisser les bras vers le haut sans décoller les coudes ni le bas du dos",
          pose: stance(10, 0, 0, { ...F, ...both("hand", [0.33, 1.945, -0.095]), ...both("elbow", [1, -0.4, -0.1]) }, 0.11, 0.14) },
      ],
      sentir: "Le travail entre les omoplates et l'ouverture à l'avant des épaules.",
      eviter: "Décoller le bas du dos ou les coudes du mur pour monter plus haut.",
    };
  })(),

  // Repères : coude à 90°, contre le flanc (serviette) ; de ~35° de rotation interne à ~50° externe.
  "Rotation externe épaule poulie basse": {
    view: { az: 18, el: 14 }, muscles: { main: ["coiffeL"], second: ["deltPostL"] }, touch: FEET4, sides: true, side: "L", fixedElbow: "L",
    props: { station: "poulie", side: "L", at: [-0.95, 0.12], pulley: 0.72, grip: "poignee", towel: true },
    frames: [
      { d: 2, hold: 0.4, cue: "Coude collé au corps, plié à 90°, l'avant-bras part du ventre",
        pose: stand(0.975, 0, 0, { shL: [0, 12, -40], elL: 90, gripL: [0, 1, 0] }) },
      { d: 2, hold: 0.8, cue: "Ouvrir l'avant-bras vers l'extérieur, le coude ne quitte pas le flanc, puis freiner le retour",
        pose: stand(0.975, 0, 0, { shL: [0, 12, 50], elL: 90, gripL: [0, 1, 0] }) },
    ],
    sentir: "L'arrière de l'épaule, en profondeur, sans douleur à l'avant.",
    eviter: "Décoller le coude ou tourner le buste pour finir le mouvement.",
  },

  "Cheville : genou au mur": (() => {
    const F = { footL: [0.095, 0.085, 0], footR: [-0.095, 0.085, -0.34], ...LR("yaw", 0), ...both("hand", [0.27, 1.5, 0.285]), ...both("palm", [0, 1, 0]), ...LR("palmN", [0, 0, 1]), ...both("elbow", [0.6, -1, -0.2]) };
    return {
      view: { az: 82, el: 6 }, muscles: { main: ["molletsL"], second: ["tibialL"] }, touch: ["toeL", "heelL"], sides: true, side: "L",
      props: { wall: { z: 0.315, side: "front" } },
      frames: [
        { d: 2, hold: 0.4, cue: "Face au mur, pied avant à une main du mur, talon au sol", pose: { ...F, pos: [0, 0.92, -0.1], root: [4, 0, 0], tipR: 6 } },
        { d: 2.6, hold: 1, cue: "Avancer le genou vers le mur, lentement, sans décoller le talon", pose: { ...F, pos: [0, 0.85, 0.05], root: [2, 0, 0], tipR: 24 } },
      ],
      sentir: "Un étirement dans le mollet et à l'avant de la cheville du pied avant.",
      eviter: "Laisser le talon se décoller ou le genou partir vers l'intérieur.",
    };
  })(),

  // Isométrie : la jambe pousse contre un rouleau bloqué, à 60° de flexion (Rio 2015).
  "Iso leg extension unilatérale @60° (genou)": {
    view: { az: 78, el: 12 }, muscles: { main: ["quadricepsL"], second: [] }, sides: true, side: "L", rest: LEG_SEAT, pin: { p: "pelvis", z: 0 },
    props: { station: "legExt", side: "L", locked: true },
    frames: [
      { d: 2, hold: 0.6, cue: "Assis, dos calé, les deux genoux à 90°", pose: { ...LEG_EXT_BASE, ...LR("knee", 90) } },
      { d: 2, hold: 4, cue: "Monter une jambe jusqu'à 60° de flexion et tenir, effort à 70 %, sans douleur", pose: { ...LEG_EXT_BASE, kneeL: 60, kneeR: 90 } },
    ],
    sentir: "Le quadriceps qui tient, une tension stable, sans à-coup.",
    eviter: "Tendre complètement le genou ou forcer au-delà du seuil de douleur.",
  },

  // Résistance fixe : une sangle coincée sous le pied.
  "Iso flexion coude prise marteau + supination": {
    view: { az: 62, el: 8 }, muscles: { main: ["bicepsL", "avantBrasL"], second: [] }, touch: FEET4, sides: true, side: "L", props: { strap: "L", side: "L" },
    frames: [
      { d: 2, hold: 0.5, cue: "Debout, coude au corps, pouce vers le haut",
        pose: stand(0.975, 0, 0, { shL: [0, 7, 0], elL: 80, gripL: [0, 1, 0.2] }) },
      { d: 0.8, hold: 4, cue: "Tirer à 90° contre une résistance fixe et tenir, sans douleur ; même chose paume vers le haut",
        pose: stand(0.975, 0, 0, { shL: [0, 7, 0], elL: 90, gripL: [0, 1, 0] }) },
    ],
    sentir: "Le biceps et l'avant-bras qui tiennent, sans tiraillement au pli du coude.",
    eviter: "Avancer le coude ou hausser l'épaule pour tenir.",
  },

  // Repères (fiche mobilité, § 16b) : flexion du dos de 30 à 45°, l'angle de la hanche ne change pas.
  "Core — Crunch machine": (() => {
    const base = { root: [-6, 0, 0], ...LR("hip", [84, 6, 0]), ...LR("knee", 80), handFrame: "chest", ...both("hand", [0.19, 0.225, 0.215]), ...both("grip", [-1, 0, 0]), ...both("elbow", [0.35, -1, 0.7]) };
    return {
      view: { az: 78, el: 10 }, muscles: { main: ["abdos"], second: ["obliques"] }, rest: { points: ["pelvis"], y: 0.46 }, pin: { p: "pelvis", z: 0 },
      props: { station: "crunch" },
      frames: [
        { d: 2, hold: 0.5, cue: "Assis, mains sur les poignées, dos long", pose: base },
        { d: 2, hold: 0.8, cue: "Enrouler le buste, les côtes vers le bassin, puis remonter en freinant", pose: { ...base, spine: [23, 0, 0], chest: [20, 0, 0], neck: [10, 0, 0] } },
      ],
      sentir: "Les abdominaux qui raccourcissent, le bassin immobile.",
      eviter: "Tirer avec les bras ou plier aux hanches au lieu d'enrouler le dos.",
    };
  })(),

  // Repères (23/12/2026, docs/demos-3d, § 18) : bras et jambe opposés dans l'axe du dos, à l'horizontale, tenue
  // de 3 s, puis l'autre diagonale ; bassin et dos immobiles (bassin posé à la main, jamais recalé).
  "Bird dog": (() => {
    const four = quad(83, 90, { pos: [0, 0.49, 0.04], spine: [-2, 0, 0], chest: [4, 0, 0], neck: [-6, 0, 0] });
    const out = { ...four, handL: [0.19, 0.57, 1.086], palmL: [0, 0.05, 1], palmNL: [-1, 0, 0], elbowL: [0.4, -1, 0], hipR: [-6, 0, 0], kneeR: 2, ankleR: -8, neck: [-10, 0, 0] };
    const back = { ...four, palmNL: [0, -1, 0], palmNR: [0, -1, 0] };
    return {
      view: { az: 66, el: 12 }, muscles: { main: ["lombaires", "fessiers"], second: ["abdos", "obliques", "deltAnt", "ischios"] }, props: { mat: true },
      frames: [
        { d: 1.8, hold: 0.5, cue: "À quatre pattes, mains sous les épaules, genoux sous les hanches, dos plat", pose: back },
        { d: 1.8, hold: 3, cue: "Tendre un bras devant et la jambe opposée derrière, tenir 3 secondes, le bassin ne tourne pas", pose: { ...back, ...out } },
        { d: 1.8, hold: 0.5, cue: "Revenir sans se laisser tomber", pose: back },
        { d: 1.8, hold: 3, cue: "Changer de côté : l'autre bras, l'autre jambe, le dos ne bouge pas", pose: mirrorPose({ ...back, ...out }) },
      ],
      sentir: "Le bas du dos et le fessier de la jambe tendue, qui empêchent le bassin de tourner.",
      eviter: "Cambrer ou lever la jambe plus haut que le dos.",
    };
  })(),

  // Repères (§ 19) : coude juste sous l'épaule, corps droit de la tête aux pieds (roulis calculé pour que
  // l'avant-bras et le bord du pied touchent le sol), pieds l'un sur l'autre.
  "Gainage latéral": (() => {
    const base = { elL: 90, hipR: [0, -10, 0], ...LR("ankle", 5), shR: [-4, 10, 0], elR: 8, gripL: [0, 1, 0] };
    const up = { ...base, root: [0, 0, -74.5], shL: [0, 74.5, 0], neck: [0, 0, 2] };
    return {
      view: { az: 22, el: 12 }, muscles: { main: ["obliquesL", "moyenFessierL"], second: ["abdos", "lombaires", "deltLatL"] },
      pin: { p: "elL", z: 0, x: 0.5 }, touch: ["elL"], sides: true, side: "L", props: { mat: { across: true } },
      frames: [
        { d: 1.6, hold: 0.6, cue: "Sur le côté, avant-bras au sol, coude sous l'épaule, pieds l'un sur l'autre",
          pose: { ...base, root: [0, 0, -84.5], spine: [0, 0, 24], chest: [0, 0, 14.4], shL: [0, 46.1, 0], shR: [-6, 34, 0], elR: 20, neck: [0, 0, -10], hipL: [20, 0, 0], hipR: [20, -10, 0], ...LR("knee", 40) } },
        { d: 1.6, hold: 4, cue: "Monter le bassin : une ligne droite de la tête aux pieds, et respirer", pose: up },
      ],
      sentir: "Le côté de la taille et de la hanche, près du sol.",
      eviter: "Laisser le bassin descendre ou l'épaule remonter vers l'oreille. Trop dur : genoux pliés au sol.",
    };
  })(),

  "Core — Planche": (() => {
    const base = { ...LR("el", 90), neck: [-8, 0, 0], ...LR("ankle", 22), toes: 1, ...LR("grip", [0, 1, 0]) };
    return {
      view: { az: 80, el: 10 }, muscles: { main: ["abdos", "obliques"], second: ["fessiers", "quadriceps", "deltAnt"] }, touch: ["ballL", "ballR", "elL", "elR"], props: { mat: true },
      frames: [
        { d: 2, hold: 2.5, cue: "Sur les avant-bras et les pointes de pieds, corps aligné de la tête aux talons", pose: { ...base, root: [82.6, 0, 0], ...LR("sh", [82.6, 0, 0]) } },
        { d: 2, hold: 2.5, cue: "Serrer les fessiers, rentrer les côtes, respirer sans laisser le bassin descendre", pose: { ...base, root: [81.8, 0, 0], spine: [1.6, 0, 0], ...LR("sh", [82.6, 0, 0]) } },
      ],
      sentir: "Toute la sangle abdominale, sans pincement dans le bas du dos.",
      eviter: "Laisser le bassin descendre ou monter les fesses : la ligne reste droite.",
    };
  })(),

  // ---------------------------------------------------------------- Haltères, barre, bancs

  // Repères (NSCA, ACE, Rodríguez-Ridao 2020) : en bas, bras à ~50-55° du buste, coude à ~90-100°,
  // avant-bras verticaux, haltères à hauteur du milieu de la poitrine ; en haut, bras presque tendus
  // au-dessus des épaules, haltères qui ne se touchent pas. Positions des mains calculées.
  "Développé couché haltères": (() => {
    const base = { root: [-90, 0, 0], neck: [4, 0, 0], ...both("foot", [0.3, 0.085, 0.4]), ...LR("yaw", 15), ...both("kneePole", [0.4, 1, 0.3]), ...both("elbow", [0.23, -0.07, 0.16]), ...PRONE, ...LR("scap", [-0.005, -0.015]) };
    const top = { ...base, ...both("hand", [0.205, 1.135, -0.455]) };
    const low = { ...base, ...both("hand", [0.41, 0.82, -0.314]) };
    return {
      view: { az: 52, el: 20 }, muscles: { main: ["pecs"], second: ["deltAnt", "triceps"] },
      rest: { points: ["pelvis", "spine", "chest", "ribs", "head"], y: 0.45 }, pin: { p: "pelvis", z: 0 }, touch: FEET4,
      props: { dumbbells: true, bench: { back: 0 } },
      frames: [
        { d: 1.2, hold: 0.6, cue: "Allongé, pieds à plat, omoplates serrées, bras tendus au-dessus des épaules", pose: top },
        { d: 2.2, hold: 0.3, cue: "Descendre jusqu'au milieu de la poitrine, coudes à 45-60° du buste, avant-bras verticaux", pose: low },
        { d: 1.2, hold: 0.6, cue: "Pousser vers le haut, les haltères se rapprochent sans se toucher", pose: top },
      ],
      sentir: "Les pectoraux qui s'étirent en bas et poussent en remontant.",
      eviter: "Ouvrir les coudes à 90° du buste ou décoller les fesses du banc.",
    };
  })(),

  // Repères : banc entre 30 et 45° (haut des pectoraux à 30° chez Rodríguez-Ridao 2020, à 44° chez
  // Trebs 2010 ; au-delà, l'épaule prend le relais), montré à 30°. Mêmes repères de bras qu'au banc
  // plat, trajectoire verticale au-dessus du haut de la poitrine.
  "Développé incliné haltères": (() => {
    const base = { root: [-60, 0, 0], neck: [10, 0, 0], ...SEATED_FEET, ...both("elbow", [0.22, -0.13, 0.13]), ...PRONE, ...LR("scap", [-0.005, -0.015]) };
    const top = { ...base, ...both("hand", [0.205, 1.374, -0.41]) };
    const low = { ...base, ...both("hand", [0.41, 0.97, -0.296]) };
    return {
      view: { az: 62, el: 14 }, muscles: { main: ["pecsHaut", "pecs"], second: ["deltAnt", "triceps"] },
      rest: SEATED, pin: { p: "pelvis", z: 0 }, touch: FEET4, props: { dumbbells: true, bench: { back: 30 } },
      frames: [
        { d: 1.2, hold: 0.6, cue: "Dossier à 30°, dos et tête calés, bras tendus au-dessus du haut de la poitrine", pose: top },
        { d: 2.2, hold: 0.3, cue: "Descendre sur les côtés du haut de la poitrine, coudes à 45-60° du buste, avant-bras verticaux", pose: low },
        { d: 1.2, hold: 0.6, cue: "Pousser vers le haut, à la verticale des épaules", pose: top },
      ],
      sentir: "Le haut des pectoraux et l'avant des épaules.",
      eviter: "Monter le dossier au-delà de 45° (l'épaule travaille à la place des pectoraux) ou cambrer.",
    };
  })(),

  // Repères (NSCA, ACE) : en bas, haltères à hauteur d'épaules, avant-bras verticaux, coudes à ~90-100°
  // et ~30° en avant du plan du corps ; en haut, coudes tendus sans verrouiller, haltères au-dessus
  // de la tête.
  "Développé militaire haltères": (() => {
    const base = { root: [-12, 0, 0], neck: [6, 0, 0], ...SEATED_FEET, ...both("elbow", [0.24, -0.06, 0.14]), ...PRONE };
    const low = { ...base, ...both("hand", [0.432, 1.275, 0.04]) };
    const top = { ...base, ...both("hand", [0.2, 1.648, -0.05]) };
    return {
      view: { az: 28, el: 8 }, muscles: { main: ["deltAnt", "deltLat"], second: ["triceps", "trapezes"] },
      rest: SEATED, pin: { p: "pelvis", z: 0 }, touch: FEET4, props: { dumbbells: true, bench: { back: 78 } },
      frames: [
        { d: 1.2, hold: 0.5, cue: "Dos calé, haltères à hauteur d'épaules, avant-bras verticaux, coudes un peu en avant", pose: low },
        { d: 1.3, hold: 0.4, cue: "Pousser au-dessus de la tête jusqu'aux bras tendus, sans cambrer", pose: top },
        { d: 2, hold: 0.3, cue: "Redescendre en freinant jusqu'aux épaules", pose: low },
      ],
      sentir: "Le devant et le côté des épaules.",
      eviter: "Décoller le dos du dossier, cambrer, ou ouvrir les coudes complètement sur les côtés.",
    };
  })(),

  // Repères (ACE, Coratella 2020) : montée jusqu'à 90° (bras parallèles au sol, pas plus haut), coude
  // fléchi de 15° et fixe, dans le plan de l'omoplate (15-30° en avant du plan du corps, montré à
  // 25°), rotation neutre : jamais le pouce vers le bas.
  "Élévations latérales haltères": (() => {
    const base = stand(0.975, 0, 5, { neck: [-5, 0, 0], bend: 15, ...both("elbow", [0.1, 0, -1]), ...NEUTRAL });
    const low = { ...base, ...both("hand", [0.27, 0.885, 0.09]) };
    const high = { ...base, ...both("hand", [0.715, 1.463, 0.28]) };
    return {
      view: { az: 28, el: 8 }, muscles: { main: ["deltLat"], second: ["deltAnt", "trapezes", "coiffe"] }, touch: FEET4, props: { dumbbells: true }, fixedElbow: "LR",
      frames: [
        { d: 1.2, hold: 0.4, cue: "Debout, buste légèrement penché, coudes à peine fléchis, haltères devant les cuisses", pose: low },
        { d: 1.2, hold: 0.4, cue: "Monter les bras un peu en avant du corps jusqu'à l'horizontale, pas plus haut, sans élan", pose: high },
        { d: 2, hold: 0.2, cue: "Redescendre en freinant, les coudes gardent le même angle", pose: low },
      ],
      sentir: "Le côté des épaules, du début à la fin du mouvement.",
      eviter: "Hausser les épaules, monter au-dessus de l'horizontale, tourner le pouce vers le bas ou donner de l'élan.",
    };
  })(),

  // Repères (ACE) : coude de ~0 à 130-140° de flexion (montré jusqu'à 120° : au-delà, l'haltère entrerait
  // dans l'épaule du mannequin, très musclé), bras vertical collé au flanc et immobile,
  // prise neutre (celle à privilégier pour le tendon distal du biceps).
  "Curl marteau (prise neutre)": (() => {
        return {
      view: { az: 48, el: 8 }, muscles: { main: ["biceps", "avantBras"], second: [] }, touch: FEET4, props: { dumbbells: true },
      frames: [
        { d: 1.2, hold: 0.3, cue: "Debout, bras le long du corps, pouces vers l'avant", pose: CURL_LOW },
        { d: 1.2, hold: 0.5, cue: "Plier les coudes, pouces vers le haut ; le bras ne bouge pas", pose: CURL_HIGH },
        { d: 2, hold: 0.2, cue: "Redescendre en freinant jusqu'aux bras presque tendus", pose: CURL_LOW },
      ],
      sentir: "L'avant du bras et le dessus de l'avant-bras.",
      eviter: "Balancer le buste ou avancer les coudes pour lever plus lourd.",
    };
  })(),

  // Repères (fiche haltères, § 10) : assis, avant-bras posés sur les cuisses, poignets juste au-delà des
  // genoux ; seul le poignet bouge (~±45°). Haltères légers. Hors séances depuis le 13/11/2026 (douleurs).
  ...(() => {
    const base = { root: [42, 0, 0], neck: [-22, 0, 0], ...both("foot", [0.22, 0.085, 0.45]), ...LR("yaw", 8), ...both("kneePole", [0.2, 1, 0.5]),
      ...both("hand", [0.225, 0.61, 0.505]), ...both("elbow", [0.1, -0.6, -1]), fist: 1 };
    // Main pliée de `deg` au-dessus (ou au-dessous) de l'avant-bras ; `up` : 1 paume au ciel, -1 paume au sol.
    const wrist = (deg, up) => ({ ...base, ...LR("palm", [0, Math.sin(rad(deg - 7)), Math.cos(rad(deg - 7))]), ...LR("palmN", [0, up * Math.cos(rad(deg - 7)), -up * Math.sin(rad(deg - 7))]) });
    const curl = (up, frames, sentir) => ({
      view: { az: 58, el: 14 }, muscles: { main: ["avantBras"], second: [] },
      rest: SEATED, pin: { p: "pelvis", z: 0 }, touch: FEET4, props: { dumbbells: "legers", bench: { back: 0 } },
      frames: frames.map(([deg, d, hold, cue]) => ({ d, hold, cue, pose: wrist(deg, up) })),
      sentir, eviter: "Décoller les avant-bras des cuisses ou prendre lourd. Stop si le poignet fait mal.",
    });
    return {
      "Curl poignets pronation": curl(-1, [
        [-42, 1.8, 0.4, "Avant-bras posés sur les cuisses, paumes vers le sol, laisser descendre les mains"],
        [40, 1.4, 0.7, "Relever le dos des mains vers le plafond, seuls les poignets bougent"],
      ], "Le dessus de l'avant-bras."),
      "Curl poignets supination": curl(1, [
        [-45, 1.8, 0.4, "Avant-bras posés sur les cuisses, paumes vers le plafond, laisser descendre les mains"],
        [45, 1.4, 0.7, "Enrouler les poignets vers le haut, les avant-bras restent posés"],
      ], "Le dessous de l'avant-bras."),
    };
  })(),

  // Repères (ACE, ExRx) : buste penché de 70-85°, coude fléchi de 18° et fixe, bras ouverts jusqu'au
  // niveau du dos (~80-90°), prise neutre.
  "Oiseau haltères": (() => {
    const base = { root: [57, 0, 0], spine: [15, 0, 0], chest: [12, 0, 0], neck: [-24, 0, 0], bend: 18,
      ...both("foot", [0.16, 0.085, 0.42]), ...LR("yaw", 5), ...both("kneePole", [0.1, 1, 0.5]), ...both("elbow", [0.2, 0.6, -0.8]), ...NEUTRAL };
    const low = { ...base, ...both("hand", [0.33, 0.12, 0.47]) };
    const high = { ...base, ...both("hand", [0.765, 0.7, 0.5]) };
    return {
      view: { az: 146, el: 30 }, muscles: { main: ["deltPost"], second: ["milieuDos", "trapezes", "coiffe"] },
      rest: SEATED, pin: { p: "pelvis", z: 0 }, touch: FEET4, props: { dumbbells: true, bench: { back: 0 } }, fixedElbow: "LR",
      frames: [
        { d: 1.2, hold: 0.4, cue: "Assis au bout du banc, poitrine sur les cuisses, haltères sous les genoux, prise neutre", pose: low },
        { d: 1.3, hold: 0.6, cue: "Ouvrir les bras sur les côtés jusqu'au niveau du dos, coudes légèrement fléchis et fixes", pose: high },
        { d: 2, hold: 0.2, cue: "Redescendre en freinant", pose: low },
      ],
      sentir: "L'arrière des épaules et le haut du dos, entre les omoplates.",
      eviter: "Plier les coudes pour tirer, ou relever le buste pour aider.",
    };
  })(),

  "Squat sur sécurités": (() => {
    const up = { pos: [0, 0.97, 0.05], root: [10, 0, 0], neck: [-6, 0, 0], ...SQUAT_FEET, ...BAR_ON_BACK };
    return {
      view: { az: 35, el: 24 }, muscles: { main: ["quadriceps", "fessiers"], second: ["adducteurs", "lombaires"] }, touch: FEET4,
      props: { barbell: true, rack: { z: 0.03, safety: SQUAT_SAFETY } },
      frames: [
        { d: 1, hold: 1, cue: "Barre sur le haut du dos, pieds largeur d'épaules, pointes légèrement ouvertes", pose: up },
        { d: 3, hold: 0.8, onSafety: true, cue: "Descendre en 3 secondes jusqu'à poser la barre sur les sécurités (~60° de genou), puis arrêt complet",
          pose: { ...up, pos: [0, 0.843, -0.1], root: [30, 0, 0], neck: [-18, 0, 0] } },
        { d: 0.8, hold: 1, cue: "Remonter de façon explosive, genoux dans l'axe des pieds", pose: up },
      ],
      sentir: "Les quadriceps et les fessiers ; au genou, une gêne de 3/10 au plus.",
      eviter: "Rebondir sur les sécurités ou laisser les genoux rentrer vers l'intérieur.",
    };
  })(),

  "Mollets debout à la barre": (() => {
    const base = { root: [2, 0, 0], ...LR("knee", 3), ...BAR_ON_BACK, toes: 1 };
    return {
      view: { az: 118, el: 6 }, muscles: { main: ["mollets"], second: [] },
      rest: { points: ["ballL", "ballR", "toeL", "toeR"], y: 0.1 }, pin: { p: "ballL", z: 0.14 },
      props: { barbell: true, rack: { z: 0.06 }, step: { z: 0.2, d: 0.2, h: 0.1, w: 0.7 } },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Barre sur le dos, l'avant des pieds sur la cale, talons dans le vide", pose: { ...base, ...LR("ankle", 20) } },
        { d: 0.7, hold: 0.5, cue: "Monter vite sur la pointe des pieds, le plus haut possible", pose: { ...base, ...LR("ankle", -32) } },
        { d: 2, hold: 0.6, cue: "Redescendre en 2 secondes, talons sous la cale, pause en bas sans rebond", pose: { ...base, ...LR("ankle", 20) } },
      ],
      sentir: "Les mollets, étirés en bas et contractés en haut.",
      eviter: "Plier les genoux pour aider ou rebondir en bas.",
    };
  })(),

  // Repères (§ 20) : talons à mi-hauteur (~22° sur les ~45° possibles), genoux tendus, tenue ; les mains au
  // mur, pour l'équilibre seulement.
  "Iso mollets debout": (() => {
    const F = { ...both("foot", [0.1, 0.085, 0]), ...LR("yaw", 3), ...both("hand", [0.24, 1.3, 0.365]), ...both("palm", [0, 1, 0]), ...LR("palmN", [0, 0, 1]), ...both("elbow", [0.5, -1, -0.2]) };
    return {
      view: { az: 112, el: 8 }, muscles: { main: ["mollets"], second: [] }, touch: ["toeL", "toeR"], props: { wall: { z: 0.4, side: "front" } },
      frames: [
        { d: 1.6, hold: 0.8, cue: "Debout, genoux tendus, les mains au mur juste pour l'équilibre", pose: { ...F, pos: [0, 0.973, 0], root: [2, 0, 0] } },
        { d: 1.6, hold: 5, cue: "Monter les talons à mi-hauteur et tenir sans bouger, genoux tendus", pose: { ...F, pos: [0, 1.006, 0.045], root: [2, 0, 0], ...LR("tip", 22) } },
      ],
      sentir: "Une tension forte et régulière dans les mollets, sans douleur vive au tendon.",
      eviter: "Plier les genoux, rebondir, ou s'appuyer sur le mur.",
    };
  })(),

  // Soins (24/12/2026, demandés par Yoann ; consignes de docs/douleurs/, repères dans docs/demos-3d, § 21).
  "Mollets debout sur une jambe": (() => {
    const base = { hipR: [14, 0, 0], kneeR: 58, ankleR: -10, handR: [-0.2, 1.42, 0.505], palmR: [0, 1, 0], palmNR: [0, 0, 1], elbowR: [-0.5, -1, -0.2], shL: [0, 9, 0], elL: 10 };
    return {
      view: { az: 118, el: 6 }, muscles: { main: ["molletsL"], second: [] }, sides: true, side: "L",
      props: { step: { z: 0.14, d: 0.2, h: 0.1, w: 0.7 }, wall: { z: 0.54, side: "front" } },
      frames: [
        { d: 3, hold: 0.5, cue: "Descendre en 3 secondes, talon sous la marche, sans rebond", pose: oneLeg(-18, 0.1, 2, base) },
        { d: 3, hold: 0.5, cue: "Monter en 3 secondes sur la pointe du pied, genou tendu, une main sur l'appui", pose: oneLeg(32, 0.1, 2, base) },
      ],
      sentir: "Le mollet de la jambe d'appui, étiré en bas, serré en haut.",
      eviter: "Plier le genou, rebondir en bas ou tirer sur l'appui.",
    };
  })(),

  "Mollets assis (machine)": (() => {
    const at = (tip, hy) => ({ root: [4, 0, 0], ...both("foot", [0.11, 0.205, 0.42]), ...LR("yaw", 3), ...LR("tip", tip), ...both("kneePole", [0.02, 1, 0.3]), ...both("hand", [0.15, hy, 0.47]), ...both("elbow", [0.5, -1, -0.4]), ...PRONE });
    return {
      view: { az: 62, el: 10 }, muscles: { main: ["mollets"], second: [] }, rest: { points: ["pelvis"], y: 0.52 }, pin: { p: "pelvis", z: 0 },
      props: { station: "molletsAssis" },
      frames: [
        { d: 3, hold: 0.5, cue: "Descendre en 3 secondes, talons sous la cale, sans rebond", pose: at(-16, 0.8) },
        { d: 3, hold: 0.5, cue: "Monter les talons en 3 secondes, genoux sous le boudin", pose: at(26, 0.86) },
      ],
      sentir: "Le bas du mollet, plus profond que genou tendu.",
      eviter: "Rebondir en bas ou tirer sur les poignées.",
    };
  })(),

  // Jambes fixes à 45° ; tout le mouvement est à la hanche (de 0 à 65°), dos droit, sans dépasser la ligne.
  "Extension au banc à lombaires": (() => {
    const at = (flex) => { const p = 45 + flex; return { pos: [0, 0.86 + 0.04 * Math.cos(rad(p)), 0.04 * Math.sin(rad(p))], root: [p, 0, 0], ...LR("hip", [flex, 2, 0]), ...LR("knee", 2), ...LR("ankle", 0),
      handFrame: "chest", handL: [-0.09, 0.09, 0.165], handR: [0.09, 0.05, 0.2], ...both("elbow", [1, -0.6 * Math.cos(rad(p)) - 0.46 * Math.sin(rad(p)), -0.6 * Math.sin(rad(p)) + 0.46 * Math.cos(rad(p))]) }; };
    return {
      view: { az: 74, el: 8 }, muscles: { main: ["lombaires", "fessiers"], second: ["ischios"] }, props: { station: "lombaires" },
      frames: [
        { d: 2, hold: 0.6, cue: "Pieds bloqués, bassin sur le coussin, corps aligné, bras croisés sur la poitrine", pose: at(0) },
        { d: 2.4, hold: 0.4, cue: "Descendre le buste en pliant aux hanches, dos droit", pose: at(65) },
        { d: 2, hold: 0.6, cue: "Remonter jusqu'à l'alignement avec les jambes, sans cambrer", pose: at(0) },
      ], cut: true,
      sentir: "Le bas du dos, les fessiers et l'arrière des cuisses.",
      eviter: "Monter plus haut que la ligne des jambes ou arrondir le dos.",
    };
  })(),

  "Repos jambes sur un banc": (() => {
    const at = (c) => ({ root: [-90, 0, 0], chest: [c, 0, 0], neck: [5, 0, 0], ...LR("hip", [90, 3, 0]), ...LR("knee", 90), ...LR("ankle", -8), ...ARMS_FLOOR });
    return {
      view: { az: 70, el: 16 }, muscles: { main: ["lombaires"], second: [] }, pin: { p: "pelvis", z: 0 }, touch: ["pelvis"], props: { mat: true, cross: { z: 0.31, d: 0.3, w: 1.1, h: 0.465 } },
      frames: [
        { d: 4, hold: 0.5, cue: "Sur le dos, mollets posés sur le banc, hanches et genoux à 90°, inspirer lentement", pose: at(0) },
        { d: 4, hold: 0.5, cue: "Expirer longtemps, laisser le bas du dos se poser, sans rien forcer", pose: at(2.5) },
      ],
      sentir: "Le bas du dos qui se relâche contre le sol.",
      eviter: "Pousser avec les jambes ou retenir sa respiration.",
    };
  })(),

  "Équilibre sur une jambe": (() => {
    const base = { ...LR("sh", [6, 16, 0]), ...LR("el", 22) };
    return {
      view: { az: 40, el: 8 }, muscles: { main: ["moyenFessierL"], second: ["molletsL", "tibialL", "fessiersL"] }, touch: ["toeL", "heelL"], sides: true, side: "L", props: { post: { z: 0.62 } },
      frames: [
        { d: 1.6, hold: 0.5, cue: "Debout, un appui à portée de main, passer le poids sur un pied", pose: oneLeg(0, 0, 1, { ...base, hipR: [20, 0, 0], kneeR: 46, ankleR: 6 }) },
        { d: 1.6, hold: 5, cue: "Lever un peu l'autre genou et tenir, bassin droit, regard devant", pose: oneLeg(0, 0, 1, { ...base, hipR: [42, 0, 0], kneeR: 66, ankleR: -4 }) },
      ],
      sentir: "Le côté de la hanche d'appui et le pied qui corrige sans arrêt.",
      eviter: "Laisser le bassin tomber du côté levé ou le genou rentrer.",
    };
  })(),

  "Curl marteau, descente lente": {
    view: { az: 48, el: 8 }, muscles: { main: ["biceps", "avantBras"], second: [] }, touch: FEET4, props: { dumbbells: true },
    frames: [
      { d: 3, hold: 0.4, cue: "Descendre en 3 secondes, en freinant jusqu'en bas, coudes contre le corps", pose: CURL_LOW },
      { d: 1.2, hold: 0.4, cue: "Monter normalement, pouces vers le haut, le bras ne bouge pas", pose: CURL_HIGH },
    ],
    sentir: "L'avant du bras et le dessus de l'avant-bras qui freinent la descente.",
    eviter: "Lâcher la descente ou balancer le buste. Stop si le coude dépasse 5/10.",
  },

  // Repères : genou à ~15-18°, fixe ; bras tendus, la barre reste contre les cuisses puis au-dessus du
  // milieu du pied ; buste penché de ~70°.
  "Soulevé de terre roumain": (() => {
    const A = { ...both("elbow", [0.3, 0, -1]), bend: 3, ...PRONE, ...LR("yaw", 4) };
    const top = stance(15, 0, 3, { ...A, ...both("hand", [0.25, 0.9, 0.11]) });
    const mid = stance(16, -0.2, 42, { ...A, neck: [-14, 0, 0], ...both("hand", [0.25, 0.68, 0.09]) });
    const low = stance(18, -0.335, 70, { ...A, neck: [-25, 0, 0], ...both("hand", [0.25, 0.44, 0.06]) });
    return {
      view: { az: 58, el: 12 }, muscles: { main: ["ischios", "fessiers"], second: ["lombaires", "dorsaux", "avantBras"] }, touch: FEET4, cut: true, fixedElbow: "LR",
      props: { barbell: true },
      frames: [
        { d: 1.2, hold: 0.6, cue: "Debout, barre contre les cuisses, prise largeur d'épaules, genoux déverrouillés", pose: top },
        { d: 1.2, hold: 0, cue: "Reculer les fesses, dos plat : la barre glisse le long des cuisses", pose: mid },
        { d: 1.3, hold: 0.4, cue: "Jusque sous les genoux, sans arrondir le dos", pose: low },
        { d: 0.8, hold: 0, cue: "Remonter en poussant les hanches vers l'avant", pose: mid },
        { d: 0.7, hold: 0.6, cue: "Debout, fessiers serrés, sans se pencher en arrière", pose: top },
      ],
      sentir: "L'arrière des cuisses qui s'étire, puis les fessiers en remontant.",
      eviter: "Arrondir le dos ou plier les genoux comme un squat : ce sont les hanches qui reculent.",
    };
  })(),

  // ---------------------------------------------------------------- Poulies et machines
  // Repères : docs/demos-3d/technique-machines-poulies.md (ACE, NSCA, études citées).

  // Buste incliné de 30° au plus (ACE ; ici 12 à 18°), poignée jusqu'au haut de la poitrine, coudes qui
  // descendent le long des côtes, pliés de 100-120° en bas. Choix de Yoann : prise neutre.
  "Tirage vertical prise neutre": (() => {
    const base = { neck: [4, 0, 0], ...both("foot", [0.2, 0.085, 0.43]), ...LR("yaw", 8), ...both("kneePole", [0.2, 1, 0.6]), ...LR("grip", [0, 0, -1]) };
    const top = { ...base, root: [-12, 0, 0], ...both("hand", [0.2, 1.67, 0]), ...both("elbow", [0.35, -0.55, 1]), ...LR("scap", [0.012, 0]) };
    const low = { ...base, root: [-18, 0, 0], ...both("hand", [0.2, 1.08, 0.13]), ...both("elbow", [0.35, -1, -0.35]), ...LR("scap", [-0.018, -0.012]) };
    return {
      view: { az: 128, el: 12 }, muscles: { main: ["dorsaux"], second: ["biceps", "milieuDos", "deltPost", "avantBras"] },
      rest: { points: ["pelvis"], y: 0.47 }, pin: { p: "pelvis", z: 0 }, touch: FEET4, pull: [100, 122], props: { station: "tirage" },
      frames: [
        { d: 1.2, hold: 0.5, cue: "Assis, cuisses calées, buste un peu en arrière, bras tendus, prise neutre", pose: top },
        { d: 1.3, hold: 0.6, cue: "Tirer la poignée jusqu'au haut de la poitrine, coudes vers les hanches", pose: low },
        { d: 2, hold: 0.2, cue: "Remonter en contrôlant jusqu'aux bras tendus, épaules qui s'étirent", pose: top },
      ],
      sentir: "Les dorsaux, sous les bras, qui tirent les coudes vers le bas.",
      eviter: "Se pencher en arrière de plus de 30° ou tirer avec les bras seuls, coudes en avant.",
    };
  })(),

  // Buste vertical (léger allongement vers l'avant au départ), genoux à ~20-25°, poignée jusqu'au haut
  // du ventre, coudes juste derrière le tronc. Choix de Yoann : poulie basse assise ; prise neutre.
  "Rowing poulie basse": (() => {
    const base = { ...both("foot", [0.13, 0.27, 0.8]), ...both("kneePole", [0.1, 1, 0.3]), sole: -62, ...both("elbow", [0.3, -0.5, -1]), ...UPRIGHT };
    const reach = { ...base, root: [12, 0, 0], neck: [-6, 0, 0], ...both("hand", [0.045, 0.86, 0.68]), ...LR("scap", [0, 0.03]) };
    const pull = { ...base, root: [-1, 0, 0], ...both("hand", [0.045, 0.8, 0.235]), ...LR("scap", [-0.005, -0.02]) };
    return {
      view: { az: 66, el: 14 }, muscles: { main: ["dorsaux", "milieuDos"], second: ["biceps", "deltPost", "trapezes"] },
      rest: { points: ["pelvis"], y: 0.4 }, pin: { p: "pelvis", z: 0 }, pull: [88, 116], props: { station: "rowing" },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Assis, pieds calés, genoux légèrement fléchis, bras tendus, dos droit", pose: reach },
        { d: 1.3, hold: 0.6, cue: "Tirer la poignée jusqu'au haut du ventre, buste vertical, coudes juste derrière le corps", pose: pull },
        { d: 2, hold: 0.2, cue: "Rendre en contrôlant, bras tendus, les épaules s'avancent un peu", pose: reach },
      ],
      sentir: "Le milieu du dos, entre les omoplates, qui se serrent en fin de tirage.",
      eviter: "Basculer le buste d'avant en arrière pour tirer, ou hausser les épaules.",
    };
  })(),

  // Machine à disques avec plastron (27/11/2026, choisie par Yoann sur des images) : assis, poitrine
  // contre le coussin, prise neutre (poignées verticales, coudes près du corps, ~10-20° d'écart),
  // poignées au bas des pectoraux bras tendus ; en fin de tirage, coudes alignés avec le tronc ou un peu
  // derrière (fiche « Machine à disques (plastron) », repères d'animation).
  "Rowing machine à disques": (() => {
    const pose = (z, scap) => ({ root: [0, 0, 0], ...ON_SEAT, ...UPRIGHT, ...both("hand", [0.21, 0.86, z]), ...both("elbow", [0.25, -0.6, -1]), ...LR("scap", scap) });
    return {
      view: { az: 105, el: 12 }, muscles: { main: ["milieuDos", "dorsaux"], second: ["deltPost", "biceps", "trapezes"] },
      rest: { points: ["pelvis"], y: 0.45 }, pin: { p: "pelvis", z: 0 }, pull: [88, 116], props: { station: "rowingPlastron", load: "disque" },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Assis, poitrine contre le coussin, poignées au bas des pectoraux, bras tendus, prise neutre", pose: pose(0.575, [0, 0.03]) },
        { d: 1.3, hold: 0.6, cue: "Tirer les coudes en arrière le long du corps, jusqu'à les aligner avec le tronc, omoplates serrées", pose: pose(0.25, [-0.005, -0.02]) },
        { d: 2, hold: 0.2, cue: "Rendre en contrôlant, bras tendus, la poitrine reste sur le coussin", pose: pose(0.575, [0, 0.03]) },
      ],
      sentir: "Le milieu du dos, entre les omoplates, qui se serrent en fin de tirage.",
      eviter: "Décoller la poitrine du coussin, hausser les épaules, ou tirer avec les bras sans bouger les omoplates.",
    };
  })(),

  // Coudes fixes à 20°, les bras partent ~35° sous l'horizontale et finissent mains à hauteur du menton.
  "Écarté poulie basse": (() => {
    const base = { bend: 20 };
    return {
      view: { az: 32, el: 10 }, muscles: { main: ["pecsHaut", "pecs"], second: ["deltAnt", "biceps"] }, touch: FEET4, fixedElbow: "LR", props: { station: "vis-a-vis" },
      frames: [
        { d: 1.2, hold: 0.5, cue: "Debout entre les poulies basses, bras ouverts vers le bas, coudes légèrement fléchis",
          pose: stand(0.975, 0, 4, { ...base, ...both("hand", [0.655, 1.13, 0.04]), ...both("elbow", [0.4, -0.6, -1]), ...both("grip", [0.5, 0.85, 0.1]) }) },
        { d: 1.4, hold: 0.6, cue: "Ramener les mains devant soi, de bas en haut, jusqu'à hauteur du menton",
          pose: stand(0.975, 0, 4, { ...base, ...both("hand", [0.05, 1.56, 0.56]), ...both("elbow", [1, -0.7, 0]), ...both("grip", [0, 1, 0]) }) },
        { d: 2, hold: 0.2, cue: "Rouvrir lentement, sans changer l'angle des coudes, jusqu'à l'étirement", pose: null },
      ],
      sentir: "Le haut des pectoraux, étirés en bas et serrés en haut.",
      eviter: "Plier les coudes pour pousser (cela devient un développé) ou cambrer.",
    };
  })(),

  // Montée jusqu'à 90°, coude presque tendu et fixe, rotation neutre (Coratella 2020). Consigne de la
  // séance : poulie à hauteur de main, câble derrière le corps.
  "Élévations latérales poulie": (() => {
    const base = { bend: 12, elbowL: [0.1, 0, -1], gripL: [0, 0, 1] };
    return {
      view: { az: 24, el: 10 }, muscles: { main: ["deltLatL"], second: ["deltAntL", "trapezesL", "coiffeL"] }, touch: FEET4, sides: true, side: "L", fixedElbow: "L",
      props: { station: "poulie", side: "L", at: [-0.62, -0.46], pulley: 0.86, grip: "poignee" },
      frames: [
        { d: 1.2, hold: 0.4, cue: "De profil à la poulie, le câble passe derrière le corps, main à côté de la cuisse",
          pose: stand(0.975, 0, 5, { ...base, handL: [0.26, 0.89, -0.09] }) },
        { d: 1.2, hold: 0.4, cue: "Monter le bras sur le côté, un peu en avant, jusqu'à l'horizontale",
          pose: stand(0.975, 0, 5, { ...base, handL: [0.74, 1.463, 0.2] }) },
        { d: 2, hold: 0.2, cue: "Redescendre en freinant, la poulie garde le muscle sous tension en bas", pose: null },
      ],
      sentir: "Le côté de l'épaule, y compris en bas du mouvement.",
      eviter: "Hausser l'épaule, pencher le buste vers la poulie ou dépasser l'horizontale.",
    };
  })(),

  // Bras verticaux immobiles le long du corps, coudes de ~100° à ~4°, buste un peu penché ; en bas, les
  // mains sont devant les cuisses, corde écartée. Choix de Yoann : corde.
  "Extension triceps poulie haute": {
    view: { az: 60, el: 8 }, muscles: { main: ["triceps"], second: ["avantBras"] }, touch: FEET4, props: { station: "poulie", at: [0, 0.62], pulley: 2.12, grip: "corde" },
    frames: [
      { d: 1.2, hold: 0.4, cue: "Face à la poulie haute, buste un peu penché, coudes collés au corps, corde à hauteur de poitrine",
        pose: stand(0.975, 0, 10, { neck: [-8, 0, 0], ...LR("sh", [12, 6, -22]), ...LR("el", 100), ...LR("grip", [0, 1, 0]) }) },
      { d: 1.2, hold: 0.5, cue: "Tendre les bras vers le bas, écarter un peu la corde en fin de mouvement",
        pose: stand(0.975, 0, 10, { neck: [-8, 0, 0], ...LR("sh", [14, 7, 0]), ...LR("el", 4), ...LR("grip", [0, 0.1, 1]) }) },
      { d: 2, hold: 0.2, cue: "Remonter en freinant, sans que les coudes avancent", pose: null },
    ],
    sentir: "L'arrière du bras, jusqu'au coude tendu.",
    eviter: "Avancer les coudes ou appuyer avec le poids du corps.",
  },

  // Machine « dips assis » (06/12/2026, remplace l'extension dans Upper A) : assis, dos au dossier,
  // prise neutre de part et d'autre du buste. Départ coudes à ~90° derrière le corps ; arrivée bras
  // presque tendus (~160°), mains le long des hanches. Angles = repères d'animation estimés (fiche
  // « Dips assis machine » de technique-machines-poulies.md).
  "Dips assis machine (poulie)": (() => {
    // Les bras de la machine tournent autour d'un axe bas, derrière le dossier : les mains suivent un
    // arc de cercle, et la poignée reste dans le prolongement du bras.
    const [py, pz] = DIPS_PIVOT, R = 0.66;
    const pose = (y) => {
      const z = pz + Math.sqrt(R * R - (y - py) ** 2);
      return { root: [-3, 0, 0], ...ON_SEAT, ...both("hand", [0.28, y, z]), ...LR("grip", [0, (y - py) / R, (z - pz) / R]), ...both("elbow", [0.15, 0.1, -1]) };
    };
    return {
      view: { az: -58, el: 12 }, muscles: { main: ["triceps"], second: ["pecs", "deltAnt"] },
      rest: { points: ["pelvis"], y: 0.45 }, pin: { p: "pelvis", z: 0 }, props: { station: "dips", pivot: DIPS_PIVOT },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Assis, dos contre le dossier, poignées à hauteur des côtes, coudes pliés vers l'arrière, prise neutre", pose: pose(0.7) },
        { d: 1.3, hold: 0.5, cue: "Pousser les poignées vers le bas jusqu'aux bras presque tendus, coudes près du corps", pose: pose(0.5) },
        { d: 2, hold: 0.2, cue: "Remonter en freinant jusqu'aux coudes à angle droit, sans que les épaules montent", pose: pose(0.7) },
      ],
      sentir: "L'arrière des bras, jusqu'aux coudes presque tendus.",
      eviter: "Décoller le dos du dossier, pencher le buste pour pousser, ou laisser les épaules monter vers les oreilles en haut.",
    };
  })(),

  // Arrivée : coudes à la hauteur des épaules, pliés de 90-110°, mains de part et d'autre du front
  // (rotation externe). Prise neutre sur la corde.
  "Face pull": {
    view: { az: 46, el: 12 }, muscles: { main: ["deltPost", "milieuDos"], second: ["coiffe", "trapezes", "biceps"] }, touch: FEET4, pull: [88, 114],
    props: { station: "poulie", at: [0, 1.3], pulley: 1.6, grip: "corde" },
    frames: [
      { d: 1.2, hold: 0.4, cue: "Face à la poulie à hauteur du visage, bras tendus, corde en prise neutre",
        pose: stand(0.975, 0, 0, { ...both("hand", [0.06, 1.51, 0.565]), ...both("elbow", [1, -0.4, 0]), ...LR("grip", [0, 1, 0]) }) },
      { d: 1.3, hold: 0.6, cue: "Tirer vers le visage, coudes hauts et écartés, mains de part et d'autre du front",
        pose: stand(0.975, 0, -2, { ...both("hand", [0.35, 1.72, 0.14]), ...both("elbow", [1, -0.25, -0.35]), ...LR("grip", [0, 0.25, -1]), ...LR("scap", [0, -0.015]) }) },
      { d: 2, hold: 0.2, cue: "Rendre en contrôlant jusqu'aux bras tendus", pose: null },
    ],
    sentir: "L'arrière des épaules et le haut du dos, entre les omoplates.",
    eviter: "Tirer vers le menton avec les coudes bas, ou se pencher en arrière.",
  },

  // Bras horizontaux, coudes à 15° fixes, de devant jusqu'au plan du corps ; prise neutre (Schoenfeld 2013).
  "Rear delt machine (reverse pec deck)": (() => {
    const base = { root: [0, 0, 0], ...ON_SEAT, bend: 15, ...UPRIGHT };
    return {
      view: { az: 148, el: 24 }, muscles: { main: ["deltPost"], second: ["milieuDos", "trapezes", "coiffe"] },
      rest: { points: ["pelvis"], y: 0.47 }, pin: { p: "pelvis", z: 0 }, touch: FEET4, fixedElbow: "LR", props: { station: "oiseau" },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Assis, poitrine contre le coussin, bras tendus devant, poignées verticales",
          pose: { ...base, ...both("hand", [0.12, 1.065, 0.575]), ...both("elbow", [1, -0.4, 0]) } },
        { d: 1.3, hold: 0.6, cue: "Ouvrir les bras à l'horizontale jusqu'au niveau du corps, coudes légèrement fléchis",
          pose: { ...base, ...both("hand", [0.765, 1.065, 0.02]), ...both("elbow", [0.1, -0.4, -1]), ...LR("scap", [0, -0.015]) } },
        { d: 2, hold: 0.2, cue: "Revenir en contrôlant", pose: null },
      ],
      sentir: "L'arrière des épaules.",
      eviter: "Plier les coudes pour tirer ou décoller la poitrine du coussin.",
    };
  })(),

  // Machine de leg extension : assise à 50 cm, dossier à 10°, cuisses à l'horizontale, rouleau devant
  // le bas du tibia, axe de la machine en face du genou. Isométrie à 60° de flexion (Rio 2015 :
  // 5 × 45 s à ~70 %).
  "Iso leg extension @60° (si genou raide)": {
    view: { az: 72, el: 12 }, muscles: { main: ["quadriceps"], second: [] },
    rest: LEG_SEAT, pin: { p: "pelvis", z: 0 }, props: { station: "legExt" },
    frames: [
      { d: 1.5, hold: 0.6, cue: "Assis, dos calé, genoux à 90°, rouleau sur le bas des tibias", pose: { ...LEG_EXT_BASE, ...LR("knee", 90) } },
      { d: 1.5, hold: 4, cue: "Monter jusqu'à 60° de flexion et tenir 45 secondes, effort à 70 %, sans douleur", pose: { ...LEG_EXT_BASE, ...LR("knee", 60) } },
    ],
    sentir: "Les quadriceps qui tiennent, une tension stable au-dessus du genou.",
    eviter: "Tendre la jambe ou forcer au-delà du seuil de douleur.",
  },

  // Amplitude de la rééducation de Yoann (HSR) : de 60° à 10° de flexion, tempo 3 s montée, 3 s
  // descente. La machine standard va de 90° à 0-10° ; la zone 0-30° charge le plus la rotule.
  "Leg extension unilatérale": {
    view: { az: 72, el: 12 }, muscles: { main: ["quadricepsL"], second: [] }, sides: true, side: "L",
    rest: LEG_SEAT, pin: { p: "pelvis", z: 0 }, props: { station: "legExt", side: "L" },
    frames: [
      { d: 1.5, hold: 0.4, cue: "Assis, dos calé, une jambe sous le rouleau, genou à 60° (amplitude de rééducation)", pose: { ...LEG_EXT_BASE, kneeL: 60, kneeR: 90 } },
      { d: 3, hold: 0.3, cue: "Tendre en 3 secondes jusqu'à 10° de flexion, sans verrouiller le genou", pose: { ...LEG_EXT_BASE, kneeL: 10, kneeR: 90 } },
      { d: 3, hold: 0.3, cue: "Redescendre en 3 secondes jusqu'à 60°", pose: { ...LEG_EXT_BASE, kneeL: 60, kneeR: 90 } },
    ],
    sentir: "Le quadriceps, avec une gêne au tendon de 3/10 au plus.",
    eviter: "Lancer la charge, ou sortir de l'amplitude 10-60°.",
  },

  // Assis (choix de Yoann) : hanche à ~90°, coussin sur les cuisses, genou de ~5-10° à ~90-110°
  // (Maeo 2021 : la position assise allonge davantage les ischio-jambiers).
  "Leg curl unilatéral": {
    view: { az: 72, el: 12 }, muscles: { main: ["ischiosL"], second: ["molletsL"] }, sides: true, side: "L",
    rest: LEG_SEAT, pin: { p: "pelvis", z: 0 }, props: { station: "legExt", side: "L", curl: true },
    frames: [
      { d: 1.5, hold: 0.4, cue: "Assis, dos calé, coussin sur le bas des cuisses, jambe tendue sur le rouleau", pose: { ...LEG_CURL_BASE, kneeL: 8, kneeR: 85 } },
      { d: 1.4, hold: 0.5, cue: "Plier le genou jusqu'à ~100°, le talon passe sous l'assise", pose: { ...LEG_CURL_BASE, kneeL: 100, kneeR: 85 } },
      { d: 2.2, hold: 0.2, cue: "Revenir en freinant jusqu'à la jambe presque tendue", pose: { ...LEG_CURL_BASE, kneeL: 8, kneeR: 85 } },
    ],
    sentir: "L'arrière de la cuisse.",
    eviter: "Décoller les fesses de l'assise ou laisser la charge retomber.",
  },

  // Machine à abducteurs (27/11/2026, demande de Yoann) : assis, dos calé, cuisses à l'horizontale,
  // genoux alignés sur l'axe de la machine, coussins contre l'extérieur des genoux, pieds sur les
  // repose-pieds. Écarter dans une amplitude contrôlée (~35° par jambe : estimation pour l'animation,
  // les sources disent « sans forcer l'écart »), marquer un temps, revenir sans lâcher la charge.
  // Sources : docs/demos-3d/technique-machines-poulies.md, section 14.
  "Machine à abducteurs (poulie)": (() => {
    const pose = (a) => ({ ...LEG_EXT_BASE, hipL: [80, a, 0], hipR: [80, a, 0], ...LR("knee", 90) });
    return {
      view: { az: 24, el: 26 }, muscles: { main: ["moyenFessier"], second: ["fessiers"] },
      rest: LEG_SEAT, pin: { p: "pelvis", z: 0 }, props: { station: "abducteurs" },
      frames: [
        { d: 1.5, hold: 0.4, cue: "Assis, dos calé, genoux serrés contre les coussins, pieds sur les repose-pieds, mains sur les poignées", pose: pose(2) },
        { d: 1.5, hold: 0.8, cue: "Écarter les genoux en poussant avec l'extérieur des cuisses, sans forcer l'écart, et marquer un temps", pose: pose(35) },
        { d: 2.2, hold: 0.2, cue: "Revenir en freinant, sans laisser la charge retomber", pose: pose(2) },
      ],
      sentir: "Le côté des fessiers, sur le haut de la hanche.",
      eviter: "Se pencher ou décoller le dos pour gagner de l'écart, ou lâcher la charge au retour.",
    };
  })(),

  // Machine de hip thrust (choix de Yoann) : haut du dos sur le coussin (pointe des omoplates), pieds
  // à plat, mains sur les poignées du rouleau de hanches ; en haut, genou à ~90°, tibia vertical, buste
  // parallèle au sol, hanche neutre (NSCA).
  "Hip thrust": (() => {
    const base = { ...both("foot", [0.17, 0.085, 0.88]), ...LR("yaw", 8), ...both("kneePole", [0.15, 1, 0.4]),
      ...LR("frame", "pelvis"), ...both("hand", [0.27, 0.0, 0.165]), ...both("grip", [-1, 0, 0]), ...both("elbow", [1, -0.4, -0.2]) };
    return {
      view: { az: 72, el: 14 }, muscles: { main: ["fessiers"], second: ["ischios", "adducteurs", "quadriceps"] },
      rest: { points: ["ribs"], y: 0.42 }, pin: { p: "ribs", z: 0 }, touch: FEET4, props: { station: "hipThrust" },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Haut du dos sur le coussin, ceinture sur les hanches, pieds à plat, hanches basses", pose: { ...base, root: [-55, 0, 0], neck: [30, 0, 0] } },
        { d: 1.2, hold: 1, cue: "Pousser dans les talons jusqu'au buste parallèle au sol, tibias verticaux, fessiers serrés", pose: { ...base, root: [-90, 0, 0], neck: [24, 0, 0] } },
        { d: 2, hold: 0.2, cue: "Redescendre en contrôlant", pose: { ...base, root: [-55, 0, 0], neck: [30, 0, 0] } },
      ],
      sentir: "Les fessiers, surtout en haut.",
      eviter: "Cambrer pour monter plus haut : en haut, côtes basses et menton rentré.",
    };
  })(),

  // Presse à 45° : dossier incliné, pieds à largeur de hanches sur le plateau ; en bas, genou à ~90°
  // (ACE), en haut ~5-10° sans verrouiller. Glissière calculée pour une cheville naturelle.
  "Presse à cuisses": {
    view: { az: 74, el: 12 }, muscles: { main: ["quadriceps", "fessiers"], second: ["adducteurs", "ischios"] },
    rest: PRESS_SEAT, pin: { p: "pelvis", z: 0 }, props: { station: "presse" },
    frames: [
      { d: 1.2, hold: 0.4, cue: "Dos et bassin calés, pieds à largeur de hanches au milieu du plateau, jambes presque tendues", pose: pressPose(PRESS_FEET[10]) },
      { d: 2.2, hold: 0.3, cue: "Descendre jusqu'à environ 90° de genou, le bassin reste collé au siège", pose: pressPose(PRESS_FEET[90]) },
      { d: 1.4, hold: 0.4, cue: "Pousser sans verrouiller les genoux, genoux dans l'axe des pieds", pose: pressPose(PRESS_FEET[10]) },
    ],
    sentir: "Les quadriceps et les fessiers ; au genou, une gêne de 3/10 au plus.",
    eviter: "Décoller le bassin du siège en bas, ou verrouiller les genoux en haut.",
  },

  // Protocole HSR de Yoann : amplitude 10-60° de flexion, tempo 3 s / 3 s.
  "Presse à cuisses (HSR)": {
    view: { az: 74, el: 12 }, muscles: { main: ["quadriceps"], second: ["fessiers", "adducteurs"] },
    rest: PRESS_SEAT, pin: { p: "pelvis", z: 0 }, props: { station: "presse" },
    frames: [
      { d: 1.2, hold: 0.4, cue: "Dos calé, pieds au milieu du plateau, genoux à 10° de flexion", pose: pressPose(PRESS_FEET[10]) },
      { d: 3, hold: 0.3, cue: "Descendre en 3 secondes jusqu'à 60° de genou (amplitude de rééducation)", pose: pressPose(PRESS_FEET[60]) },
      { d: 3, hold: 0.3, cue: "Remonter en 3 secondes jusqu'à 10°, sans verrouiller", pose: pressPose(PRESS_FEET[10]) },
    ],
    sentir: "Les quadriceps, avec une gêne au tendon de 3/10 au plus.",
    eviter: "Accélérer ou sortir de l'amplitude 10-60°.",
  },

  // Jambes presque tendues ; cheville de ~15-20° de flexion dorsale à ~30-45° de flexion plantaire.
  "Mollets à la presse": {
    view: { az: 82, el: 10 }, muscles: { main: ["mollets"], second: [] },
    rest: PRESS_SEAT, pin: { p: "pelvis", z: 0 }, props: { station: "presse", calf: true },
    frames: [
      { d: 1.2, hold: 0.5, cue: "Jambes presque tendues, l'avant des pieds au bas du plateau, talons dans le vide", pose: { ...CALF_PRESS, ...LR("ankle", 15) } },
      { d: 0.8, hold: 0.6, cue: "Pousser sur la pointe des pieds le plus loin possible", pose: { ...CALF_PRESS, ...LR("ankle", -35), ...LR("toe", 38) } },
      { d: 2, hold: 0.4, cue: "Revenir en 2 secondes jusqu'à l'étirement, sans rebond", pose: { ...CALF_PRESS, ...LR("ankle", 15) } },
    ],
    sentir: "Les mollets, étirés puis contractés.",
    eviter: "Plier les genoux ou rebondir en bas.",
  },

  // Développés sur machine (poulie ou disque) : toujours assis, dos au dossier (Yoann, 23/12/2026).
  // Repères : fiche § 12. Poignées à mi-poitrine, coudes à ~100° et ~50° du buste en arrière, bras
  // presque tendus devant.
  "Développé couché (poulie)": (() => {
    const base = { root: [-8, 0, 0], neck: [4, 0, 0], ...ON_SEAT, ...PRONE, ...both("elbow", [0.8, -0.7, -0.35]), ...LR("scap", [-0.005, -0.015]) };
    const low = { ...base, ...both("hand", [0.4, 0.92, 0.2]) }, end = { ...base, ...both("hand", [0.25, 0.96, 0.493]) };
    return {
      view: { az: 48, el: 12 }, muscles: { main: ["pecs"], second: ["deltAnt", "triceps"] },
      rest: SEATED, pin: { p: "pelvis", z: 0 }, touch: FEET4, props: { station: "developpe", pivot: [0.48, 0.2, 0.34] },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Assis, dos et tête contre le dossier, poignées à mi-poitrine, coudes à 45-60° du buste", pose: low },
        { d: 1.2, hold: 0.5, cue: "Pousser devant soi jusqu'aux bras presque tendus, omoplates serrées", pose: end },
        { d: 2.2, hold: 0.2, cue: "Revenir en freinant jusqu'à l'étirement des pectoraux", pose: low },
      ],
      sentir: "Les pectoraux qui s'étirent en arrière et poussent vers l'avant.",
      eviter: "Hausser les épaules, décoller le dos ou verrouiller les coudes.",
    };
  })(),

  // Poignées au haut de la poitrine, poussée vers le haut et l'avant (angle entre le bras et le buste
  // proche de celui d'un banc à 30°).
  "Développé incliné (poulie)": (() => {
    const base = { root: [-25, 0, 0], neck: [12, 0, 0], ...ON_SEAT, ...PRONE, ...both("elbow", [0.8, -0.65, 0.1]), ...LR("scap", [-0.005, -0.015]) };
    const low = { ...base, ...both("hand", [0.4, 1.06, 0.0]) }, end = { ...base, ...both("hand", [0.24, 1.457, 0.132]) };
    return {
      view: { az: 50, el: 12 }, muscles: { main: ["pecsHaut", "pecs"], second: ["deltAnt", "triceps"] },
      rest: SEATED, pin: { p: "pelvis", z: 0 }, touch: FEET4, props: { station: "developpe", pivot: [0.48, 1.5, -0.62] },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Assis, dos calé sur le dossier incliné, poignées au haut de la poitrine", pose: low },
        { d: 1.2, hold: 0.5, cue: "Pousser vers le haut et l'avant jusqu'aux bras presque tendus", pose: end },
        { d: 2.2, hold: 0.2, cue: "Revenir en freinant jusqu'au haut de la poitrine", pose: low },
      ],
      sentir: "Le haut des pectoraux et l'avant des épaules.",
      eviter: "Hausser les épaules, cambrer ou verrouiller les coudes.",
    };
  })(),

  // Poignées à hauteur d'épaules, coudes ~25° en avant du plan du corps (consigne ACE « 4 h - 8 h »).
  "Développé militaire (poulie)": (() => {
    const base = { root: [-10, 0, 0], neck: [5, 0, 0], ...ON_SEAT, ...PRONE, ...both("elbow", [0.24, -0.06, 0.12]) };
    const low = { ...base, ...both("hand", [0.43, 1.28, 0.04]) }, end = { ...base, ...both("hand", [0.23, 1.645, -0.03]) };
    return {
      view: { az: 34, el: 10 }, muscles: { main: ["deltAnt", "deltLat"], second: ["triceps", "trapezes"] },
      rest: SEATED, pin: { p: "pelvis", z: 0 }, touch: FEET4, props: { station: "developpe", pivot: [0.5, 1.42, -0.72] },
      frames: [
        { d: 1.2, hold: 0.4, cue: "Assis, dos calé, poignées à hauteur d'épaules, coudes un peu en avant", pose: low },
        { d: 1.3, hold: 0.4, cue: "Pousser au-dessus de la tête jusqu'aux bras presque tendus, sans cambrer", pose: end },
        { d: 2, hold: 0.2, cue: "Redescendre en freinant jusqu'aux épaules", pose: low },
      ],
      sentir: "Le devant et le côté des épaules.",
      eviter: "Cambrer, décoller les fesses du siège ou hausser les épaules en haut.",
    };
  })(),

  // ---------------------------------------------------------------- Échauffement basket
  // Repères : docs/demos-3d/technique-mobilite-gainage.md, § 17. Positions du bassin calculées pour
  // l'angle de genou visé, le centre du corps au-dessus des pieds.

  // Une foulée en quatre temps : appui, poussée, puis la même chose de l'autre côté.
  "Cardio léger (vélo ou trot)": (() => {
    const A = { ...LR("el", 88), toes: 1 };
    const stance1 = { ...A, root: [6, 0, 0], chest: [0, 0, 0], hipL: [24, 0, 0], kneeL: 30, ankleL: 12, hipR: [2, 0, 0], kneeR: 95, ankleR: -20, shL: [0, 8, 0], shR: [5, 8, 0] };
    const push1 = { ...A, root: [8, 0, 0], chest: [0, 8, 0], hipL: [-14, 0, 0], kneeL: 18, ankleL: -16, hipR: [48, 0, 0], kneeR: 78, ankleR: 2, shL: [30, 8, 0], shR: [-34, 8, 0] };
    const cue = ["Trotter tranquillement (ou pédaler) pendant 3 minutes, pour se réchauffer", "Allure facile : on peut parler en trottant"];
    return {
      view: { az: 68, el: 8 }, muscles: { main: ["quadriceps", "mollets", "fessiers"], second: ["ischios", "flechisseurs"] }, jump: true,
      frames: [
        { d: 0.2, hold: 0, cue: cue[0], pose: stance1 }, { d: 0.18, hold: 0, cue: cue[0], pose: push1 },
        { d: 0.2, hold: 0, cue: cue[1], pose: mirrorPose(stance1) }, { d: 0.18, hold: 0, cue: cue[1], pose: mirrorPose(push1) },
      ],
      sentir: "Le souffle qui s'accélère un peu, les jambes qui se réchauffent.",
      eviter: "Partir trop vite : c'est une mise en route, pas un sprint.",
    };
  })(),

  // Fente : tibia avant vertical, genou arrière vers le sol, talon arrière levé.
  "Mobilité dynamique": (() => {
    const base = { footL: [0.11, 0.085, 0.42], footR: [-0.11, 0.092, -0.42], kneePoleL: [0.05, 0, 1], kneePoleR: [-0.05, -0.3, 1], root: [2, 0, 0], ...LR("sh", [0, 8, 0]), ...LR("el", 20) };
    const up = { ...base, pos: [0, 0.86, 0.03], tipR: 38 };
    return {
      view: "profilG", muscles: { main: ["fessiersL", "quadricepsL"], second: ["flechisseursR", "adducteurs"] }, touch: ["toeL", "heelL"], sides: true, side: "L",
      frames: [
        { d: 1, hold: 0.3, cue: "Un grand pas en avant, buste droit", pose: up },
        { d: 1.6, hold: 0.4, cue: "Descendre en fente, genou avant au-dessus de la cheville, genou arrière vers le sol", pose: { ...base, pos: [0, 0.6, 0.0], tipR: 58 } },
        { d: 1.2, hold: 0.2, cue: "Remonter et changer de jambe en avançant ; finir par des balancements de jambe", pose: up },
      ],
      sentir: "L'avant de la hanche arrière qui s'étire, les fessiers qui travaillent.",
      eviter: "Laisser le genou avant rentrer vers l'intérieur ou se pencher en avant.",
    };
  })(),

  // Dos au mur, genoux à 60° au-dessus des chevilles, pieds à ~40-50 cm du mur (Rio 2015 pour
  // l'isométrie à 60°).
  "Primer iso genou (wall-sit @60°)": (() => {
    const A = { ...both("foot", [0.11, 0.085, 0.372]), ...LR("sh", [6, 8, 0]), ...LR("el", 12), root: [0, 0, 0] };
    return {
      view: { az: 74, el: 8 }, muscles: { main: ["quadriceps"], second: ["fessiers"] }, touch: FEET4, props: { wall: { z: -0.125, side: "back" } },
      frames: [
        { d: 1.5, hold: 0.4, cue: "Dos contre le mur, pieds à 40-50 cm du mur, largeur des hanches", pose: { ...A, pos: [0, 0.87, 0.0] } },
        { d: 2, hold: 4, cue: "Glisser jusqu'à 60° de genou et tenir 40 secondes, sous le seuil de douleur", pose: { ...A, pos: [0, 0.76, 0.0] } },
      ],
      sentir: "Les quadriceps qui chauffent, une tension stable au genou.",
      eviter: "Descendre plus bas que 60°, décoller le dos du mur ou laisser les genoux dépasser les orteils.",
    };
  })(),

  // Amplitude progressive : un premier squat à ~55°, puis vers 85° si c'est indolore (au-delà de
  // 60°, on sort de la plage de rééducation : profondeur selon la douleur).
  "Montée en charge : squats": (() => {
    const base = { ...SQUAT_FEET, neck: [-12, 0, 0], ...LR("sh", [104, 10, 0]), ...LR("el", 10) };
    const up = { ...base, pos: [0, 0.97, 0.03], root: [5, 0, 0], neck: [-3, 0, 0], ...LR("sh", [10, 10, 0]) };
    return {
      view: { az: 60, el: 8 }, muscles: { main: ["quadriceps", "fessiers"], second: ["adducteurs", "lombaires"] }, touch: FEET4,
      frames: [
        { d: 1, hold: 0.3, cue: "Pieds largeur d'épaules, pointes un peu ouvertes", pose: up },
        { d: 2, hold: 0.2, cue: "Premier squat à mi-hauteur, bras devant pour l'équilibre", pose: { ...base, pos: [0, 0.865, -0.07], root: [27, 0, 0] } },
        { d: 1, hold: 0.3, cue: "Remonter en poussant dans les talons", pose: up },
        { d: 2, hold: 0.2, cue: "Puis plus bas si c'est indolore, talons au sol, genoux dans l'axe", pose: { ...base, pos: [0, 0.735, -0.12], root: [34, 0, 0] } },
        { d: 1, hold: 0.3, cue: "Remonter en 1 seconde", pose: up },
      ],
      cut: true,
      sentir: "Les cuisses et les fessiers ; au genou, une gêne de 3/10 au plus.",
      eviter: "Décoller les talons, arrondir le dos ou descendre plus bas que la douleur ne le permet.",
    };
  })(),

  // Impulsion bras et jambes, réception souple : genou fléchi à plus de 30° au contact, dans l'axe
  // des pieds.
  "Montée en charge : sauts": (() => {
    const F = (y, tip = 0) => ({ ...both("foot", [0.15, y, 0]), ...LR("tip", tip), ...both("kneePole", [0.2, 0, 1]) });
    const up = { ...F(0.085), pos: [0, 0.97, 0.0], root: [3, 0, 0], ...LR("sh", [0, 8, 0]), ...LR("el", 15) };
    return {
      view: { az: 60, el: 8 }, muscles: { main: ["quadriceps", "fessiers", "mollets"], second: ["ischios", "adducteurs"] }, jump: true,
      frames: [
        { d: 1, hold: 0.3, cue: "Debout, pieds largeur de hanches", pose: up },
        { d: 0.6, hold: 0.1, cue: "Fléchir et lancer les bras en arrière", pose: { ...F(0.085), pos: [0, 0.823, -0.09], root: [35, 0, 0], neck: [-16, 0, 0], ...LR("sh", [-40, 10, 0]), ...LR("el", 15) } },
        { d: 0.3, hold: 0.1, cue: "Sauter en poussant fort, bras vers le haut", pose: { ...F(0.25, 48), pos: [0, 1.175, 0.0], root: [3, 0, 0], ...LR("sh", [165, 10, 0]), ...LR("el", 10) } },
        { d: 0.3, hold: 0.5, cue: "Se réceptionner en souplesse, genoux fléchis et dans l'axe des pieds", pose: { ...F(0.085), pos: [0, 0.88, -0.06], root: [24, 0, 0], neck: [-10, 0, 0], ...LR("sh", [40, 10, 0]), ...LR("el", 30) } },
        { d: 0.8, hold: 0.3, cue: "Se redresser ; hauteur augmentée seulement si c'est indolore", pose: up },
      ],
      cut: true,
      sentir: "Une impulsion franche et une réception silencieuse.",
      eviter: "Atterrir jambes tendues ou genoux qui rentrent vers l'intérieur.",
    };
  })(),

  // Accélération : buste penché, poussée vers l'arrière, talon levé. Freinage : centre de gravité
  // abaissé, pied posé devant le bassin, genou dans l'axe, buste droit.
  "Spécifique basket : accél/décél": (() => {
    const arms = (a, b) => ({ shL: [a, 15, 0], shR: [b, 15, 0], ...LR("el", 75) });
    const athletic = { pos: [0, 0.9, -0.06], root: [28, 0, 0], neck: [-14, 0, 0], ...both("foot", [0.2, 0.085, 0]), ...LR("yaw", 10), ...both("kneePole", [0.25, 0, 1]), ...LR("sh", [28, 20, 0]), ...LR("el", 70) };
    const accel = { pos: [0, 0.78, 0.05], root: [36, 0, 0], neck: [-16, 0, 0], footL: [0.12, 0.085, 0.3], footR: [-0.12, 0.09, -0.62], tipR: 52, yawL: 0, yawR: 0, kneePoleL: [0.05, 0, 1], kneePoleR: [-0.05, 0, 1], ...arms(-30, 60) };
    const brake = { pos: [0, 0.74, 0.0], root: [6, 0, 0], footL: [0.17, 0.085, 0.38], footR: [-0.2, 0.085, -0.25], tipR: 34, yawL: 0, yawR: 20, kneePoleL: [0.1, 0, 1], kneePoleR: [-0.3, 0, 1], ...arms(30, 30) };
    return {
      view: { az: 68, el: 8 }, muscles: { main: ["quadriceps", "fessiers"], second: ["ischios", "mollets", "adducteurs"] }, touch: ["toeL", "heelL", "toeR"],
      frames: [
        { d: 1, hold: 0.4, cue: "Position athlétique : genoux fléchis, poids sur l'avant des pieds", pose: athletic },
        { d: 0.5, hold: 0.3, cue: "Accélérer : buste penché en avant, pousser fort vers l'arrière", pose: accel },
        { d: 0.6, hold: 0.5, cue: "Freiner : pied planté devant le bassin, hanches basses, buste droit, genou dans l'axe", pose: brake },
        { d: 0.8, hold: 0.3, cue: "Revenir en position athlétique, intensité qui monte à chaque passage", pose: athletic },
      ],
      cut: true,
      sentir: "Les cuisses et les fessiers qui encaissent le freinage.",
      eviter: "Freiner jambe tendue, genou qui rentre vers l'intérieur au changement de direction.",
    };
  })(),

  // Tir de la main droite : main sous et derrière la balle, l'autre sur le côté ; la balle part en haut
  // du saut, le bras reste tendu, poignet cassé.
  "Spécifique basket : tirs en mouvement": (() => {
    const F = (y, tip = 0) => ({ ...both("foot", [0.15, y, 0]), ...LR("tip", tip), ...both("kneePole", [0.2, 0, 1]), cup: 1 });
    // Mains sur la balle (rayon 12 cm) : `b` = son centre.
    const hold = (b) => ({ ball: b, handL: [b[0] + 0.125, b[1] - 0.045, b[2] - 0.075], palmL: [0.1, 0.55, 0.8], palmNL: [-1, 0, 0.1],
      handR: [b[0] - 0.125, b[1] - 0.045, b[2] - 0.075], palmR: [-0.1, 0.55, 0.8], palmNR: [1, 0, 0.1] });
    const elbows = { elbowL: [0.7, -1, -0.2], elbowR: [-0.5, -1, -0.2] };
    const ready = { ...F(0.085), pos: [0, 0.908, -0.01], root: [15, 0, 0], neck: [-8, 0, 0], ...elbows };
    const shotL = { elbowL: [0.8, -1, 0.3], palmL: [0.05, 1, 0.15], palmNL: [-1, 0, 0] };
    return {
      view: { az: -48, el: 8 }, muscles: { main: ["tricepsR", "deltAntR", "quadriceps"], second: ["avantBrasR", "mollets", "fessiers"] }, jump: true, props: { ball: true },
      frames: [
        { d: 0.8, hold: 0.3, cue: "Recevoir la balle à hauteur de poitrine, genoux fléchis", pose: { ...ready, ...hold([0, 1.2, 0.36]) } },
        { d: 0.4, hold: 0, cue: "Fléchir les jambes pour prendre l'impulsion", pose: { ...ready, pos: [0, 0.855, -0.04], root: [22, 0, 0], ...hold([-0.02, 1.12, 0.34]) } },
        { d: 0.35, hold: 0, cue: "Monter la balle au-dessus du front en sautant, coude du bras de tir sous la balle",
          pose: { ...F(0.195, 40), pos: [0, 1.12, 0.0], root: [2, 0, 0], neck: [-8, 0, 0], ball: [-0.1, 1.98, 0.2], ...shotL, handL: [0.03, 1.93, 0.17],
            elbowR: [-0.15, -1, 0.5], handR: [-0.12, 1.86, 0.1], palmR: [0, 0.75, -0.4], palmNR: [0, 0.6, 0.8] } },
        { d: 0.22, hold: 0.45, cue: "Tendre le bras de tir vers le panier au sommet du saut, poignet cassé",
          pose: { ...F(0.195, 40), pos: [0, 1.12, 0.0], root: [2, 0, 0], neck: [-10, 0, 0], ball: [-0.12, 2.75, 1.0], ...shotL, handL: [0.05, 1.98, 0.2],
            elbowR: [-0.15, -1, 0.5], handR: [-0.13, 2.06, 0.2], palmR: [0, 0.1, 1], palmNR: [0, -1, 0.1] } },
        { d: 0.35, hold: 0.2, cue: "Se réceptionner en souplesse au même endroit, genoux fléchis", pose: { ...ready, ...hold([0, 1.2, 0.36]), ball: [-0.1, 2.6, 3.4] } },
        { d: 0.5, hold: 0, cue: "Reprendre une passe et recommencer", pose: { ...ready, ...hold([0, 1.2, 0.36]) } },
      ],
      cut: true,
      sentir: "Une seule poussée continue des jambes jusqu'au bout des doigts.",
      eviter: "Tirer avec les bras seuls ou se réceptionner jambes tendues.",
    };
  })(),
};

// Une position de retour écrite `pose: null` reprend la première position.
for (const d of Object.values(DEMOS)) for (const fr of d.frames) if (!fr.pose) fr.pose = d.frames[0].pose;

// Variantes du même geste sur un autre équipement : même démonstration ; la machine montre des disques
// au lieu d'une pile de poids.
const pile = (nom) => ({ ...DEMOS[nom], props: { ...DEMOS[nom].props, load: "poulie" } });
const disque = (nom) => ({ ...DEMOS[nom], props: { ...DEMOS[nom].props, load: "disque" } });
const SAME = {
  "Tirage vertical prise neutre (poulie)": DEMOS["Tirage vertical prise neutre"],
  "Rowing barre ou machine": DEMOS["Rowing poulie basse"],
  "Iso leg extension @60° (poulie)": DEMOS["Iso leg extension @60° (si genou raide)"],
  "Iso leg extension @60° (disque)": disque("Iso leg extension @60° (si genou raide)"),
  "Leg extension unilatérale (poulie)": DEMOS["Leg extension unilatérale"],
  "Leg extension unilatérale (disque)": disque("Leg extension unilatérale"),
  "Leg curl unilatéral (poulie)": DEMOS["Leg curl unilatéral"],
  "Leg curl unilatéral (disque)": disque("Leg curl unilatéral"),
  "Machine à abducteurs (disque)": disque("Machine à abducteurs (poulie)"),
  "Dips assis machine (disque)": disque("Dips assis machine (poulie)"),
  "Hip thrust (poulie)": DEMOS["Hip thrust"],
  "Hip thrust (disque)": disque("Hip thrust"),
  "Presse à cuisses (poulie)": pile("Presse à cuisses"),
  "Presse à cuisses (disque)": disque("Presse à cuisses"),
  "Mollets à la presse (poulie)": pile("Mollets à la presse"),
  "Mollets à la presse (disque)": disque("Mollets à la presse"),
  "Développé couché (disque)": disque("Développé couché (poulie)"),
  "Développé incliné (disque)": disque("Développé incliné (poulie)"),
  "Développé militaire (disque)": disque("Développé militaire (poulie)"),
};
Object.assign(DEMOS, SAME);

export const hasDemo = (nom) => !!DEMOS[nom];
