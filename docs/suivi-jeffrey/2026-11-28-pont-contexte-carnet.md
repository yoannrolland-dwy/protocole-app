# Pont PROTOCOLE → JEFFREY : notes, contexte permanent et carnet de bord du coach (28/11/2026, PROTOCOLE v3.192.0)

À reprendre par la session JEFFREY (dépôt `jeffrey-app`). Rien n'a été modifié côté JEFFREY.
Cadrage : `jeffrey-app/docs/cadrage/PROTOCOLE_COACH.md` (lots 1 et 2, lot 4 voie A ; décisions du
28/11/2026 au soir). Extension **additive** : aucun champ ni comportement existant ne change.
**Version du pont inchangée (`pont: 1`)** ; la réponse de `version` gagne `capacites` (ci-dessous).
Un PROTOCOLE plus ancien répond `inconnu` aux nouveaux sujets et opérations.

Code : `packages/core/src/coach/coachContext.js` (règles pures), `packages/core/src/coach/bridge.js`
(lectures), `apps/perso/src/lib/coachContext.js` (clés), `apps/perso/src/lib/carnetVerse.js`
(`verser`), `apps/perso/src/lib/bridge.js` (aiguillage), `JeffreyBridgeService.kt` (`BridgeOps`).
Tests : `packages/core/test/coachContext.test.mjs`, `apps/perso/test/coachContextStore.test.mjs`,
`BridgeOpsUnitTest.kt`.

## En bref

| Question | Nouveau |
|---|---|
| `version` | `capacites` : `["jour","periode","notes_7j","contexte","carnet","modifier_contexte","contexte_a_revoir","contexte_vu","verser"]` |
| `lire` (`sport_du_jour`, `forme`, `brief`) | `faits.notes_7j` |
| `lire { sujet: "periode" }` | colonne `note` dans les lignes passées et d'aujourd'hui |
| `lire { …, revue: true }` (tous les sujets sauf `seance`) | `contexte_a_revoir` en tête de réponse, **seulement** si JEFFREY le demande, qu'il y a lieu et qu'aucune séance n'est en cours |
| `lire { sujet: "contexte" }` | nouveau : texte du contexte permanent, ses phrases, ses dates |
| `lire { sujet: "carnet" }` | nouveau : carnet de bord et derniers jours versés |
| `agir { action: "modifier_contexte" }` | nouveau : ajouter, retirer, remplacer une phrase, ou tout réécrire |
| op `contexte_vu` | nouvelle : « non » de Monsieur à la mise à jour proposée |
| op `verser` | nouvelle : échanges sport d'un jour versés au carnet (90 s) |

Codes d'erreur du pont : **aucun nouveau**. `verser` peut rendre `ia_absente`, `ia_echec`, `delai` ;
`verser` et `contexte_vu` rendent `restauration` pendant une restauration, comme les autres écritures.

## 1. Notes dans les lectures (lot 1)

`faits.notes_7j` dans `sport_du_jour`, `forme` et `brief` : les notes de Monsieur (`noteLog`) des 7
derniers jours, aujourd'hui compris, de la plus ancienne à la plus récente. Liste vide si aucune.
```json
"notes_7j": [
  { "date": "2026-11-25", "texte": "Deux verres hier soir." },
  { "date": "2026-11-28", "texte": "Mal dormi, le genou tire un peu." }
]
```
- 400 caractères au plus par note (coupée avec « … »), 1 500 au total : au-delà, les plus anciennes
  tombent. Le sujet `jour` donne toujours la note entière (`faits.note`, inchangé).
- `periode` : chaque ligne passée ou d'aujourd'hui gagne `note` (200 caractères au plus, « … »), absente
  s'il n'y en a pas. Jamais sur un jour futur.
- `regles` de `sport_du_jour`, `forme`, `brief`, `jour` et `periode` gagnent la règle « NOTES : … tenez-en
  compte activement dans le conseil, surtout pour la séance et la forme ; ne les relisez pas mot pour
  mot sans qu'il le demande ». Les autres sujets gardent exactement leurs règles.

