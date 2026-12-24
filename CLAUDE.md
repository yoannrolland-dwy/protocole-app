# PROTOCOLE — Contexte projet (pour Claude Code)

Ce fichier est lu à chaque session : il ne garde que ce qui sert tout le temps.
Le reste est rangé, voir « Où trouver le reste » en bas.

## État courant (14/11/2026) : à lire en premier dans une session neuve

À tenir à jour à chaque installation.
- **Installé sur le S25** : v3.227.0, commit `f6406b6`, le 24/12/2026 à 13 h 26 (médecin, urgences et 15 seulement à 9 ou 10
  sur 10, genou compris). Avant : v3.226.0, commit `d73a8ec`, le 24/12/2026 à 12 h 41 (les quatre douleurs avec JEFFREY : noter,
  corriger, lire, alerter ; partie JEFFREY installée le 24/12/2026 à 13 h 13, contrat `docs/suivi-jeffrey/2026-12-24-quatre-douleurs-voix.md`).
  Avant : v3.225.0, commit `55086e3`, le 24/12/2026 à 12 h 04 (grosses tuiles de retour sur le Bord,
  tous les repas sur une page, soins nommés sur le Bord). Avant : v3.224.0, commit `0ee05f0`, le 24/12/2026 à 11 h 53 (douleurs notées de 0 à 10, environ
  10 minutes de soin en fin de séance, Mobilité refaite). Avant : v3.223.0, commit `da20d82`, le 24/12/2026 à 11 h 41 (démonstrations 3D : plus de blocage à la
  première animation). Avant : v3.222.0, commit `063cbac`, le 24/12/2026 à 11 h 14 (démonstrations 3D : corps massif, haltères
  plus gros, tous les exercices, animation dans la séance). Avant : v3.221.0, commit `a820f14`, le 23/12/2026 à 19 h 15 (refonte, vague 2 : Bord, Nutrition,
  Corps et analyses refaits, séance un exercice à la fois). Avant : v3.220.0, commit `7e60a87`, le 23/12/2026 à 18 h 47 (refonte, vague 1 : quatre onglets,
  faces Agir / Analyser, carnet découpé, Réglages nettoyés ; plan dans `docs/refonte-ihm/plan-piste-b.md`). Avant : v3.219.0, commit `1f71d27`, le 23/12/2026 à 18 h 04 (douleurs du matin : dos,
  Achille, coude ; séances adaptées et Mobilité revue ; règles dans `docs/douleurs/`). Avant : v3.218.0, commit
  `7beda6b`, le 23/12/2026 à 17 h 43 (démonstrations 3D refaites :
  corps sculpté, muscles principaux et secondaires, machines redessinées). Avant : v3.217.0, commit `79d1429`,
  le 20/12/2026 à 18 h 56 (Jeffrey intégré retiré :
  conversation, voix, notification et brief de secours ; pont, signaux et copie du matin gardés). Avant :
  v3.216.0, commit `b71e784`, le 20/12/2026 à 18 h 08 (tendance d'un exercice :
  même type de séance, séries en commun ; 2 ou 3 séries ne faussent plus hausse / baisse). Avant : v3.215.0,
  commit `042f0ff`, le 16/12/2026 à 11 h 14 (Conso : texte du serveur
  hors couverture montré « Serveur · N requêtes observées », jour courant partiel). Avant : v3.214.0, commit
  `062db62`, le 16/12/2026 à 10 h 54 (Réglages › Conso lit le
  relevé du serveur LiteLLM avec un jeton de consultation saisi par Yoann ; couverture texte validée par
  Codex à partir du 15/12 ; inclut v3.211.0 à v3.213.0). Avant : v3.210.0, commit `1db6d4c`, le 14/12/2026
  à 19 h 14 (Réglages › Conso : consommation IA et services ; le compteur `aiUsage` démarre à cette
  installation). Avant : v3.209.0, commit `bca826a`, le 14/12/2026 à 17 h 10 (montre : calories du repas sous
  son nom, « Petit-déjeuner » sur une ligne). Avant : v3.208.0, commit `18d64c6`, le 14/12/2026 à 17 h 01 (montre : nom des repas en vert et
  en grand dans le Journal, appli de la montre inchangée). Avant : v3.207.0, commit `323910a`, le 14/12/2026 à 9 h 26 (soulevé de terre roumain toujours
  avant le squat dans Lower A, Lower C et Full Body). Avant : v3.206.0, commit `8b48e35`, le 12/12/2026 à 11 h 49 (hip thrust : versions poulie et
  disque dans « Remplacer », 80 kg la première fois). Avant : v3.205.0, commit `4d89f28`, le 11/12/2026 à 16 h 45 (proactivité de Jeffrey, lot 2 :
  signal de santé du genou au rouge et sujet de pont `rythme` ; partie JEFFREY à faire dans sa session, contrat
  `docs/suivi-jeffrey/2026-12-11-proactivite-sante-rythme.md`). Avant : v3.204.0, commit `3c937eb`, le 10/12/2026 à 12 h 57 (jamais deux séances du bas du
  corps deux jours de suite). Avant : v3.203.0, commit `7a3d99c`, le 10/12/2026 à 11 h 14 (repères de séries pour chaque
  muscle, semaine vue par JEFFREY). Avant : v3.202.0, commit `f67704c`, le 09/12/2026 à 17 h 37 (eau : bonus des jours de
  basket ramené à +0,5 L, cible 2,5 L). Avant : v3.201.0, commit `b1474d9`, le 09/12/2026 à 10 h 02 (étoiles de qualité du
  sommeil tirées du score façon Samsung). Avant : v3.200.0, commit `a9bd0f7`, le 08/12/2026 à 12 h 50 (escalade : un tirage
  ajouté à une séance Mobilité la bloque aussi). Avant : v3.199.0, commit `6536107`, le 07/12/2026 à 9 h 35 (scores de sommeil et d'énergie
  calés sur Samsung Health, fin de « short sleeper » ; APK construit depuis le commit local `fc4dabe`,
  même code, seuls des commentaires ont changé avant l'envoi). Avant : v3.198.0, commit `6e5c120`, le 06/12/2026 à 21 h 34 (recettes : macros aussi dans
  l'écran de quantité d'un ingrédient). Avant : v3.197.0, commit `5c7112e`, le 06/12/2026 à 21 h 25 (recettes : macros P, G, L,
  Fib de chaque ingrédient, sur la fiche et en modification). Avant : v3.196.0, commit `0089c86`, le 06/12/2026 à 10 h 37 (dips assis machine à la place
  de l'extension poulie dans Upper A, version disque en remplacement). Avant : v3.195.0, commit `da98ffa`, le
  30/11/2026 à 11 h 44 (Jeffrey : une réponse plus ancienne du jour n'est plus prise pour une erreur). Avant : v3.194.0, commit `6617763`, le 30/11/2026 à 10 h 20 (plus d'avertissement « pas un
  avis médical » envoyé aux modèles). Avant : v3.193.0, commit `1445884`, le 28/11/2026 à 23 h 03 (pont JEFFREY : jamais de
  signal « contexte à revoir » pendant une séance). Avant : v3.192.0, commit `5934517`, le 28/11/2026 à 22 h 23 (pont JEFFREY : notes,
  contexte permanent et carnet de bord du coach ; partie JEFFREY à faire dans sa session, contrat
  `docs/suivi-jeffrey/2026-11-28-pont-contexte-carnet.md`). Avant : v3.191.0, commit `ec448c2`, le 28/11/2026 à 18 h 23 (pont JEFFREY : pas du
  jour relus dans Health Connect avant la réponse, sans écrire `stepsLog`). Avant : v3.190.0, commit `9074b1f`, le 27/11/2026 à 9 h 51 (démonstration 3D du
  rowing machine à disques, assis avec plastron). Avant : v3.189.0, commit `8954775`, le 27/11/2026 à 9 h 41 (démonstration 3D des
  machines à abducteurs). Avant : v3.188.0, commit `da1b7d1`, le 27/11/2026 à 9 h 30 (machines à abducteurs,
  poulie et disque, dans « Ajouter un exercice »). Avant : v3.187.0, commit `da43076`, le 26/11/2026 à 23 h 34 (recettes : une valeur
  manquante compte pour 0, total signalé « +? » ; 5 recettes recalculées dans les données). Avant : v3.186.0, commit `cc5e11e`, le 26/11/2026 à 23 h 28 (recette sans macros : fiche
  Open Food Facts vide lue comme inconnue, ingrédient incomplet nommé ; Honey Cornbread corrigé dans les
  données). Avant : v3.185.0, commit `dc5ba7a`, le 26/11/2026 à 19 h 57 (alcool d'une boisson sur
  la ligne du Journal, degré lu au scan et en photo ; table CIQUAL avec alcool pas encore reconstruite,
  site ANSES en maintenance). Avant : v3.184.0, commit `af08435`, le 26/11/2026 à 18 h 52 (recettes : scan d'un
  ingrédient, favoris et habituels en deux listes, description). Avant : v3.183.0, commit `a005207`, le 25/11/2026 à 10 h 39 (modifier à la voix, lot 4 :
  séances passées ; les quatre lots du cadrage sont faits). Avant : v3.182.0, commit `842f7d9`, le 25/11/2026 à 10 h 31 (modifier à la voix, lots 2 et 3 :
  un aliment, les mesures d'un jour, sur 7 jours). Avant : v3.181.0, commit `19411fc`, le 25/11/2026 à 10 h 18 (modifier à la voix, lot 1 :
  heure de début et séries de la séance en cours, relues avec l'avant et l'après ; contrat
  `docs/suivi-jeffrey/2026-11-25-modifier-seance.md`). Avant : v3.180.0, commit `718c3c8`, le 24/11/2026 à 11 h 48 (séance Mobilité
  simplifiée : ni reps en réserve, ni records, ni JEFFREY au cochage, poids sur 4 exercices ; v3.179.0 :
  horaires des repas du Coach ; v3.178.0 : pont JEFFREY, repas détaillés, sujets `jour` et `periode`).
- **Installé sur la montre (Galaxy Watch 7, SM-L310, Wear OS 6)** : appli `wear` v3.174.0, commit
  `8dbd7bb`, le 17/11/2026 à 18 h 33, sans fil (`release.mjs install-montre`) ; inchangée en v3.177.0
  (même empreinte), elle reçoit le nouveau texte du palier par l'instantané. `adb` doit être démarré
  depuis le Terminal de macOS : lancé depuis l'app Claude, macOS lui bloque le réseau local.
- **Git** : v3.227.0 commitée et poussée sur `dev` (`f6406b6`) le 24/12/2026 et installée. `main` aligné
  sur `dev` le 20/12/2026 (`18f9860`, v3.217.0), à la demande de Yoann ; il ne déclenche plus rien et n'est mis à
  jour que sur sa demande.
- **Repères de retour arrière** (étiquettes poussées) : `avant-refonte`, `rawcare-final`,
  `avant-campagne-audit`, `apres-lot1-audit`, `apres-lot2-audit`, `avant-jetons-gestes`,
  `avant-piste-b` (v3.219.0) ; locale, pas poussée : `avant-vague-2` (v3.220.0). APK
  précédents : `~/Documents/protocole-sauvegardes/` (hors Git).
- **Tests** : 651 (`npm test`), plus les tests unitaires Android lancés par `release.mjs build`.
- **Chantiers** : tous ceux de `ROADMAP.md` sont livrés (V, R, S, T, U, J). La campagne d'audit du
  10/11/2026 est faite (lots 1 à 3). Ce qui reste ouvert est dans « Reportés à la fin de la
  campagne » (`docs/journal/2026-11.md`).
- **Chantier en cours : démonstrations 3D** : corps massif et animation dans la séance en v3.222.0, première animation
  sans blocage en v3.223.0 (sections du 24/12/2026 de `docs/journal/2026-12.md`) ; sources des gestes dans `docs/demos-3d/`. Tous les exercices de l'app en ont une. Reste :
  l'avis de Yoann après une vraie séance, et mesurer la batterie sur le S25 avec son accord (fluidité mesurée, bonne).
- **Chantier en cours : montre** (sections du 17/11/2026 de `docs/journal/2026-11.md`) : Bord, Journal et
  Dépense en lecture seule sur la Galaxy Watch 7 (module `android/wear`), en appli et en trois cartes
  à côté du cadran. Installé et vérifié par captures. Reste : l'avis de Yoann au poignet, et la
  relecture des pas des 30 min, pas encore observée.
- **Côté appli JEFFREY** (dépôt `jeffrey-app`, dont le journal fait foi) : récepteur du signal de
  record installé et validé en réel le 13/11/2026 ; fin d'exercice et compte rendu (v3.172.0) : contrat
  `docs/suivi-jeffrey/2026-11-17-fin-exercice-compte-rendu.md`, partie JEFFREY à coder ; jeton des gestes de séance installé le
  12/11/2026, pas encore validé sur le téléphone ; affichage en clair du code `restauration` :
  état à confirmer. Notes : `docs/suivi-jeffrey/`.
- **Jamais essayé sur le téléphone** : voir les lignes « Pas vérifié » et « Pas essayé » des
  sections de `docs/journal/2026-11.md` (restauration réelle, gestes avec jeton, vraie photo de plat avec
  son détail, record coché casque branché, une vraie séance Mobilité refaite,
  une vraie séance avec soins, un vrai bilan des douleurs noté sur 10 suivi du brief,
  l'alarme à 9 ou 10 dite par JEFFREY).
- **Plusieurs sessions peuvent travailler dans ce dossier en même temps** (celle du pont JEFFREY
  surtout) : relancer `git status` avant de toucher à la version, à ce fichier, et avant chaque
  commit ; commiter par chemins explicites, jamais tout le dossier.

## Qui je suis (Yoann)

43 ans, athlète (musculation / basket / escalade), en recomposition corporelle depuis le
02/10/2026, sans poids cible.
Novice en développement — je suis les instructions étape par étape, je
n'écris pas de code moi-même. J'aime être challengé et qu'on me pose des
questions avant de coder si ma demande est ambiguë, plutôt qu'on suppose.

**Deux tendinopathies actives** (contraintes de correction, pas des détails
cosmétiques) :
- Tendon quadricipital : protocole HSR (Heavy Slow Resistance), tempo 6 s,
  amplitude 10-60°, règle de Silbernagel (douleur ≤ 3-5/10 acceptable
  seulement si retour à la douleur de base sous 24 h).
- Tendon distal du biceps : prises neutres/pronation privilégiées, prise
  supination limitée (chin-ups). L'escalade compte comme charge de tirage
  significative pour le coude.

**Sommeil (règle du 07/12/2026, qui remplace « short sleeper »)** : Yoann a abandonné la
règle « short sleeper » pour privilégier le sommeil et la récupération. Une **mauvaise nuit**
= moins de 6 h de sommeil réel OU qualité 2/4 ou moins (`isPoorNight`, `energy.js`) ; le
recommandeur, le Coach et JEFFREY suivent cette règle. Scores de sommeil et d'énergie calqués
sur Samsung Health (section du 07/12/2026 de `docs/journal/2026-12.md`).

**Un trait physiologique à ne jamais traiter comme une anomalie** (précisé le 13-17/08/2026,
après que l'app l'ait signalé à tort) :
- **Athlète, pas pratiquant occasionnel** : ma normale va jusqu'à **2 séances
  par jour** (soit 4-6 sur 3 jours), et m'entraîner 5 jours d'affilée n'a rien
  d'un excès. Les seuils de "charge élevée" du recommandeur sont calibrés
  là-dessus (voir le chantier du 17/08/2026) — ne pas les rabaisser vers des
  valeurs de sportif lambda.

## Ce qu'est l'app

**PROTOCOLE** : app personnelle de suivi sport/nutrition/récupération. Un
seul utilisateur (moi), pas de compte, pas de backend — toutes les données
vivent dans le `localStorage`, sur mon téléphone (Samsung S25).

**Une seule cible utilisée : l'app Android native** (le build web, une PWA, existe toujours
dans le code car l'app native est construite par Vite, mais il n'est plus publié nulle part
depuis le 06/08/2026) :
- **App Android native** (dossier `android/`, appId
  `com.yoannrolland.protocole`) : installée à la main sur le téléphone via
  USB/adb (pas de store, pas de mise à jour automatique). C'est la seule
  des deux à avoir accès à Health Connect (pas, sommeil, macros, eau
  automatiques — voir `.claude/rules/health-connect.md`).

### Stack technique (versions figées au dernier build réussi — ne pas
changer sans raison explicite, et surtout ne pas "corriger" vers des
versions plus anciennes que Claude connaîtrait mieux par défaut) :
- React 19.2.7
- Vite 8.1.5
- Tailwind CSS v4.3.3 (via `@tailwindcss/vite`, PAS de `tailwind.config.js`,
  juste `@import "tailwindcss";` dans `index.css`)
