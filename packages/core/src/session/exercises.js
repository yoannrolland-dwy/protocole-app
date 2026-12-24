// Bibliothèque d'exercices — chantier "bibliothèque" du 01/09/2026, premier lot.
//
// SÉPARÉE de `TEMPLATES` (Upper A/B, Lower A/B/C, gabarits prescrits inchangés) et de
// `catalog.js` (types de séance étendus pour apps/public) : celle-ci est une liste PLATE
// d'exercices individuels, pensée pour la substitution ("cette machine est prise, ou j'ai
// envie de varier") — branchée à `apps/perso` (bouton "Remplacer cet exercice" dans le
// carnet). Décision actée avec Yoann : ne jamais renommer un exercice déjà dans un gabarit
// actif (le nom est sa clé d'historique dans trainingLog — renommer casserait
// lastPerf/records sans migration), donc chaque entrée ici a son propre nom et sa propre
// histoire, jamais un alias d'un exercice existant.
//
// `famille` : clé de correspondance pour la substitution, PLUS PRÉCISE que `groupe`/
// `mouvement` seuls — bug trouvé au test le 01/09/2026 : "Presse à cuisses" et "Iso leg
// extension" partagent le même groupe ("quadriceps") ET le même mouvement ("genou"), donc un
// filtre par ces deux seuls tags proposait l'un comme "alternative" de l'autre alors que ce
// sont des exercices mécaniquement différents (poussée composée vs isolation en extension).
// `famille` identifie le MOUVEMENT PRÉCIS (même exercice, équipement différent) — c'est elle
// que `apps/perso` utilise pour lister les candidats, `groupe`/`mouvement`/`tendon` restent
// utiles pour d'autres usages (cohérence de tags avec TEMPLATES). Les mêmes valeurs de
// `famille` sont posées sur l'exercice équivalent de TEMPLATES quand il existe.
//
// Premier lot : les mouvements où la salle de Yoann a réellement les deux types
// d'équipement (confirmé par lui, pas supposé) — poulie (câble, pile de poids intégrée) et
// disque (bras de levier chargé à la main avec des disques de fonte).
//
// Volontairement PAS de version haltères pour les développés (couché/incliné/militaire) :
// ces trois existent déjà comme exercices prescrits d'Upper A/B — un doublon ici fragmenterait
// l'historique pour rien, la version haltères déjà loguée sert déjà d'alternative.
//
// Volontairement PAS de version disque pour "Tirage vertical" : un tirage vertical est
// mécaniquement toujours un câble (on tire vers le bas), il n'existe pas de version à disques
// dans une salle de sport standard — pas de faux doublon inventé.

import { KNEE_DEEP_WARNING } from "./templates.js";

