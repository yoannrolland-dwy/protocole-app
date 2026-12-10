# Cadrage : repères de séries pour tous les muscles, et la semaine d'entraînement vue par JEFFREY (10/12/2026)

**État : validé par Yoann le 10/12/2026 (trois formulaires et la liste des scénarios). Partie
PROTOCOLE codée en v3.203.0 le 10/12/2026, pas encore installée ; partie JEFFREY (B4) à faire.**
À coder sur demande : la partie PROTOCOLE dans ce dépôt, puis la partie JEFFREY par la session
JEFFREY (dépôt `jeffrey-app`). Extension **additive** du pont : `pont` reste 1, aucun champ existant
ne disparaît, un PROTOCOLE plus ancien répond `inconnu` au nouveau sujet.

## Pourquoi

- Yoann veut voir, pour **chaque** muscle, s'il est « top » ou « pas assez » sur la semaine, pas
  seulement pour ses priorités : « ce n'est pas parce que je priorise les pecs et les épaules que je
  laisse à l'abandon les autres muscles. Je veux une musculature équilibrée. » Il trouve aussi la
  fourchette 10-20 « super large » et demande des zones appuyées sur la science.
- Jeffrey a dit à Yoann « je ne vois qu'aujourd'hui et demain ». La règle `SEANCES`
  (`packages/core/src/coach/bridge.js`) le limite à `seances_autorisees` d'aujourd'hui ou de demain,
  et il ne reçoit pas les séries par muscle face à un repère.
- Exemple réel du 10/12/2026 au matin : Yoann a fait un Upper B sans les exercices de tirage alors
  qu'il était en retard sur pecs et épaules. Jeffrey aurait dû voir ce retard et conseiller plutôt
  un haut du corps, quitte à retirer le tirage, puis voir le lendemain les exercices sautés.
- Ce que Yoann aime et qu'il faut garder : Jeffrey lui a proposé Lower B vu ce qu'il avait fait la
  veille (la raison du recommandeur).

## Décisions de Yoann (10/12/2026)