## 2. Lire le contexte et le carnet (lot 2, lot 4)

`lire { sujet: "contexte" }` → `{ date, regles, faits, manque: [] }` (+ `contexte_a_revoir` s'il y a lieu) :
```json
{
  "texte": "Recomposition depuis le 02/10/2026…\n\nEscalade : pas de jour attitré. …",
  "caracteres": 875,
  "limite": 1500,
  "phrases": ["Recomposition depuis le 02/10/2026, sans poids cible.", "Escalade : pas de jour attitré.", "…"],
  "modifie_le": "2026-11-28 21:05",
  "revu_le": "2026-11-28 21:05"
}
```
- `texte` : exactement le texte qui part dans les règles du coach (`CONTEXTE DU COACH`). Jamais amorcé :
  le texte d'origine de PROTOCOLE.
- `phrases` : ce que `modifier_contexte` sait désigner (coupure aux fins de ligne et à « . ! ? … » suivi
  d'une majuscule).
- `modifie_le` : dernière modification du texte (à la voix ou à la main dans les Réglages), `null` si
  elle date d'avant ce suivi (cas de Yoann à l'installation). `revu_le` : dernière revue = la plus récente
  entre une modification et un « non » (`contexte_vu`) ; `null` si jamais.

`lire { sujet: "carnet" }` → `faits` :
```json
{ "texte": "Genou 2/10 stable, HSR semaine 6…", "caracteres": 870, "derniers_versements": ["2026-11-26", "2026-11-27"] }
```
`derniers_versements` : les 7 derniers jours versés par `verser` (date des échanges, pas du versement).

Ces deux sujets gagnent la règle « CONTEXTE ET CARNET : résumez en deux ou trois phrases ; le texte
entier seulement si Monsieur le demande … le carnet ne se modifie pas à la voix ».

## 3. Modifier le contexte : `agir { action: "modifier_contexte" }` (lot 2)

Même mécanique que les autres actions : relecture (`verifier: true`) → jeton → écriture
(`verifier: false`, même `parametres`, même `jeton`, 3 minutes, une fois).

`parametres` (un seul `mode`) :
| mode | champs | effet |
|---|---|---|
| `ajouter` | `phrase` | ajoutée en fin de texte, sur un nouveau paragraphe |
| `retirer` | `phrase` | la phrase désignée est retirée (espaces et lignes vides nettoyés) |
| `remplacer` | `ancienne`, `nouvelle` | la phrase désignée est remplacée |
| `reecrire` | `texte` | tout le texte remplacé (non vide) |

Désigner une phrase (`retirer`, `remplacer`) : comparaison sans casse, apostrophes et guillemets
typographiques ni ponctuation finale ; d'abord la phrase égale, sinon la **seule** phrase qui contient
le texte donné (12 caractères au moins). Le plus sûr : reprendre une entrée de `faits.phrases`.

Relecture réussie :
```json
{ "ok": true, "resume": "Retirer du contexte du coach : « Escalade : pas de jour attitré. »",
  "avant": "Escalade : pas de jour attitré.", "apres": null, "jeton": "k3j2a9" }
```
- `avant` / `apres` : la phrase avant et après (`null` pour un ajout ou un retrait) ; pour `reecrire`,
  le texte entier avant et après. `resume` est la phrase à relire à Monsieur (pour `reecrire` elle
  contient le nouveau texte entier : le relire, ou le résumer puis le lire sur demande).
- Refus : `{ "ok": false, "raison": "…", "choix": ["phrase 1", "…"] }`. `choix` (phrase introuvable ou
  plusieurs phrases possibles) : les phrases candidates. Autres refus : phrase vide, doublon
  (`ajouter`), rien ne change, mode inconnu, **limite** dépassée.
- **Limite : 1 500 caractères** pour le contexte entier. Refusé si le nouveau texte dépasse 1 500 en
  grandissant (`raison` donne la longueur) ; un texte déjà trop long peut toujours raccourcir.

Écriture : `{ "fait": true, "resume": "Contexte du coach mis à jour, Monsieur." }`. Refus
`{ "fait": false, "raison": … }` si le jeton manque ou ne correspond pas, ou si **le texte du contexte a
changé depuis la relecture** (autre modification, Réglages) : relire à Monsieur la nouvelle `raison`.
L'écriture date la modification et note la revue : `contexte_a_revoir` disparaît des lectures suivantes.

## 4. Signal « contexte à revoir » (scénarios 2 et 3)

Dans une réponse `lire` (tous les sujets sauf `seance`) **dont la question porte `"revue": true`**, au
même niveau que `date`, `regles`, `faits`, `manque`, **seulement** quand il y a lieu (sinon la clé est
absente). Sur demande : le JEFFREY d'aujourd'hui, qui ne connaît ni `modifier_contexte` ni `contexte_vu`,
ne reçoit ni le signal ni sa règle ; le nouveau JEFFREY envoie `revue: true` à **chaque** lecture, sans
condition. **Pendant une séance en cours, PROTOCOLE n'envoie ni le signal ni sa règle, même avec
`revue: true`** (scénario 8 : PROTOCOLE sait qu'une séance est ouverte, JEFFREY non ; séance en cours =
brouillon de séance ouvert dans PROTOCOLE, à la voix ou à l'écran). Exemple de question :
`{ "sujet": "brief", "revue": true }`.
```json
"contexte_a_revoir": {
  "empreinte": "1x8k2fq",
  "modifie_le": "2026-10-01 08:00",
  "revu_le": "2026-10-01 08:00",
  "raisons": ["changements", "30_jours"],
  "changements": [
    { "quoi": "phase", "phrase": "Phase : Sèche → Recomposition" },
    { "quoi": "palier", "date": "2026-11-21", "phrase": "Palier du samedi appliqué le 2026-11-21 : 2700 kcal → 2800 kcal" },
    { "quoi": "cibles", "phrase": "Cibles du jour : 2700 kcal → 2800 kcal, G 205 → 230 g" },
    { "quoi": "basket", "phrase": "Jours de basket : mercredi, vendredi → mercredi, jeudi" }
  ],
  "phrase": "Le contexte du coach n'a pas été revu depuis 58 jours (2026-10-01), et 4 changements dans PROTOCOLE depuis."
}
```
- `raisons` : `jamais_date` (aucune revue notée depuis la mise en place du suivi : c'est l'état de Yoann
  à l'installation de la v3.192.0), `changements`, `30_jours` (dernière revue il y a 30 jours ou plus).
- `changements` : ce qui a changé dans PROTOCOLE depuis la dernière revue, à la main ou tout seul.
  `quoi` ∈ `phase`, `palier` (palier du samedi appliqué, daté), `cibles` (changées à la main, datées ;
  ou détail des macros et de l'eau), `objectif` (poids cible, fenêtre d'objectif), `basket` (jours de la
  semaine, matchs ajoutés ou retirés), `programme` (programme d'entraînement de l'application : planning
  de la semaine ou contenu des séances, qui ne change qu'avec une nouvelle version de l'app ; la semaine
  HSR n'en fait pas partie). Un changement défait (cibles remontées puis redescendues) ne compte plus.
- `phrase` : une phrase courte ; la liste est dans `changements` (pas de doublon).
- `regles` gagne alors la règle « CONTEXTE À REVOIR : … proposez au plus une fois par conversation, en
  une phrase, la correction du contexte (action modifier_contexte, un seul « oui ») ; jamais pendant une
  séance en cours. Après un « non » : opération contexte_vu avec son « empreinte » ».
- Le signal s'éteint après `modifier_contexte` écrit, une modification à la main dans les Réglages, ou
  `contexte_vu`. Il revient au changement suivant, ou 30 jours après la dernière revue.

## 5. Le « non » : opération `contexte_vu`

Question : `{ "empreinte": "1x8k2fq" }` (celle du `contexte_a_revoir` entendu par Monsieur).
- `{ "fait": true, "resume": "C'est noté : le contexte du coach reste tel quel." }` : le signal s'éteint,
  les 30 jours repartent ; le texte et `modifie_le` ne bougent pas.
- `{ "fait": false, "code": "empreinte_perimee", "raison": "…" }` : PROTOCOLE a changé depuis la lecture ;
  ce « non » ne couvre pas le nouveau changement (relire, proposer à nouveau si besoin).
- `{ "fait": false, "code": "rien_a_revoir", "raison": "…" }` : plus rien à revoir (déjà mis à jour).
- Pas de jeton : c'est la réponse de Monsieur elle-même. 20 s. Écriture : `restauration` possible.

## 6. Carnet alimenté par JEFFREY : opération `verser` (lot 4, voie A ; scénario 6)

Question : `{ "date": "2026-11-27", "echanges": "08:12 Monsieur : …\n08:12 Jeffrey : …" }`.
- `date` : le jour des échanges, AAAA-MM-JJ, l'un des 7 derniers jours (aujourd'hui compris).
- `echanges` : texte libre, **6 000 caractères au plus** (la limite de la mémoire de la veille de
  PROTOCOLE). JEFFREY choisit ce qui part : seulement les échanges sport et santé, jamais de messages
  WhatsApp ou SMS, mails, notifications ni agenda (décision du cadrage, §4 lot 4).
- PROTOCOLE fait réécrire le carnet par son IA (configuration des Réglages, réflexion réduite, un appel)
  avec les mêmes faits que la conversation de Jeffrey dans PROTOCOLE, le carnet actuel, ces échanges et
  les `changements` du signal s'il y en a (le carnet note les changements faits dans PROTOCOLE). Le
  carnet garde sa taille habituelle (environ 900 caractères demandés, 1 800 au plus).
- Les échanges **ne sont pas écrits** dans la conversation de PROTOCOLE : elle s'affiche dans l'onglet
  Jeffrey de l'app, et elle serait versée une seconde fois au carnet le lendemain.

Réponses :
```json
{ "fait": true, "date": "2026-11-27", "carnet": "Genou 3/10 après basket…", "caracteres": 612 }
```
Refus sans appel à l'IA, `{ "fait": false, "code", "raison" }` :
| code | quand |
|---|---|
| `date_invalide` | format, date impossible, futur, plus de 7 jours |
| `deja_verse` | cette date a déjà été versée (une fois par date) |
| `trop_ancien` | une date plus récente a déjà été versée (le carnet ne recule pas) |
| `texte_vide` | `echanges` absent ou vide |
| `texte_trop_long` | plus de 6 000 caractères |

Erreurs du pont : `ia_absente` (pas de configuration IA dans PROTOCOLE), `ia_echec` (appel raté ou
réponse vide : carnet et marqueur intacts, un nouvel essai est permis), `delai` (90 s),
`restauration`, `occupe`.

**Quand l'envoyer** : une fois par jour, les échanges de la veille, **après** avoir répondu à Monsieur
(jamais avant) : le service ne traite qu'une requête à la fois, et `verser` peut durer jusqu'à 90 s ;
une lecture demandée pendant ce temps rend `occupe`. Un coût : un appel à l'IA de PROTOCOLE par jour.

## 7. Après une écriture

`modifier_contexte`, `contexte_vu` et `verser` changent ce que les lectures rendent (`regles`,
`contexte_a_revoir`, `carnet`) : oublier les lectures gardées (`ProtocoleRecall`) après chacune, comme
après les autres écritures.

## 8. Taille (mesurée le 28/11/2026, données fictives)

Le jeu de données fictif n'a ni séances, ni énergie, ni recommandeur : les tailles absolues sont plus
basses que les vraies (un `brief` réel du serveur de développement : 8 119 caractères avec une note et
le signal) ; les écarts (+) sont justes.

| Lecture | sans notes ni signal | 7 notes courtes + signal à 4 changements |
|---|---|---|
| `sport_du_jour` | 5 011 | 6 880 (+1 869) |
| `forme` | 5 202 | 7 071 (+1 869) |
| `brief` | 6 116 | 7 985 (+1 869) |
| `macros` | 5 549 | 6 628 (+1 079, signal seul) |
| `periode` (30 j) | 9 842 | 11 551 (+1 709) |

Le signal (≈ 650 caractères, ≈ 1 080 avec sa règle) n'est présent que s'il y a lieu ; les notes ≈ 790
pour 7 notes (1 500 + règle au pire). Le contexte lui-même est plafonné à 1 500 dans les règles.
À surveiller côté JEFFREY : deux lectures gardées avec signal approchent les 16 000 caractères ; le
signal et les règles étant les mêmes dans chaque lecture, n'en garder qu'un exemplaire.

## Côté JEFFREY (à faire dans sa session)
- Catalogue (`core/ProtocoleAction.kt`) : `modifier_contexte` et ses quatre modes ; relire `resume`,
  puis écrire après « oui ». Désigner une phrase en reprenant `faits.phrases` de `lire contexte`.
- `protocole_lire` : sujets `contexte` et `carnet` ; la description de l'outil dit que les notes de
  Monsieur comptent dans le conseil (scénario 1) ; « Qu'est-ce que le coach sait de mes objectifs ? »
  (scénario 4) et « Lis-moi le carnet du coach » (scénario 7) : résumé, texte entier sur demande.
- `protocole_lire` : ajouter `"revue": true` à chaque question, sans condition (pendant une séance en
  cours, PROTOCOLE ne renvoie pas le signal).
- Proposition proactive (scénarios 2, 3, 8) : `contexte_a_revoir` présent → proposer en une phrase la
  correction (au plus une fois par conversation, jamais pendant une séance en cours) ; « oui » →
  `modifier_contexte` ; « non » → `contexte_vu` avec l'`empreinte` ; ne pas reproposer dans la
  conversation.
- Envoi quotidien vers le carnet (scénario 6) : choisir les échanges de la veille dont la réponse a lu
  ou écrit dans PROTOCOLE, sans messages, mails, notifications ni agenda ; 6 000 caractères au plus ;
  `verser` après la réponse à Monsieur ; `deja_verse` = rien à faire ; `ia_echec`/`delai`/`occupe` =
  réessayer plus tard dans la journée.
- Oublier les lectures gardées après `modifier_contexte`, `contexte_vu` et `verser`.

## Restauration d'une sauvegarde
`coachProfileAt` et `coachProfileBase` sont sauvegardés avec le texte. Une sauvegarde plus ancienne
(sans ces deux clés) remet le texte et les repasse à « jamais revu » : le signal reprend (`jamais_date`).

## Ordre d'installation
Sans ordre imposé : PROTOCOLE d'abord ne change rien pour le JEFFREY actuel (notes en plus, aucun
signal tant que `revue: true` n'est pas envoyé) ; JEFFREY d'abord reçoit `inconnu` aux nouveaux sujets
et opérations tant que PROTOCOLE n'est pas à jour (voir `capacites` de `version`).

## Validation
- Tests (`npm test`) et tests unitaires Android passés ; opérations exécutées pour de vrai sur le
  serveur de développement (données fictives) : `version`, `lire` `brief` avec et sans `revue`,
  `contexte`, `carnet`, `modifier_contexte` (relecture, écriture, jeton rejoué refusé, texte changé
  entre-temps refusé, phrase introuvable avec `choix`), `contexte_vu` (empreinte périmée, bonne,
  rien à revoir), `verser` sans IA (`ia_absente`), date future, texte vide ; modification du contexte
  à la main dans les Réglages datée, sortie du champ sans changement non datée.
- Pas encore essayé : un vrai `verser` avec l'IA, la page sans écran du téléphone, et rien sur le
  téléphone (pas installé, rien commité).
