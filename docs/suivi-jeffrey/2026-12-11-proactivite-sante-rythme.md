# Proactivité de Jeffrey, lot 2 : signal de santé du genou et rythme des protéines (11/12/2026, v3.205.0)

Pour la session JEFFREY. Cadrage d'origine : `jeffrey-app/docs/cadrage/PROACTIVITE.md` (D13, D31 à
D34, S7, S12 à S14, S36 à S45, §5 ter). **État** : partie PROTOCOLE codée en v3.205.0 le 11/12/2026,
tests JS, build web, compilation Kotlin et tests Android passés (`release.mjs build` pas lancé), **commitée sur `dev`, pas installée** (sur demande de Yoann). Partie JEFFREY à faire.

Principe inchangé : **PROTOCOLE calcule, Jeffrey dit** (D13). PROTOCOLE ne décide ni du « nouveau »,
ni de l'« aggravé », ni du seuil de 30 g, ni de la règle des 4 jours : c'est JEFFREY (phrases fixes,
aucun appel au modèle). Deux ajouts, tous deux **additifs** : `pont` reste 1, rien d'existant ne
change de forme, un ancien JEFFREY ne voit aucune différence.

Ce que `version` annonce désormais dans `capacites` : `"rythme"` (sujet de lecture) et
`"signal_sante"` (ce PROTOCOLE envoie la diffusion de santé). Un PROTOCOLE plus ancien répond
`inconnu` à `lire {sujet: "rythme"}` et n'envoie jamais le signal.

## 1. Signal de santé : genou au rouge

### Quand

À **chaque douleur du genou enregistrée**, par n'importe quel chemin qui écrit le journal du genou :
- écran Douleurs et saisie rapide du Bord (app ouverte) ;
- action de Jeffrey confirmée dans la conversation de PROTOCOLE ;
- action `agir` du pont (douleur dictée à JEFFREY), y compris app fermée ;
- réponse « Base » / « Pas la base » à la notification de Jeffrey (app fermée).