| Sujet | Décision |
|---|---|
| Période de calcul | **7 derniers jours glissants**, aujourd'hui compris (inchangé, comme la carte Volume) |
| Pecs, épaules (priorités) | zone **12-16** séries par semaine (remplace 10-20) |
| Dos, biceps, triceps, ischios / fessiers, mollets | zone **8-12** |
| Quadriceps | **plancher 8, sans plafond** (le volume vient du protocole HSR du tendon) |
| Coiffe des rotateurs, core (gainage), avant-bras | **compte seul, sans verdict** (prévention, ou surtout en secondes) |
| Ischios et fessiers | **une seule ligne** « Ischios / fessiers » (aujourd'hui trois lignes) |
| Escalade | **pas comptée en séries** (aucune série notée), citée à part |
| Ordre de décision de la séance du jour | **sécurité > ce que dit Yoann > priorité à travailler (pecs, épaules « pas assez ») > recommandeur > planning idéal** |
| Jours après demain | **agencement indicatif** quand Yoann le demande ; PROTOCOLE revérifie le jour même |
| Séances « à éviter » | restent écartées, sans exception |
| Jeffrey intégré à PROTOCOLE (conversation dans l'appli) | **hors périmètre** : Yoann ne s'en sert presque jamais ; il garde sa limite actuelle |
| Priorité déjà travaillée la veille | **pas deux jours de suite** : Jeffrey ne pousse pas pecs ou épaules travaillés la veille, même « pas assez » (plus prudent que le recommandeur) |
| « Pas assez » le matin d'une séance prévue | dit « à travailler aujourd'hui », **jamais « en retard »** |
| Brief du matin | **une phrase** si pecs ou épaules sont à travailler (`seance.a_travailler`) |
| Alerte « Volume sous la zone » du Bord et de la montre | **pecs et épaules seulement**, vendredi à dimanche, seuil 12 |
| Au-dessus de la zone | **« beaucoup »**, information sans alerte (trois états : pas assez, top, beaucoup) |

Ces décisions **reviennent sur deux choix du chantier T2 (04/10/2026)** : la zone 10-20 des groupes
prioritaires, et le « compte neutre, sans jugement » des autres groupes.

### D'où viennent les chiffres

- La croissance musculaire monte avec le nombre de séries par semaine, avec des rendements
  décroissants. Méta-régression Pelland et al., *Sports Medicine*, 2025
  ([DOI 10.1007/s40279-025-02344-w](https://doi.org/10.1007/s40279-025-02344-w)) : la tranche la
  plus rentable est 5-10 séries « fractionnées » par semaine, puis il faut environ 6 séries de plus
  pour chaque gain mesurable. Elle compte une série indirecte pour ½ : c'est déjà la règle de
  PROTOCOLE depuis le 30/10/2026 (développés → ½ triceps, tirages → ½ biceps). *Lu dans des extraits
  et des citations, texte complet non lu (accès refusé aux robots).*
- Schoenfeld, Ogborn et Krieger (méta-analyse, *J Sports Sci*, 2016-2017) : relation dose-réponse
  entre séries par semaine et prise de muscle ; elle est souvent résumée par « 10 séries ou plus par
  muscle font mieux que moins ». *Ce résumé vient de citations secondaires, texte complet non lu.*
- Baz-Valle et al. ([PMC8884877](https://pmc.ncbi.nlm.nih.gov/articles/PMC8884877)) : pas de
  différence mesurée entre 12-20 et plus de 20 séries pour les quadriceps et les biceps. *Résumé lu
  via une recherche, texte complet non lu.*
- Traduction pour Yoann (43 ans, deux tendinopathies, basket et escalade à côté, recomposition) :
  12-16 pour les priorités (au-dessus de 10, sans aller chercher les séries chères), 8-12 pour un
  équilibre réel sans voler la récupération des priorités. **Ce sont des choix de Yoann appuyés sur
  ces travaux, pas des chiffres donnés tels quels par une étude.**
- Pour la coiffe, le core et les avant-bras, ces études ne disent rien d'utile : pas de verdict.

### Ce que donne la semaine idéale avec ces zones

Calcul fait le 10/12/2026 sur les gabarits actuels (`TEMPLATES`, semaine HSR 1), séries cochées,
exercices en secondes non comptés, indirect à ½ :

| Muscle | Semaine sans match | Avec match | Zone | Verdict (sans match) |
|---|---|---|---|---|
| Pecs | 13 | 13 | 12-16 | top |
| Épaules | 16 | 16 | 12-16 | top |
| Dos | 10 | 10 | 8-12 | top |
| Biceps | 8 | 8 | 8-12 | top |
| Triceps | 8 | 8 | 8-12 | top |
| Ischios / fessiers | 9 | 6 | 8-12 | top (pas assez en semaine de match) |
| Mollets | 8 | 4 | 8-12 | top (pas assez en semaine de match) |
| Quadriceps | 14 | 7 | 8 et plus | top (pas assez en semaine de match) |
| Coiffe | 6 | 6 | aucune | compte seul |
| Core | 6 | 6 | aucune | compte seul |

En semaine de match, les jambes sont réduites exprès (Lower C seul, match le dimanche) : leur
« pas assez » est attendu, Jeffrey ne doit pas pousser (scénario 9). Les épaules sont au plafond :
une séance d'épaules en plus les ferait passer « beaucoup », ce qui n'est qu'une information.

**Effet de la fenêtre glissante (simulé le 10/12/2026 sur trois semaines idéales).** Le matin d'un
haut du corps prévu, la séance de haut du corps d'il y a 7 jours vient de sortir du compte : le
jeudi matin, pecs 6, épaules 9 ; le dimanche matin, pecs 7, épaules 7. Le soir, tout est revenu dans
la zone. Donc **« pas assez » veut dire « à travailler »**, pas « en retard » : le matin d'une séance
prévue, c'est normal, et c'est justement le signal qu'il faut ce muscle aujourd'hui. Jeffrey ne le
présente jamais comme un reproche (règle `CHOIX DE LA SÉANCE`).

## Partie A : repères dans PROTOCOLE

### Règle de calcul

- Inchangé : séries **cochées** des 7 derniers jours, par le tag `groupe` de l'exercice réellement
  fait (substitution comprise), exercices en mode « temps » non comptés, `cardio` et `mobilite`
  exclus, indirect à ½.
- Nouveau : une zone par muscle (`{ min, max }`, `max` absent pour les quadriceps, pas de zone pour
  coiffe, core, avant-bras) et un **état** pour chaque muscle qui a une zone :
  - `pas_assez` : sous `min` ;
  - `top` : de `min` à `max` compris ;
  - `beaucoup` : au-dessus de `max` (information, jamais une alerte).
- Nouveau : un muscle qui a une zone apparaît **même à 0** (c'est l'information utile) ; les muscles
  sans zone à 0 restent omis, comme aujourd'hui.
- Regroupement d'affichage : `ischios`, `ischios-fessiers` et `fessiers` sont additionnés sous la
  clé existante `ischios-fessiers` (« Ischios / fessiers »). **Les tags des exercices ne changent
  pas** (aucune donnée ni clé touchée) : seul le regroupement du décompte change, et seulement dans
  la nouvelle fonction (carte, `volume_7j`). `volumeForCoach` / `volume_hebdo_series` gardent
  exactement leurs clés actuelles.

### Où c'est affiché

| Endroit | Aujourd'hui | Après |
|---|---|---|
| Carte « Volume · 7 jours » (onglet Séances, `VolumeCard.jsx`) | verdict pour pecs et épaules, compte seul ailleurs | verdict « top », « pas assez » ou « beaucoup » pour chaque muscle qui a une zone, avec sa zone à droite (« 9 / 8-12 », « 14 / 8+ ») ; compte seul pour coiffe, core, avant-bras ; une ligne « Escalade : N séances, pas comptée en séries » si escalade sur 7 jours |
| Bord, ligne « Volume sous la zone » (`insights.js`, `bordView.js`, donc aussi la carte Bord de la montre) | pecs et épaules sous 10, vendredi à dimanche | **mêmes groupes et mêmes jours**, seuil 12 (nouvelle zone) ; le texte « séries/10 » devient « séries/12 » |
| Coach IA (`prompt.js`) | « zone cible 10-20 pour pecs/épaules, les autres à titre indicatif » | les zones de chaque muscle et l'état ; `volume_hebdo_series` garde sa forme |
| Pont JEFFREY | `volume_hebdo_series` (chiffres seuls) | en plus : `volume_7j` (partie B) |

### Fichiers à toucher (PROTOCOLE)

- `packages/core/src/volume.js` : `VOLUME_ZONES` par muscle, état à trois valeurs, regroupement
  ischios / fessiers, muscles à zone présents à 0, nouvelle fonction de forme pour le pont.
  `PRIORITY_GROUPS` reste `["pecs", "epaules"]` (sert à l'ordre et à l'alerte du Bord).
  `volumeForCoach` ne change pas (forme et clés).
- `apps/perso/src/screens/train/VolumeCard.jsx`, `packages/core/src/insights.js`,
  `apps/perso/src/lib/bordView.js`, `packages/core/src/coach/prompt.js`.
- Tests : `packages/core/test/volume.test.mjs` (la zone 10-20 y est figée), captures datées
  (`packages/core/test/snapshots/`) qui changeront : à acter avec `UPDATE_SNAPSHOTS=1` et à expliquer
  dans le commit.
- Version (`APP_VERSION`, `package.json`), journal du mois, `docs/reference/fonctionnalites.md`.
- Aucune nouvelle clé `localStorage`.

## Partie B : ce que le pont donne à JEFFREY

### B1. Nouveau sujet `lire { sujet: "semaine" }`

Réponse `{ date, regles, faits, manque }` comme les autres sujets (`manque` : celui d'aujourd'hui).
`faits` :

```json
{
  "heure": "10:15",
  "fenetre": { "du": "2026-12-04", "au": "2026-12-10" },
  "semaine_avec_match": false,
  "basket_dimanche_precedent": false,
  "semaine_calendrier": [
    { "date": "2026-12-07", "jour": "lundi", "statut": "passe",
      "planning_ideal": "Lower A (HSR lourd) — Full Body si match la veille",
      "basket": null, "seances_faites": ["Lower A", "Mobilité"] },
    { "date": "2026-12-10", "jour": "jeudi", "statut": "aujourdhui",
      "planning_ideal": "Upper A", "basket": null, "seances_faites": ["Upper B"] },
    { "date": "2026-12-11", "jour": "vendredi", "statut": "futur",
      "planning_ideal": "Mobilité (matin) · Basket (midi)", "basket": "entrainement" }
  ],
  "seances_7j": [
    { "date": "2026-12-10", "jour": "jeudi", "type": "Upper B", "debut": "07:40",
      "exercices": [
        { "nom": "Développé couché haltères", "muscle": "pecs", "series": "4/4", "meilleure": "26 kg × 9" },
        { "nom": "Élévations latérales poulie", "muscle": "epaules", "series": "3/3", "meilleure": "7,5 kg × 12" }
      ],
      "sautes": ["Tirage vertical prise neutre", "Curl marteau (prise neutre)"] },
    { "date": "2026-12-09", "jour": "mercredi", "type": "Mobilité", "exercices_faits": "16/18" },
    { "date": "2026-12-09", "jour": "mercredi", "type": "Basket", "duree_min": 90, "rpe": 7 }
  ],
  "volume_7j": {
    "du": "2026-12-04", "au": "2026-12-10",
    "calcul": "séries cochées sur 7 jours glissants ; indirect à ½ (développés pour les triceps, tirages pour les biceps) ; exercices en secondes non comptés ; escalade non comptée",
    "muscles": [
      { "muscle": "pecs", "libelle": "Pectoraux", "series": 10, "zone": { "min": 12, "max": 16 }, "etat": "pas_assez", "prioritaire": true, "travaille_hier": false },
      { "muscle": "quadriceps", "libelle": "Quadriceps", "series": 14, "zone": { "min": 8 }, "etat": "top", "prioritaire": false },
      { "muscle": "coiffe", "libelle": "Coiffe des rotateurs", "series": 6, "zone": null, "etat": null, "prioritaire": false }
    ],
    "escalade_seances": 1
  },
  "recommandeur": {
    "aujourdhui": { "statut": "ouverte", "propositions": ["Lower B", "Upper A", "Escalade"],
                    "a_eviter": [{ "type": "Basket", "raison": "…" }] },
    "demain": { "date": "2026-12-11", "propositions": ["Mobilité", "Upper A"], "a_eviter": [] }
  },
  "seances_autorisees": { "aujourdhui": ["Lower B", "Upper A", "Escalade", "Mobilité"], "demain": ["Mobilité", "Upper A"] },
  "genou": { "aujourdhui": 1, "hier": 1, "resume": "…" },
  "notes_7j": [{ "date": "2026-12-10", "texte": "…" }]
}
```

Les valeurs ci-dessus sont des **exemples de forme**, pas des données réelles (les exercices sautés
de l'exemple sont inventés pour montrer le champ).

Détail des champs :
- `semaine_calendrier` : du **lundi de la semaine en cours jusqu'à aujourd'hui + 6 jours** (7 à 13
  jours) : un samedi ou un dimanche, Jeffrey voit aussi la semaine suivante. `planning_ideal` est
  le **texte lisible** du planning (`WEEKLY_PLAN` de `apps/perso/src/lib/plan.js`, variante avec ou
  sans match) et non les « familles » (où mardi s'appelle `Repos`, qui veut dire Mobilité) ; le
  lendemain de match, « Full Body ». `basket` : `match`, `entrainement` ou `null` (calendrier).
  `seances_faites` : types des séances notées, jours passés et aujourd'hui seulement.
- `semaine_avec_match` : match le dimanche de la semaine en cours ; `basket_dimanche_precedent` :
  match au calendrier ou séance Basket notée le dimanche précédent. Du lundi au mercredi après un
  match, la fenêtre de 7 jours couvre encore la semaine de match : ce champ explique des jambes
  basses. (Prévu `semaine_precedente_avec_match` ; renommé au codage : l'app efface les matchs passés
  du calendrier dès le surlendemain, PROTOCOLE ne sait donc pas toujours s'il y a eu match.)
- `seances_7j` : les séances des 7 jours de la fenêtre, de la plus récente à la plus ancienne.
  - Séance avec carnet de musculation (Upper, Lower, Full Body) : chaque exercice noté avec `muscle`
    (le groupe compté, `null` si en secondes ou non compté), `series` (« cochées/notées »),
    `meilleure` (meilleure série cochée : « poids × reps », ou « N s » en mode temps, « par jambe »
    si unilatéral), `remplace` (nom du gabarit si l'exercice a été substitué), `ajoute: true` si
    ajouté en cours de séance.
  - `sautes` : exercices **du gabarit actuel de la séance**, en mode répétitions, absents de
    l'enregistrement **ou** sans aucune série cochée (une série pré-remplie mais non cochée est
    enregistrée avec `fait: false`, `engine.js`, `sessionRecord`). Liste vide si rien. Ne sont
    **pas** sautés :
    - un exercice substitué (`origine`) ;
    - un exercice en secondes du gabarit (ex. « Iso leg extension @60° (si genou raide) », qui ne
      se fait que si le genou est raide) ;
    - un exercice du gabarit quand la séance contient un exercice hors gabarit du même muscle : cas
      d'un gabarit changé dans la fenêtre (le 06/12/2026, « Dips assis machine » a remplacé
      « Extension triceps poulie haute ») ou d'un remplacement fait à la main.
  - Mobilité : seulement `exercices_faits` (« faits/gabarit ») ; ses 18 exercices en détail
    prendraient trop de place. Un exercice ajouté hors gabarit (ex. un tirage) n'est pas compté dans
    `exercices_faits` : il est donné dans `ajoutes` (nom, muscle, séries, meilleure série).
  - Basket, escalade et autres séances sans carnet : type, `duree_min`, `rpe`, `gene` s'il y en a.
- `volume_7j` : partie A, mêmes chiffres que la carte Volume. `escalade_seances` : nombre de séances
  d'escalade sur la fenêtre.
- `recommandeur` : **version courte** du verdict d'aujourd'hui et de demain (types proposés, et
  `a_eviter` avec sa raison) ; le détail complet (raisons de chaque proposition, `pas_proposees`)
  reste dans `sport_du_jour`. Le recommandeur ne calcule pas au-delà de demain.
- `seances_autorisees`, `genou`, `notes_7j` : **mêmes formes que `sport_du_jour`**.

**Taille** : `faits` tient en **11 000 caractères au plus** (JEFFREY ne garde pas une lecture dont
les faits dépassent 12 000, `ProtocoleRecall.MAX_READ`). Mesures du 10/12/2026 (forme compacte,
scripts de la session) : 7 séances de musculation détaillées ≈ 6 200 caractères (14 séances ≈
12 300), `volume_7j` ≈ 1 700, 7 jours de calendrier ≈ 1 200 (13 jours ≈ 2 200), verdict complet du
recommandeur ≈ 2 200 (d'où la version courte, estimée à moins de 800), notes 1 500 au plus. Une
semaine ordinaire tient vers 7 000. Au-delà de 11 000, les séances **les plus anciennes perdent leur
détail d'exercices** (gardent type et `sautes`) jusqu'à repasser sous le plafond ; toutes
dépouillées, il reste environ 6 000 caractères, donc le plafond est toujours tenu. Un test fixe le
pire cas (deux séances de musculation par jour pendant 7 jours, notes pleines).

### B2. Ajouts aux sujets existants

| Sujet | Ajout |
|---|---|
| `sport_du_jour` | `volume_7j` (B1), et `sautes_7j` : `[{ "date", "type", "sautes": [...] }]` pour les séances de la fenêtre qui ont des exercices sautés (liste vide sinon). C'est ce qui manquait ce matin : savoir les muscles à travailler et le tirage sauté **sans** lire la semaine. |
| `brief` | `seance.a_travailler` : les seuls muscles **prioritaires** en `pas_assez` dans `volume_7j`, ex. `[{ "muscle": "pecs", "series": 6, "min": 12, "travaille_hier": false }]` (vide sinon). Court, pour tenir dans le brief. |
| `point` | `volume_7j` (B1). |
| `version` | `capacites` gagne `"semaine"` et `"volume_7j"`. |

`volume_hebdo_series` reste dans `sport_du_jour` et `point`, inchangé. Aucun champ ne disparaît.

### B3. Règles de coach

**`SEANCES` (toutes les lectures) est remplacée par :**

> SÉANCES : pour aujourd'hui et demain, ne proposez qu'une séance de « seances_autorisees ». Vous
> pouvez nuancer le choix du recommandeur selon ce que Monsieur vous dit (fatigue ressentie, temps
> disponible, envie). Une séance « a_eviter » reste écartée, sans exception, même si un muscle est à
> travailler. Au-delà de demain, ce n'est jamais une séance autorisée : seulement un agencement
> indicatif, sur demande de Monsieur.

**`JEFFREY_RULES`, règle 1** (`packages/core/src/coach/jeffrey.js`, envoyée avec toutes les lectures
et qui « prime ») : préciser « Une séance que le recommandeur écarte reste écartée » en « Une séance
« à éviter » (a_eviter) reste écartée », pour que Jeffrey ne la lise pas comme une interdiction de
s'écarter du premier choix du recommandeur. Ce texte sert aussi au Jeffrey intégré : sens inchangé
pour lui.

**Nouvelle règle `CHOIX DE LA SÉANCE`** (sujets `sport_du_jour`, `brief`, `semaine`, `point`, ceux
qui portent le volume) :

> CHOIX DE LA SÉANCE, dans cet ordre : 1. la sécurité (« a_eviter », douleur hors base) ; 2. ce que
> Monsieur dit (fatigue ressentie, temps, envie) ; 3. un muscle prioritaire (pecs, épaules)
> « pas_assez » dans « volume_7j » (dans le brief : « a_travailler ») : conseillez une séance autorisée
> qui le travaille, au besoin en retirant un exercice, mais pas s'il a déjà été travaillé la veille (« travaille_hier ») ;
> 4. le choix du recommandeur et sa raison (enchaînement avec la veille) ; 5. le planning idéal.
> Quand vous vous écartez du recommandeur, dites ce qu'il proposait et pourquoi. « pas_assez » sur 7
> jours glissants veut dire « à travailler », pas « en retard » : le matin d'une séance prévue, la
> séance d'il y a 7 jours vient de sortir du compte ; ne le présentez jamais comme un reproche. Après
> une mauvaise nuit, la récupération passe avant le rattrapage. Un muscle non prioritaire
> « pas_assez » ou des exercices « sautes » se signalent et s'intègrent à la suite, sans renverser ce
> choix ; ne poussez pas le tirage si une note ou une douleur du coude l'explique.

**Nouvelle règle `SEMAINE`** (sujet `semaine` seulement) :

> SEMAINE : discutez la semaine quand Monsieur le demande : ce qui est fait (« seances_7j », exercices
> « sautes »), « volume_7j » face aux zones, le planning idéal. Vous pouvez proposer un autre
> agencement des jours après demain (inverser haut et bas du corps, ajouter escalade, basket ou
> mobilité, dire comment s'enchaîne la suite selon la séance du jour) : c'est indicatif, PROTOCOLE
> revérifie chaque jour (genou, sommeil, charge), dites-le. L'escalade charge le coude et le tirage :
> jamais le même jour qu'un haut du corps. En semaine de match, les jambes sont réduites exprès : un
> « pas_assez » de quadriceps, mollets ou ischios / fessiers y est attendu. « beaucoup » est une
> information, pas une alerte. Après une pause, ne poussez pas à tout rattraper d'un coup. Pendant
> une séance en cours, pas de réagencement que Monsieur n'a pas demandé.

`HISTORIQUE` (sujets `jour`, `periode`) : inchangée. `forme`, `macros`, `jour`, `periode`,
`contexte`, `carnet`, `bilan` ne reçoivent ni `CHOIX DE LA SÉANCE` ni `SEMAINE`.

Note : « pas un muscle déjà travaillé la veille » et « pas de réagencement pendant une séance » sont
des garde-fous ajoutés par ce cadrage. Le premier va **plus loin que le recommandeur** : simulé le
10/12/2026, après un Upper B le mercredi, le recommandeur propose encore Upper A en premier le jeudi
matin. Gardé par Yoann le 10/12/2026.

### B4. Ce que JEFFREY devra faire (session JEFFREY, dépôt `jeffrey-app`)

1. `core/ProtocoleTool.kt` : ajouter `semaine` à `SUBJECTS` et à la description du paramètre
   `sujet` (« semaine : planning de la semaine en cours, séances des 7 derniers jours avec leurs
   exercices et ceux sautés, séries par muscle face aux zones, recommandeur d'aujourd'hui et de
   demain ; pour discuter ou réorganiser la semaine »). Remplacer dans la description de l'outil
   « séances autorisées seulement » par « séances autorisées pour aujourd'hui et demain ; au-delà,
   agencement indicatif sur demande ».
2. Consigne : question sur la semaine, son organisation ou « que faire le reste de la semaine » →
   `semaine` ; question sur la séance du jour → `sport_du_jour` suffit (il porte `volume_7j` et
   `sautes_7j`).
3. Compatibilité : si `capacites` ne contient pas `semaine` (ou réponse `inconnu`), Jeffrey dit qu'il
   ne voit que la séance d'aujourd'hui et de demain.
4. `ProtocoleRecall` : rien à changer si le plafond de 11 000 caractères est tenu ; le vérifier sur
   une vraie lecture.
5. `BriefTool.kt` : rien d'obligatoire ; le brief reçoit `seance.a_travailler`.
6. Tests côté JEFFREY : le sujet passe dans la requête, la description est à jour, l'ancien
   PROTOCOLE donne le message du point 3.

## Scénarios (liste validée par Yoann le 10/12/2026)

1. **Retard sur pecs et épaules, le recommandeur propose Lower B** → Jeffrey dit ce que propose le
   recommandeur et pourquoi, puis conseille un haut du corps autorisé (au besoin sans le tirage) ;
   Lower B reste possible si Yoann le préfère.
2. **Haut du corps fait la veille, rien à travailler** (ou priorités à travailler mais déjà travaillées la veille) →
   Jeffrey garde Lower B du recommandeur, comme aujourd'hui.
3. **Upper B fait sans les exercices de tirage** → le lendemain, Jeffrey voit les exercices sautés
   (`sautes_7j`) et dos / biceps « pas assez » ; il en tient compte dans la suite, sans pousser le
   tirage si une note ou le coude l'explique.
4. **« Inverse jeudi et samedi »** → Jeffrey dit ce que ça change pour la suite (enchaînements,
   basket) ; indicatif, PROTOCOLE revérifie le jour même.
5. **Escalade ajoutée dans la semaine** → elle charge coude et tirage ; jamais le même jour qu'un
   haut du corps (règle existante du recommandeur).
6. **Genou hors base** → Lower écarté même avec quadriceps « pas assez » ; pour plus tard : « quand le
   genou sera revenu à la base ».
7. **Séance « à éviter »** (ex. haut du corps déjà fait aujourd'hui) → jamais proposée, même avec un
   muscle à travailler.
8. **Mauvaise nuit** (moins de 6 h ou qualité 2/4 ou moins) → la récupération passe avant le
   rattrapage.
9. **Semaine de match** → jambes réduites exprès ; leur « pas assez » est attendu, Jeffrey ne pousse
   pas.
10. **Retour de pause** (tout « pas assez ») → pas de rattrapage d'un coup.
11. **Muscle « beaucoup »** → information, pas une alerte.
12. **Escalade faite** → pas comptée en séries, citée à part (`escalade_seances`).
13. **Exercice remplacé ou ajouté** → compté pour le muscle réellement travaillé ; un exercice
    remplacé n'est pas « sauté ».
14. **Séance en cours** → pas de réagencement de la semaine que Yoann n'a pas demandé.
15. **PROTOCOLE ancien, sans le sujet `semaine`** → Jeffrey dit qu'il ne voit qu'aujourd'hui et
    demain.
16. **Semaine très chargée** → réponse plafonnée à 11 000 caractères, les séances les plus anciennes
    perdent leur détail d'exercices.

Cas limites à tester aussi :
- muscle à zone à 0 série (apparaît, `pas_assez`) ;
- matin d'un haut du corps prévu sur une semaine parfaite (pecs 6 le jeudi matin) : « à travailler »,
  jamais « en retard » ;
- samedi et dimanche : le calendrier montre aussi la semaine suivante ;
- lundi à mercredi après une semaine de match (`basket_dimanche_precedent`) ;
- calendrier à cheval sur deux mois ; lendemain de match (« Full Body » au planning) ;
- gabarit changé dans la fenêtre, et « Iso leg extension (si genou raide) » non faite : pas sautés ;
- Upper A non proposé pour cause d'alternance (`pas_proposees`, raison « variant ») : Jeffrey ne le
  propose pas aujourd'hui, seulement l'Upper autorisé.

Vérifié le 10/12/2026 sur un exemple (semaine idéale jusqu'au mercredi, jeudi 8 h) : le recommandeur
propose Upper A, Escalade, Lower B, et `seances_autorisees` d'aujourd'hui contient bien un haut du
corps (Upper A) à côté de Lower B. Le scénario 1 est donc possible sans élargir la liste. Vérifié par un
test au codage (`bridgeWeek.test.mjs`, « scénario 1 »).

## Ce qui ne change pas

- Le recommandeur : aucune règle modifiée. Aujourd'hui et demain, Jeffrey reste dans
  `seances_autorisees` (la liste ne s'élargit pas). L'action `demarrer_seance` reste comme elle est
  (elle accepte déjà toute séance et sa relecture dit quand elle va contre le recommandeur).
- La carte « Prochaine séance » du Bord affiche toujours le choix du recommandeur, même quand Jeffrey
  conseille autre chose pour une priorité à travailler : écart assumé, à revoir si Yoann le trouve gênant.
- Le Jeffrey intégré à PROTOCOLE (`CHAT_RULES`, outil `choisir_seance`) garde « aujourd'hui ou
  demain » : hors périmètre, décision de Yoann du 10/12/2026.

## Notés, pas traités ici

- **`ALERTES D'ABORD`**, envoyée à chaque lecture, a fait répéter à Jeffrey le même avertissement sur
  les coudes à chaque réponse. Corrigé côté JEFFREY : une alerte déjà dite dans la conversation ne se
  redit pas. Rien à changer dans PROTOCOLE pour l'instant.
- **`BRIEF DU MATIN`** plafonne le brief à 150 mots. Yoann accepte de monter ce plafond si la
  conclusion humaine sur la nuit et l'énergie, ajoutée côté JEFFREY, manque de place. Le nouveau
  champ `seance.a_travailler` ajoute au plus une phrase.

## Ordre de travail proposé

1. PROTOCOLE, partie A (zones, carte, Bord, Coach, tests), puis B (sujet `semaine`, ajouts, règles,
   capacités, tests de forme et de taille). Une version, une installation, sur accord de Yoann.
2. JEFFREY : points B4, dans sa session.
3. Essai réel : demander à Jeffrey « quelle séance aujourd'hui ? » un matin où pecs ou épaules
   sont « pas assez », puis « comment j'organise le reste de la semaine ? ».

## Ajouts au codage (10/12/2026)

- `travaille_hier` (vrai / faux) sur pecs et épaules, dans `volume_7j` et `seance.a_travailler` :
  au moins une série cochée la veille d'un exercice de ce muscle. Le garde-fou « pas deux jours de
  suite » se lit sur ce fait, pas sur les noms de séance (le brief n'a pas les séances d'hier).
- `ajoutes` sur une ligne Mobilité (voir `seances_7j`).
- `basket_dimanche_precedent` à la place de `semaine_precedente_avec_match` (voir `semaine`).
- Taille : `faits` du sujet `semaine` ≤ 11 000 caractères en JSON compact ; `ProtocoleTool.readParts`
  garde ce JSON compact (`$facts`) plus deux lignes, sous `ProtocoleRecall.MAX_READ` (12 000). Les
  règles du sujet `semaine` sont plus longues (~2 000 caractères de plus) mais comptent à part.
- **Jamais deux séances du bas du corps deux jours de suite** (v3.204.0, décision de Yoann du
  10/12/2026) : Lower A, B, C ou Full Body la veille → les quatre dans `a_eviter` aujourd'hui (et
  demain si un bas du corps est fait ou ouvert dans le carnet aujourd'hui), raison « Lower B fait la
  veille : le tendon quadricipital a besoin d'environ 48 h… ». Rien de nouveau dans les faits : c'est
  `a_eviter` et `seances_autorisees` qui le portent. La règle `SEMAINE` le dit pour les agencements
  après demain (exemple : inverser samedi et dimanche met Lower B le dimanche puis Lower A le lundi ;
  le signaler à Monsieur). Côté appli JEFFREY : une consigne équivalente, à faire dans sa session.