- recharts 3.10.0 (graphiques)
- lucide-react 1.25.0 (icônes)
- vite-plugin-pwa 1.3.0 (manifeste + service worker)
- @capacitor/core, @capacitor/android 8.5.1 (depuis le 11/11/2026, avis de sécurité),
  @capacitor/app 8.1.x, @capacitor/haptics 8.0.x (app native)
- @capgo/capacitor-health 8.10.0 (lecture Health Connect : pas, sommeil,
  énergie, hydratation — PAS le détail des macros, voir `.claude/rules/health-connect.md`)
- @capacitor-mlkit/barcode-scanning 8.1.0 (scan code-barres, module Nutrition M3,
  natif seulement)
- @fontsource/instrument-sans 5.3.0 et @fontsource/jetbrains-mono 5.3.0 (polices du
  design system v2, embarquées pour le hors-ligne)

## Règles absolues à ne jamais casser

1. **Ne jamais changer les clés localStorage** (`weightLog`, `sleepLog`,
   `trainingLog`, `kneeLog`, `elbowLog`, `rhrLog`, `napLog`, `macroLog`, `noteLog`, `stepsLog`, `targets`,
   `phase`, `hsrWeek`, `climbScheme`, `basketSchedule`, `apiKey`, `model`, `coachProfile`,
   `coachJournal`, `foodLog`, `foodPins`, `foodMuted`, `foodPortions`, `foodRecipes`,
   `foodOverrides`, `foodMealPins`, `foodMealMuted`, `targetHistory`, `palierWeekly`, `aiProvider`, `litellmUrl`, `litellmKey`,
   `litellmModel`, `aiSpend`, `jeffreyLog`, `jeffreyPersona`, `jeffreyVoice`, `voiceKey`, `backupUrl`,
   `backupKey`, `coachProfileAt`, `coachProfileBase` —
   préfixées `protocole:` dans `store.js`)
   sans écrire une migration. Casser une clé = perdre l'historique de
   l'utilisateur, ce qui est la pire chose possible ici.
   **Toute nouvelle clé doit être ajoutée à `DATA_KEYS` dans `store.js`**,
   sinon elle est absente de l'export JSON et silencieusement perdue à la
   prochaine restauration. **Deux exceptions volontaires**, à ne pas « corriger » :
   `lastAutoBackupDate` et `lastCloudBackup` sont des marqueurs de sauvegarde —
   les restaurer ferait croire à l'app qu'une sauvegarde vient d'avoir lieu.
   `foodPins` et `foodMuted` sont dans le même cas depuis le 04/11/2026 (remplacés par
   `foodMealPins`/`foodMealMuted`, plus lus, gardés dans `DATA_KEYS`).
   `elbowLog` est un troisième cas particulier depuis le 05/09/2026 : le coude a été
   retiré (plus aucun code ne le lit/l'écrit, voir `docs/journal/2026-09.md`), la clé reste dans
   `DATA_KEYS` uniquement pour ne pas perdre l'historique déjà exporté.
   `trainingDraft` (19/09/2026, brouillon auto-sauvegardé du carnet en cours — voir
   chantier dédié dans `docs/journal/2026-09.md`) est une quatrième exception volontaire : état éphémère lié à
   l'appareil au moment présent, pas une donnée à restaurer sur un autre appareil ou à une
   autre date — ne jamais l'ajouter à `DATA_KEYS`.
   **Autres clés volontairement hors `DATA_KEYS`, à ne jamais y ajouter** : les clés secrètes
   `apiKey`, `litellmKey`, `voiceKey`, `backupKey` (jamais dans un export) ; `serverBackup` (marqueur
   de la dernière copie serveur, même raison que `lastCloudBackup`) ; les marqueurs du jour de Jeffrey
   `jeffreyMemoryDate` et `jeffreyBrief` (les restaurer ferait sauter un brief ou une mise en
   mémoire) ; `restoreLock` (gel de 15 s après une restauration, 11/11/2026) ; `jeffreyAgir` (jetons de relecture du pont, valables 3 minutes) ; `jeffreyVerse` (jours déjà versés
   au carnet par JEFFREY, 28/11/2026, même raison que `jeffreyMemoryDate`) ; `jeffreyStart` (séance à
   ouvrir demandée par JEFFREY, valable 10 minutes) ; `usageKey` (jeton de consultation du relevé de consommation, secret, 16/12/2026) ; `usageServer` (dernier relevé du serveur gardé, cache relu sur le serveur, même raison que `serverBackup`) ; `lastPosition` (position du téléphone, propre à l'appareil). `climbScheme` reste
   dans `DATA_KEYS` mais n'est plus lu depuis le 08/10/2026 (même cas qu'`elbowLog`).
2. **Toujours vérifier que le build passe** (`npm run build --workspace=apps/perso`,
   toujours depuis la racine du monorepo : contrôle rapide seulement ; avant une installation, la
   seule commande est `release.mjs build`) **et que `npm test` est vert** avant de considérer une
   modification terminée. Depuis le chantier T1 (04/10/2026), un hook pre-commit lance
   `npm test` et bloque le commit s'il échoue — ne jamais le contourner ; si une capture
   datée (`packages/core/test/snapshots/`) diffère, c'est soit une régression à corriger,
   soit un changement voulu à acter avec `UPDATE_SNAPSHOTS=1 npm test` (et à expliquer dans
   le commit).
3. **Bumper `APP_VERSION`** (dans `apps/perso/src/version.js` depuis U0, 25/10/2026) et `"version"` (dans
   `apps/perso/package.json`) à chaque changement livré.
4. **Pas de déploiement web** : depuis le 02/11/2026, plus aucun site n'est publié (la PWA perso
   depuis le 06/08/2026, la version publique RawCare arrêtée le 02/11/2026). Ne pas en recréer
   sans demande explicite de Yoann ; l'app se met à jour par installation USB seulement.