Le signal part si, **après l'enregistrement**, le genou est **au rouge** au sens de PROTOCOLE
(`zoneState`, `packages/core/src/pain.js`) : douleur **≥ 6**, ou **pas revenu à la base sous 24 h**,
sur une note de moins de 3 jours. Il ne part pas :
- si la note n'est pas au rouge (ambre compris) ;
- si rien n'a changé (même douleur et même base redites) ;
- pour une suppression ;
- si l'écriture est refusée (restauration en cours) ;
- pour la correction d'un jour passé alors qu'un jour plus récent est déjà noté (l'état du genou
  ne vient pas d'elle). Une note d'hier au rouge sans note d'aujourd'hui fait partir le signal, avec
  `date` = hier.

PROTOCOLE **ne filtre rien d'autre** : chaque douleur au rouge enregistrée fait partir un signal,
même redite plus haut, plus bas ou égale le même jour. **JEFFREY décide seul** ce qui est nouveau ou
aggravé par rapport à ce qu'il a déjà dit (brief compris, S37 et S38).

**Le matin (S37)** : la note du genou est ce qui lance le brief du jour. Notée à l'écran, le signal de
santé part **tout de suite**, et le signal « brief prêt » (`PROTOCOLE_BRIEF_READY`) **après** (PROTOCOLE
synchronise d'abord Health Connect), quelques secondes plus tard ou davantage. Pour que JEFFREY ne
dise pas l'alerte avant le brief, le signal de santé porte alors `"brief_du_jour": "a_faire"` (même
règle et même sens que `brief_du_jour` de la réponse d'`agir` : réglage du brief activé, brief du jour
ni fait ni réservé, conditions du brief réunies). Avec ce champ, JEFFREY garde l'alerte : le brief la
dira. Sans lui, le brief est déjà fait, désactivé ou pas lancé par cette note.

**Envoyé aussi sans casque** (S36 : JEFFREY fait alors un signe muet) : ce signal n'est pas sous la
règle `sans_casque` des signaux record, exercice et séance, qui ne changent pas.

### Diffusion

Mêmes règles que les autres signaux : diffusion **explicite** vers le paquet `fr.yrolland.jeffrey`,
protégée par la permission `fr.yrolland.jeffrey.permission.PROTOCOLE_SIGNAL` (signature), extra
`json` (texte JSON).

- Action : `fr.yrolland.jeffrey.action.PROTOCOLE_SANTE`
- Récepteur attendu : `fr.yrolland.jeffrey.protocole.SanteSignalReceiver`
- Sans ce récepteur dans JEFFREY : rien ne part (`jeffrey_absent`), rien ne casse.

### `json` (valeurs inventées)

```json
{
  "date": "2026-12-11",
  "heure": "15:02",
  "zone": "genou",
  "douleur": 7,
  "base_ok": true,
  "douleur_precedente_du_jour": 3,
  "base_ok_precedente_du_jour": true,
  "etat": "rouge",
  "raison": "douleur 7/10",
  "consequence": {
    "aujourdhui": {
      "date": "2026-12-11",
      "a_eviter": [
        { "type": "Lower A / B / C", "raison": "Genou : douleur 7/10. Attendre le retour à la base." },
        { "type": "Basket", "raison": "Sauts et changements de direction : à proscrire tant que le genou n'est pas revenu à sa base." }
      ]
    },
    "demain": {
      "date": "2026-12-12",
      "a_eviter": [
        { "type": "Lower A / B / C", "raison": "Genou : douleur 7/10. Attendre le retour à la base." }
      ]
    }
  }
}
```

| Champ | Sens |
|---|---|
| `date` | Jour de la note enregistrée (`AAAA-MM-JJ`) ; en général aujourd'hui. |
| `heure` | Heure de l'enregistrement sur le téléphone (`HH:MM`). |
| `zone` | Toujours `genou` (seule zone suivie ; le coude est retiré depuis le 05/09/2026). |
| `douleur` | Douleur notée, 0 à 10. |
| `base_ok` | `true` si revenu à la base sous 24 h, `false` sinon. |
| `douleur_precedente_du_jour` | Douleur **remplacée** par cette note le même jour, ou `null` (première note du jour). Voir la limite ci-dessous. |
| `base_ok_precedente_du_jour` | Base de la note remplacée, ou `null`. |
| `etat` | Toujours `rouge` (seul cas envoyé). |
| `raison` | Raison du rouge, telle que PROTOCOLE l'écrit : `douleur 7/10` ou `pas revenu à la base sous 24 h` (la base passe avant la douleur). |
| `consequence.aujourdhui` / `consequence.demain` | `{ date, a_eviter }`. `a_eviter` = mêmes séances écartées que `a_eviter` du pont (`sport_du_jour`), recalculées avec la nouvelle note : `[{ type, raison }]`, **toutes causes confondues** (genou, mais aussi par exemple un bas du corps fait la veille). Liste vide possible. |
| `brief_du_jour` | Présent et `"a_faire"` seulement si cette note lance le brief du matin (voir « Le matin »). Absent sinon. |
| `essai` | Présent et `true` seulement pour un signal d'essai (voir plus bas). Jamais dans un vrai signal. |

**Limite** : le journal du genou n'a qu'**une ligne par jour** (une nouvelle note remplace celle du
jour). PROTOCOLE ne connaît donc que la note remplacée, **pas la plus haute de la journée**
(exemple : 7, corrigé en 5, puis 7 : `douleur_precedente_du_jour` vaut 5). **Décision de Yoann
(11/12/2026, « Jeffrey s'en souvient »)** : PROTOCOLE ne garde pas de pic du jour ; c'est **JEFFREY qui
retient la plus haute douleur reçue ou dite ce jour-là** (signaux, brief, conversation) et juge
l'aggravation (S38) contre elle. Rien à changer dans PROTOCOLE pour cela.

### Essai par adb (sans toucher au journal du genou)

```
adb shell am broadcast -n com.yoannrolland.protocole/.SanteSignalTestReceiver
adb shell am broadcast -n com.yoannrolland.protocole/.SanteSignalTestReceiver --ei douleur 8 --ez base_ok false
```

Envoie un signal **aux mêmes champs**, avec la date et l'heure du moment, des valeurs inventées
(douleur 7 par défaut, `Lower A` écarté aujourd'hui, `Lower B` demain, raisons marquées « essai »)
et `"essai": true`. Casque branché ou non, comme le vrai. Rien n'est lu ni écrit dans les données de
PROTOCOLE. Le récepteur d'essai est réservé au shell d'adb (permission `DUMP`), comme celui du brief.

## 2. Rythme des protéines : sujet `rythme`

### Question

`lire` avec `{ "sujet": "rythme", "heure": "15:30" }`. `heure` facultative (`HH:MM`, 00:00 à 23:59) :
sans elle, l'heure du calcul. Une heure mal écrite (`"8:30"`, `"18h30"`) → erreur `inconnu`. Le
calcul porte toujours sur **aujourd'hui**. Rien n'est écrit. Les pas du jour ne sont pas relus
(inutile ici).

### Réponse

Forme habituelle `{ date, regles, faits, manque }`, `manque` toujours `[]`. `regles` : les règles
communes plus une règle `RYTHME DES PROTÉINES` (sens des champs). `faits` (valeurs inventées) :

```json
{
  "heure": "15:30",
  "cible_proteines": 200,
  "proteines_mangees": 75,
  "repas_comptes": ["Petit-déjeuner", "Déjeuner", "Extra"],
  "part_habituelle": 0.53,
  "proteines_attendues": 106,
  "ecart": -31,
  "retard": 31,
  "jours_avec_repas": 6,
  "jours": [
    { "date": "2026-12-10", "part": 0.59 },
    { "date": "2026-12-09", "part": 0.5 },
    { "date": "2026-12-08", "part": 0.56 },
    { "date": "2026-12-07", "part": 0.47 },
    { "date": "2026-12-06", "part": null },
    { "date": "2026-12-05", "part": 0.53 },
    { "date": "2026-12-04", "part": 0.53 }
  ],
  "repas_a_venir": ["Goûter", "Dîner"]
}
```

| Champ | Sens |
|---|---|
| `heure` | Heure du calcul (demandée ou actuelle). |
| `cible_proteines` | Cible de protéines du jour (g), la même que `cible.proteines` du sujet `macros` ; `null` si inconnue. |
| `proteines_mangees` | Protéines **mangées** aujourd'hui à cette heure, règle « mangé » ci-dessous (g, à 0,1). |
| `mangees_incompletes` | Présent et `true` seulement si un aliment compté n'a pas de valeur de protéines (compté 0). |
| `repas_comptes` | Repas comptés comme mangés, dans l'ordre de l'écran. |
| `part_habituelle` | Part des protéines de la journée habituellement mangée à cette heure : moyenne des `part` non nulles de `jours` (0 à 1, à 0,01) ; `null` sans aucun jour utilisable. |
| `proteines_attendues` | `part_habituelle × cible_proteines` (g, à 0,1) ; `null` si l'un manque. |
| `ecart` | `proteines_mangees − proteines_attendues` (g). **Négatif = en retard.** `null` si pas d'attendu. |
| `retard` | `max(0, −ecart)` : grammes de retard, 0 dans le rythme ou en avance ; `null` si pas d'attendu. |
| `jours_avec_repas` | Nombre de jours des 7 derniers (aujourd'hui exclu) qui ont des protéines saisies : ceux qui comptent dans `part_habituelle`. |
| `jours` | Les 7 jours d'avant, du plus récent au plus ancien : `part` mangée à la même heure, `null` sans protéines saisies. |
| `repas_a_venir` | Repas à horaire dont l'horaire n'est pas fini à cette heure, saisis ou non (pour « il vous reste le goûter et le dîner », S40). |

### Règle « mangé » (D32), appliquée aujourd'hui et à chacun des 7 jours d'avant

- **Petit-déjeuner, déjeuner, goûter, dîner** : mangé quand la **fin** de son horaire est passée
  (`MEAL_WINDOWS` : avant 10 h, 12 h-14 h, 16 h-17 h, 19 h-20 h). À 14:00 le déjeuner compte ; à
  13:00 il ne compte pas encore. C'est plus strict que `total_passe_ou_en_cours` du sujet `macros`
  (qui compte aussi un repas en cours) : ne pas les mélanger.
- **Pré-training et post-training** : mangés une fois la **séance du jour enregistrée** (S44).
  Aujourd'hui : une séance du jour est dans le journal (une séance ouverte dans le carnet ne compte
  pas). Un jour passé : la séance était **finie** à cette heure (heure de début + durée ; sans durée
  enregistrée, 1 h, durée par défaut du carnet ; sans heure de début, jamais comptée).
- **Extra** : mangé dès qu'il est saisi. Aujourd'hui : présent. Un jour passé : saisi avant cette
  heure ce jour-là (heure de saisie de la ligne, heure du téléphone ; sans heure de saisie, compté).
- Un jour passé sans aucune protéine saisie n'entre ni dans la part ni dans `jours_avec_repas`.

Comme D32 le dit : rien à cocher, et c'est faux si Monsieur saute un repas saisi.

### Ce que JEFFREY applique (pas PROTOCOLE)

- **Seuil** : retard signalé à partir de `retard ≥ 30` (D34), à 15 h 30 et 18 h 30 (D13), réessai
  jusqu'à 16 h 30 si PROTOCOLE ne répond pas (S41).
- **Pas de rythme fiable** : `jours_avec_repas < 4` → aucun retard signalé ce jour-là (S45). Aussi
  quand `retard` est `null`.
- Phrases fixes de JEFFREY (S40, S42, S43), avec `retard` et `repas_a_venir`.

## Compatibilité

- Ancien JEFFREY : ne demande pas `rythme`, n'a pas `SanteSignalReceiver` → aucun changement.
- Ancien PROTOCOLE : `capacites` sans `rythme` ni `signal_sante` ; `lire {sujet: "rythme"}` →
  erreur `inconnu` ; aucun signal de santé.
- Signaux brief, record, fin d'exercice et compte rendu : inchangés (le record, la fin d'exercice et
  le compte rendu restent sous la règle du casque).

## Fichiers (PROTOCOLE)

- `packages/core/src/coach/santeSignal.js` : décision et contenu du signal (`kneeHealthSignal`).
- `apps/perso/src/lib/santeSignal.js` : appel après chaque écriture du genou, choix de la voie
  d'envoi (page du pont, page du brief, app ouverte).
- `JeffreySignal.kt` (`ACTION_SANTE`, `sendSante`, `SanteSignalTestReceiver`), `BriefPlugin.kt`,
  `BriefRunner.kt`, `JeffreyBridgeService.kt` (`signalSante`), `AndroidManifest.xml`.
- `packages/core/src/coach/bridgeRhythm.js` (`proteinRhythm`), sujet branché dans
  `packages/core/src/coach/bridge.js`.
- Tests : `packages/core/test/proactiviteLot2.test.mjs`, `apps/perso/test/santeSignalBranchement.test.mjs`,
  `SanteSignalUnitTest.kt`.

## Pas vérifié

- Réception réelle par JEFFREY (son récepteur n'existe pas encore), donc aucune diffusion vue sur le
  téléphone ; l'essai adb non plus (rien installé).
- Les deux chemins app fermée (page du pont, page du brief) ne sont vérifiés que par les tests et le
  code, pas sur le téléphone.
- Le rythme sur les vraies données de Yoann (pas de lecture faite sur le téléphone).