export const EXERCISE_LIBRARY = [
  // ---- Presse à cuisses ----
  { n: "Presse à cuisses (poulie)", s: 4, r: "8-10", rest: 180, mode: "reps", c: "contrôlé, reps + hautes",
    groupe: "quadriceps", mouvement: "genou", materiel: "poulie", tendon: "genou", famille: "presse-cuisses" },
  { n: "Presse à cuisses (disque)", s: 4, r: "8-10", rest: 180, mode: "reps", c: "contrôlé, reps + hautes",
    groupe: "quadriceps", mouvement: "genou", materiel: "disque", tendon: "genou", famille: "presse-cuisses" },
  // Sorties des gabarits le 09/11/2026 (squat sur sécurités à leur place) : gardées ici sous
  // leur nom d'origine, pour leur historique, « Ajouter un exercice » et « Remplacer » sur le squat.
  { n: "Presse à cuisses", s: 4, r: "8-10", rest: 180, mode: "reps", c: "contrôlé, reps + hautes",
    groupe: "quadriceps", mouvement: "genou", materiel: "machine", tendon: "genou", famille: "presse-cuisses" },
  // Sans `famille` : un remplacement garde le protocole du squat (4 × 4-6), ce qui fausserait
  // l'historique HSR. Seulement par « Ajouter un exercice » (table HSR).
  { n: "Presse à cuisses (HSR)", s: 3, r: "table HSR", rest: 180, mode: "reps", hsr: true, c: "tempo 6 s · amplitude 10-60°",
    groupe: "quadriceps", mouvement: "genou", materiel: "machine", tendon: "genou" },

  // ---- Iso leg extension @60° (primer antalgique, genou raide) ----
  { n: "Iso leg extension @60° (poulie)", s: 5, r: "45 s", rest: 120, mode: "temps", opt: true, c: "primer antalgique · effort ~70 %",
    groupe: "quadriceps", mouvement: "genou", materiel: "poulie", tendon: "genou", famille: "iso-leg-extension" },
  { n: "Iso leg extension @60° (disque)", s: 5, r: "45 s", rest: 120, mode: "temps", opt: true, c: "primer antalgique · effort ~70 %",
    groupe: "quadriceps", mouvement: "genou", materiel: "disque", tendon: "genou", famille: "iso-leg-extension" },

  // ---- Leg extension unilatérale ----
  { n: "Leg extension unilatérale (poulie)", s: 3, r: "8-10", rest: 120, mode: "reps", c: "tempo 6 s",
    groupe: "quadriceps", mouvement: "genou", materiel: "poulie", tendon: "genou", famille: "leg-extension-unilaterale" },
  { n: "Leg extension unilatérale (disque)", s: 3, r: "8-10", rest: 120, mode: "reps", c: "tempo 6 s",
    groupe: "quadriceps", mouvement: "genou", materiel: "disque", tendon: "genou", famille: "leg-extension-unilaterale" },

  // ---- Leg curl unilatéral ----
  { n: "Leg curl unilatéral (poulie)", s: 3, r: "10-12", rest: 90, mode: "reps", c: "",
    groupe: "ischios", mouvement: "isolation", materiel: "poulie", tendon: null, famille: "leg-curl-unilateral" },
  { n: "Leg curl unilatéral (disque)", s: 3, r: "10-12", rest: 90, mode: "reps", c: "",
    groupe: "ischios", mouvement: "isolation", materiel: "disque", tendon: null, famille: "leg-curl-unilateral" },

  // ---- Hip thrust (12/12/2026, demande de Yoann : « comme le leg curl ») ----
  // Remplaçants du « Hip thrust » de Lower B et C (même famille), chacun avec son historique.
  // Même consigne que le gabarit ; 80 kg proposés la première fois (DEFAULT_WEIGHTS).
  { n: "Hip thrust (poulie)", s: 3, r: "8-10", rest: 120, mode: "reps", c: "genou-safe",
    groupe: "fessiers", mouvement: "hanche", materiel: "poulie", tendon: null, famille: "hip-thrust" },
  { n: "Hip thrust (disque)", s: 3, r: "8-10", rest: 120, mode: "reps", c: "genou-safe",
    groupe: "fessiers", mouvement: "hanche", materiel: "disque", tendon: null, famille: "hip-thrust" },

  // ---- Abducteurs de hanche (27/11/2026, demande de Yoann ; noms et consigne choisis par lui) ----
  // Moyen fessier : rangés dans Fessiers. Hanche seule, genou immobile : rien pour le tendon
  // quadricipital. Même `famille` : l'une remplace l'autre si la machine est prise.
  { n: "Machine à abducteurs (poulie)", s: 3, r: "10-12", rest: 90, mode: "reps", c: "",
    groupe: "fessiers", mouvement: "isolation", materiel: "poulie", tendon: null, famille: "abduction-hanche" },
  { n: "Machine à abducteurs (disque)", s: 3, r: "10-12", rest: 90, mode: "reps", c: "",
    groupe: "fessiers", mouvement: "isolation", materiel: "disque", tendon: null, famille: "abduction-hanche" },

  // ---- Mollets à la presse (dépend de la presse à cuisses utilisée ce jour-là) ----
  { n: "Mollets à la presse", s: 4, r: "10-12", rest: 90, mode: "reps", c: "enchaîné avec la presse",
    groupe: "mollets", mouvement: "isolation", materiel: "machine", tendon: null, famille: "mollets-presse" },
  { n: "Mollets à la presse (poulie)", s: 4, r: "10-12", rest: 90, mode: "reps", c: "enchaîné",
    groupe: "mollets", mouvement: "isolation", materiel: "poulie", tendon: null, famille: "mollets-presse" },
  { n: "Mollets à la presse (disque)", s: 4, r: "10-12", rest: 90, mode: "reps", c: "enchaîné",
    groupe: "mollets", mouvement: "isolation", materiel: "disque", tendon: null, famille: "mollets-presse" },

  // ---- Rowing (dos, tirage horizontal) ----
  { n: "Rowing poulie basse", s: 4, r: "8-10", rest: 120, mode: "reps", c: "prise pronation/neutre (coude)",
    groupe: "dos", mouvement: "tirage", materiel: "poulie", tendon: "coude", famille: "rowing" },
  { n: "Rowing machine à disques", s: 4, r: "8-10", rest: 120, mode: "reps", c: "prise pronation/neutre (coude)",
    groupe: "dos", mouvement: "tirage", materiel: "disque", tendon: "coude", famille: "rowing" },

  // ---- Tirage vertical (dos, tirage — mécaniquement toujours à la poulie) ----
  { n: "Tirage vertical prise neutre (poulie)", s: 4, r: "8-10", rest: 120, mode: "reps", c: "prise neutre (coude)",
    groupe: "dos", mouvement: "tirage", materiel: "poulie", tendon: "coude", famille: "tirage-vertical" },

  // ---- Développé couché ----
  { n: "Développé couché (poulie)", s: 4, r: "8-10", rest: 150, mode: "reps", c: "",
    groupe: "pecs", mouvement: "poussee", materiel: "poulie", tendon: null, famille: "developpe-couche" },
  { n: "Développé couché (disque)", s: 4, r: "8-10", rest: 150, mode: "reps", c: "",
    groupe: "pecs", mouvement: "poussee", materiel: "disque", tendon: null, famille: "developpe-couche" },

  // ---- Développé incliné ----
  { n: "Développé incliné (poulie)", s: 4, r: "8-10", rest: 150, mode: "reps", c: "ouverture pecs",
    groupe: "pecs", mouvement: "poussee", materiel: "poulie", tendon: null, famille: "developpe-incline" },
  { n: "Développé incliné (disque)", s: 4, r: "8-10", rest: 150, mode: "reps", c: "ouverture pecs",
    groupe: "pecs", mouvement: "poussee", materiel: "disque", tendon: null, famille: "developpe-incline" },

  // ---- Développé militaire (épaules) ----
  { n: "Développé militaire (poulie)", s: 3, r: "8-10", rest: 120, mode: "reps", c: "",
    groupe: "epaules", mouvement: "poussee", materiel: "poulie", tendon: null, famille: "developpe-militaire" },
  { n: "Développé militaire (disque)", s: 3, r: "8-10", rest: 120, mode: "reps", c: "",
    groupe: "epaules", mouvement: "poussee", materiel: "disque", tendon: null, famille: "developpe-militaire" },

  // ---- Arrière d'épaule (alternative au rear delt machine, 13/11/2026, demande de Yoann) ----
  // « Oiseau » = élévations buste penché (reverse fly). Prise neutre, haltères légers : rien ne
  // force le poignet. Même groupe que la machine, donc même décompte de volume épaules.
  { n: "Oiseau haltères", s: 2, r: "10-12", rest: 60, mode: "reps",
    c: "buste penché ou poitrine sur banc incliné · prise neutre, coudes à peine fléchis · sans élan",
    groupe: "epaules", mouvement: "isolation", materiel: "halteres", tendon: null, famille: "rear-delt" },

  // ---- Triceps (06/12/2026, demande de Yoann ; nom et charge choisis par lui) ----
  // « Dips assis machine (poulie) » remplace l'extension dans Upper A ; la version à disques la
  // remplace si la machine est prise (même `famille`). L'extension sort d'Upper A (palier, et plus
  // lourd elle fait mal au tendon du coude) : gardée ici sous son nom d'origine pour son historique
  // et « Ajouter un exercice », SANS `famille` pour que « Remplacer » ne la propose jamais.
  { n: "Dips assis machine (disque)", s: 3, r: "10-12", rest: 75, mode: "reps", c: "",
    groupe: "triceps", mouvement: "isolation", materiel: "disque", tendon: null, famille: "dips-assis" },
  { n: "Extension triceps poulie haute", s: 3, r: "10-12", rest: 75, mode: "reps", c: "",
    groupe: "triceps", mouvement: "isolation", materiel: "poulie", tendon: null },

  // ---- Curls poignets : sortis d'Upper A et B le 13/11/2026 (douleur aux poignets, choix de
  // Yoann). Gardés ici sous leur nom d'origine, pour leur historique et « Ajouter un exercice ».
  // Sans `famille` : ils ne remplacent rien et rien ne les remplace.
  { n: "Curl poignets pronation", s: 2, r: "10-12", rest: 60, mode: "reps", c: "léger, avant-bras · stop si douleur poignet",
    groupe: "avant-bras", mouvement: "isolation", materiel: "halteres", tendon: null },
  { n: "Curl poignets supination", s: 2, r: "10-12", rest: 60, mode: "reps", c: "léger, avant-bras · stop si douleur poignet",
    groupe: "avant-bras", mouvement: "isolation", materiel: "halteres", tendon: null },

  // ---- Tendon d'Achille (23/12/2026, docs/douleurs/) : à la place des mollets un matin « fort », ou
  // en soin. Sans `famille` : une tenue en secondes ne remplace pas des répétitions dans « Remplacer ».
  { n: "Iso mollets debout", s: 5, r: "30 s", rest: 60, mode: "temps", c: "talons à mi-hauteur, genoux tendus · une jambe si c'est indolore",
    groupe: "mollets", mouvement: "isolation", materiel: "aucun", tendon: null },

  // ---- Soins des douleurs (24/12/2026, docs/douleurs/2026-12-24-proposition-soins.md) ----
  // Doses et choix du jour dans soins.js. Le nom est la clé d'historique. Le curl lent charge la flexion
  // du coude : il écarte l'escalade du jour, comme un curl normal (`heavyPullDoneOn`).
  { n: "Mollets assis (machine)", s: 3, r: "12", rest: 60, mode: "reps", c: "monter 3 s, descendre 3 s, sans rebond",
    groupe: "mollets", mouvement: "isolation", materiel: "machine", tendon: null },
  { n: "Extension au banc à lombaires", s: 2, r: "12", rest: 60, mode: "reps", c: "bassin sur le coussin, dos droit · remonter jusqu'à l'alignement avec les jambes, sans cambrer",
    groupe: "core", mouvement: "isolation", materiel: "aucun", tendon: null },
  { n: "Repos jambes sur un banc", s: 1, r: "2 min", rest: 0, mode: "temps", c: "sur le dos, mollets posés sur un banc, hanches et genoux à 90° · sans bouger, respiration lente",
    groupe: "mobilite", mouvement: "mobilite", materiel: "aucun", tendon: null },
  { n: "Équilibre sur une jambe", s: 3, r: "30 s", rest: 15, mode: "temps", c: "par côté · l'autre genou un peu levé, bassin droit, un appui à portée de main",
    groupe: "mobilite", mouvement: "mobilite", materiel: "aucun", tendon: null },
  { n: "Curl marteau, descente lente", s: 3, r: "10", rest: 60, mode: "reps", c: "léger, prise neutre · monter normalement, descendre en 3 s, coudes contre le corps",
    groupe: "biceps", mouvement: "isolation", materiel: "halteres", tendon: "coude" },

  // ---- Sortis de la séance Mobilité le 24/12/2026, sous leur nom d'origine (historique) ----
  { n: "Bascule vers les talons", s: 1, r: "10", rest: 15, mode: "reps", alerte: KNEE_DEEP_WARNING,
    c: "à quatre pattes · reculer les fesses vers les talons, dos long, puis revenir · s'arrêter avant que le bas du dos s'arrondisse",
    groupe: "mobilite", mouvement: "mobilite", materiel: "aucun", tendon: "genou" },
  { n: "Essuie-glaces de hanches", s: 1, r: "10", rest: 15, mode: "reps",
    c: "sur le dos, genoux pliés, pieds écartés · laisser tomber les deux genoux d'un côté puis de l'autre, épaules au sol · 5 par côté",
    groupe: "mobilite", mouvement: "mobilite", materiel: "aucun", tendon: null },
  { n: "Pont fessier", s: 1, r: "12", rest: 20, mode: "reps",
    c: "sur le dos, pieds à plat · monter le bassin en serrant les fessiers, 2 s en haut, redescendre lentement · côtes basses, sans cambrer",
    groupe: "mobilite", mouvement: "mobilite", materiel: "aucun", tendon: null },
  { n: "Charnière de hanche", s: 1, r: "10", rest: 15, mode: "reps",
    c: "debout, genoux déverrouillés · reculer les fesses, dos plat, jusqu'à sentir l'arrière des cuisses, puis se redresser · le geste du soulevé de terre roumain, sans charge",
    groupe: "mobilite", mouvement: "mobilite", materiel: "aucun", tendon: null },
  { n: "Grands cercles de bras", s: 1, r: "10", rest: 15, mode: "reps",
    c: "debout · grands cercles lents, bras tendus, 5 vers l'avant puis 5 vers l'arrière · côtes basses, sans cambrer",
    groupe: "mobilite", mouvement: "mobilite", materiel: "aucun", tendon: null },
];