5. Avant de simplifier une règle métier (Silbernagel, table HSR, logique
   du recommandeur, contrat du Coach IA), demander confirmation — ce sont
   des décisions prises après plusieurs itérations, pas des choix
   arbitraires.
6. **Pas d'import "coller depuis MyFitnessPal"** ni d'automatisation par
   demi-mesure des macros — proposé puis explicitement refusé. La seule
   voie validée est la synchro Health Connect complète (voir section
   dédiée), **désormais en place et fonctionnelle**. Ne pas resimplifier
   vers un import partiel (ex. calories seules sans le détail macro).

## Workflow Git (depuis le 02/11/2026)

- Dépôt GitHub : `yoannrolland-dwy/protocole-app`. Dossier local :
  `/Users/yrolland/Documents/GitHub/protocole-app`.
- **Plus aucun déploiement web** : la PWA d'`apps/perso` n'est plus publiée depuis le 06/08/2026,
  et le site Netlify de la version publique a été arrêté le 02/11/2026. L'app ne se met à jour
  que par installation USB (section suivante). `git push` ne fait que sauvegarder le code.
- **`dev`** = branche de travail, où l'on pousse. **`main`** = mise à jour seulement sur demande
  explicite de Yoann (ça ne déclenche plus rien, mais on garde l'habitude d'une branche stable).
- On demande toujours avant de committer, et avant de pousser.
- Les données de Yoann ne sont jamais dans Git : sauvegarde automatique sur son serveur Oracle
  (trois fois par jour, voir la section du 02/11/2026) et sauvegarde manuelle en secours
  (Réglages › Sauvegarder hors du téléphone).

## Mise à jour de l'app Android native

`git push` ne met rien à jour sur le téléphone. Une seule procédure, après le commit, depuis la
racine du dépôt : `node apps/perso/scripts/release.mjs build`, puis
`node apps/perso/scripts/release.mjs install`. Détail, refus et sauvegardes d'avant installation :
skill `installer-android` (`.claude/skills/installer-android/SKILL.md`), à lire avant de lancer.

## Comment je veux qu'on travaille

- Explique en une phrase ce qui change et pourquoi avant de coder.
- Une chose à la fois si la demande est ambiguë — pose une question plutôt
  que de supposer.
- Challenge-moi si tu vois un meilleur choix technique ou si ma demande
  contredit une règle déjà établie ci-dessus.
- Réponses concises adaptées à un usage mobile quand c'est pertinent
  (l'app elle-même est consultée sur téléphone), mais dans Claude Code la
  priorité reste la clarté du diff/des changements.
- Toujours en français.

## Où trouver le reste

| Besoin | Où |
|---|---|
| Ce qui a été livré, et pourquoi (sections datées) | `docs/journal/INDEX.md`, puis `docs/journal/2026-MM.md` |
| Jeffrey dans PROTOCOLE, pont vers l'appli JEFFREY | `docs/reference/jeffrey-etat.md`, `docs/suivi-jeffrey/` |
| Fonctionnalités en place (ne pas régresser sans le signaler) | `docs/reference/fonctionnalites.md` |
| Structure des fichiers | `docs/reference/structure-fichiers.md` |
| Coach IA, Health Connect, Nutrition, design system | `.claude/rules/` (chargées seules quand on ouvre ces fichiers) |
| Chantiers passés et leurs décisions | `ROADMAP.md` (tous livrés ; à lire seulement sur demande) |

## Tenir ce fichier court

- À chaque installation : mettre à jour « État courant » ici, et rien d'autre.
- Le livré se documente dans `docs/journal/2026-MM.md` (nouvelle section à la fin) avec une ligne
  dans `docs/journal/INDEX.md`, jamais dans ce fichier.
- Une règle qui ne vaut que pour certains fichiers va dans `.claude/rules/`, avec ses chemins.
