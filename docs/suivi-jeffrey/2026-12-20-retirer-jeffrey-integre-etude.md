# Retirer le Jeffrey intégré de PROTOCOLE ? Étude du 20/12/2026

Demande de Yoann : « vu que jeffrey est devenu global est-ce que ça ne serait pas mieux et plus propre de
supprimer la partie Jeffrey de protocole? […] j'ai l'impression que ce n'est plus utilisé ».

**Étude seulement : aucun code modifié, rien commité, dépôt `jeffrey-app` seulement lu.**
Base : `docs/reference/jeffrey-etat.md`, contrats de `docs/suivi-jeffrey/`, code de PROTOCOLE au commit
`b71e784` (v3.216.0), code et `CLAUDE.md` de `jeffrey-app` (dernier APK du 20/12/2026), cadrage
`jeffrey-app/docs/cadrage/ETAPE_G_PONT_PROTOCOLE.md`.

## En bref

- **Oui, en partie.** On peut retirer les écrans, la voix, la notification de conversation et le brief
  de PROTOCOLE.
- **Le pont et le moteur restent.** C'est ce que JEFFREY appelle : point, bilan, carnet de bord, actions,
  signaux. On ne peut donc pas tout supprimer : le « Jeffrey » de PROTOCOLE n'est pas un bloc séparé.
- **C'est ce que Yoann avait déjà décidé le 05/11/2026** (étape G5 du cadrage, §5.4) : « PROTOCOLE garde sa
  conversation écrite en secours ; plus de brief, de voix ni de notification de son côté ». G5 n'a jamais
  été faite.
- **Seule vraie question nouvelle** : garder ou non la conversation écrite de secours.
- **Mesure du 20/12** : aucun usage du Jeffrey intégré depuis le 14/12, et un seul message tapé depuis le
  20/11.
- **Décision de Yoann le 20/12** : tout retirer d'un coup, conversation écrite comprise. Les textes fixes
  « façon Jeffrey » restent (voir le §6).

## 1. Inventaire

Méthode : pour chaque fichier, on a regardé quelles pages l'utilisent. Un petit script, lancé une fois et
non commité, a suivi les imports depuis les trois pages d'entrée : `main.jsx` (l'appli), `briefPage.js`
(page sans écran : brief de secours, réponses depuis la notification, sauvegardes de 14 h et 23 h) et
`bridgePage.js` (le pont).

### Utilisé seulement par l'appli (les surfaces du Jeffrey intégré)

| Fichier | Lignes | Rôle |
|---|---|---|
| `screens/perf/JeffreyChat.jsx` | 353 | conversation, Analyse › Jeffrey |
| `screens/dashboard/JeffreyCard.jsx` | 52 | carte du Bord, « Le brief tout de suite » |
| `components/JeffreyBubble.jsx`, `JeffreyOverlay.jsx` | 45 | bulle et surimpression |
| `lib/voice.js` | 138 | voix Pocket TTS, cache audio |
| `lib/jeffreyHttp.js` | 43 | relais du flux pour l'appli (utilisé aussi par le brief d'App.jsx) |
| `SettingsPanel.jsx` (en partie) | — | Réglages › Jeffrey : personnalité, voix, interrupteur du brief |
| `App.jsx` (en partie, 71 mentions) | — | brief dans l'appli, bulle, relance de la voix |

Android, côté surfaces :
- `JeffreyVoice.kt` (516 lignes). Il contient la voix et la dictée, mais aussi l'objet `Headset`, dont les
  signaux et le bip de repos ont besoin : à sortir avant tout retrait.
- `JeffreyNotifReceiver.kt` (76) et `BriefService.kt` (96) : notification de conversation, et brief ou
  réponse avec priorité audio.
- `BriefAlarmReceiver.kt` (28) : ne fait plus que retirer un ancien réveil.
- **En partie seulement**, `BriefRunner.kt` (394) : il charge `brief.html` sans écran pour le brief et les
  réponses depuis la notification, **mais aussi pour les sauvegardes de 14 h et 23 h (`mode=backup`) et
  pour le contrôle de la minute (`mode=signal`)**.
- **En partie seulement**, `BriefPlugin.kt` (90) : notification et interrupteur, **mais aussi les cinq
  signaux vers JEFFREY** (`signalJeffrey`, `signalRecord`, `signalExercise`, `signalSession`,
  `signalSante`).

**À garder, malgré leur nom** :
- `RestAlarmReceiver.kt` joue le bip et la vibration de fin de repos ;
- `lib/restSpeech.js` est utilisé par le carnet (`MuscuLogger.jsx`) et par `sessionGestures.js`.

### Partagé : utilisé aussi par le pont (le moteur, à garder)

Utilisés par le pont (et pour la plupart par l'appli et la page sans écran) :
- `coach/jeffrey.js` (`JEFFREY_RULES`, `BRIEF_ORDER`, `allowedSessions`, `validateAction`, `jeffreyAsk`,
  mémoire) ;
- `coach/prompt.js`, `coach/claudeApi.js`, `coach/stream.js`, `coach/brief.js` (`briefMissing`,
  `briefAfterKnee`) ;
- `lib/jeffreyTurn.js` (un tour d'IA), `lib/coachInputs.js` (`makeCoach`), `lib/brief.js` (`loadData`,
  `aiFromSettings`) ;
- `lib/jeffreyNotify.js` (`applyActionStored` écrit les actions de `agir`) ;
- `lib/conversationStore.js`, `lib/ai.js`, `lib/aiUsage.js`, `lib/jeffrey.js` (phrases fixes `PHRASES`).

`speechText.js` n'est importé que par `voice.js` et `voiceConfig.js`. `voiceConfig.js`, lui, est importé
par `jeffreyNotify.js`, `lib/brief.js` et `briefPage.js`. Les deux deviendraient retirables une fois la voix
partie et ces imports nettoyés.

### Le pont (indispensable à JEFFREY)

`coach/bridge.js`, `bridgeActions.js`, `bridgeWeek.js`, `bridgeRhythm.js`, `bridgeHistory.js`,
`bridgeEdits.js`, `coachContext.js`, `santeSignal.js`, `session/voiceSession.js` ; `lib/bridge.js`,
`carnetVerse.js`, `coachContext.js`, `sessionGestures.js`, `agirTokens.js`, `bridgeRest.js`,
`recordSignal.js`, `santeSignal.js`, `pageHttp.js` ; `briefNative.js` (envoi des signaux) ;
`bridgePage.js` + `bridge.html`.

Côté écran : les phrases de fin d'exercice et le compte rendu de séance sont calculés dans le carnet
(`MuscuLogger.jsx` l. 188 et 247, `sessionReport`), puis envoyés par `briefNative.js`.

Côté Android :
- `bridge/JeffreyBridgeService.kt`, `JeffreySignal.kt` et `ExternalWrites.kt` ;
- les méthodes de signal de `BriefPlugin.kt` ;
- `JeffreyHttpPlugin.kt` (relais LiteLLM, sert aussi à la photo de plat et à la carte resto). Les contrats datés de `docs/suivi-jeffrey/`
(11/11, 12/11, 17/11, 23/11, 25/11, 28/11, 10/12, 11/12) décrivent tous ce pont.

## 2. Ce qui sert encore

### Ce que l'appli JEFFREY appelle vraiment (code de `jeffrey-app` lu le 20/12/2026)

- **Opérations du pont : toutes les sept.**
  - `version`, `lire` et `agir` ;
  - `analyse` (`ConversationModel.kt` l. 2902 : point et bilan, « PROTOCOLE's own analysis (Opus),
    spoken as is ») ;
  - `verser` (l. 615 : carnet de bord réécrit par l'IA de PROTOCOLE) ;
  - `contexte_vu` (l. 641) et `brief_fait` (`BriefSignal.kt`).
- **Sujets lus** :
  - par l'outil `protocole_lire` : `sport_du_jour`, `semaine`, `macros`, `forme`, `brief`, `seance`,
    `point`, `bilan`, `jour`, `periode`, `contexte` et `carnet` ;
  - par le guetteur de la proactivité : `rythme`.
- **Signaux reçus (manifeste de JEFFREY)** : `PROTOCOLE_BRIEF_READY`, `PROTOCOLE_RECORD`,
  `PROTOCOLE_EXERCICE` (fin d'exercice), `PROTOCOLE_SEANCE` (compte rendu) et `PROTOCOLE_SANTE`. Les
  phrases de fin d'exercice et de compte rendu sont dites telles quelles aux écouteurs
  (`ProtocoleAnnounce.kt`).
- **Usage réel côté JEFFREY** : son journal parle du brief du matin le 22/11 puis les 7, 8 et 10/12, et du
  point le 30/11. Le brief passe donc bien par JEFFREY. On ne sait pas s'il le fait chaque matin.
- **Non vérifié** : ce que devient le brief quand JEFFREY est en congé ou éteint, et si PROTOCOLE prend
  alors le relais.

**Conclusion (b) : tout le pont sert. Le moindre retrait casserait JEFFREY.**

### Deux pièges : du Jeffrey intégré que le pont utilise sans le dire

1. **Le point et le bilan dits par JEFFREY sont écrits par le Jeffrey intégré.**
   - `runAnalyse` (`lib/bridge.js` l. 96) lance un vrai tour de conversation de PROTOCOLE.
   - Ce tour reprend la même demande, la mémoire de la veille et la **personnalité `jeffreyPersona`**.
     Elle est passée par `makeCoach`, puis mise dans la demande par `buildJeffreyRequest`
     (`coach/jeffrey.js` l. 402, « PERSONNALITÉ (écrite par Monsieur…) »).
   - Il est rangé dans `jeffreyLog`, et le carnet de bord est mis à jour.
   - Retirer la personnalité ou `jeffreyLog` changerait le ton ou la mémoire du point que JEFFREY lit tel
     quel.
2. **La copie du matin sur le serveur est accrochée au brief.**
   - Dans `App.jsx` (l. 709 et 752) et `briefPage.js` (l. 94-112), elle part juste après le brief, qu'il
     soit dit par PROTOCOLE ou par JEFFREY (`jeffreyBackupDue`).
   - Les copies de 14 h et 23 h passent par `briefPage.js?mode=backup`.
   - Retirer le brief ou `briefPage.js` sans recâbler arrêterait des sauvegardes.
3. Moins grave :
   - l'interrupteur du brief (`jeffrey_brief`, `briefEnabled`) décide aussi de `brief_du_jour: "a_faire"`
     renvoyé à JEFFREY quand il note le genou ;
   - le contrôle « casque branché » des signaux de record, de fin d'exercice et de compte rendu
     (`JeffreySignal.kt` l. 101) appelle `Headset.connected`. Or l'objet `Headset` est défini dans
     `JeffreyVoice.kt` (l. 41), et `RestAudioService.kt` s'en sert aussi : il faut le sortir de ce fichier
     avant de retirer la voix.

### Usage réel mesuré sur le téléphone (20/12/2026, accord de Yoann, téléphone branché)

Lecture seule par `cdp.mjs` : seulement des comptes, aucun texte, aucune clé, aucun chiffre de santé.

- **Compteur `aiUsage`, du 14/12 (19 h 33) au 20/12** :
  - zéro appel `jeffrey` et zéro appel `brief`, que ce soit dans l'appli (`app`) ou en secours (`fond`) ;
  - seulement des photos de plat (`photo/app`, 1 à 6 par jour) ;
  - et un `memoire/jeffrey` par jour les 15, 18, 19 et 20/12 : c'est `verser`, appelé par JEFFREY.
  - Donc ni conversation dans PROTOCOLE, ni brief de secours, ni réponse depuis la notification depuis le
    14/12.
- **`jeffreyLog`, du 20/11 au 20/12** (comptes par jour) :
  - un seul message tapé dans la conversation de PROTOCOLE (`chat`), le 26/11 ;
  - tout le reste est fait de points et de bilans (25/11, 26/11, 30/11, 01/12, 02/12, 10/12), donc ceux
    demandés par JEFFREY via `analyse`.
  - Aucun point ni bilan depuis le 10/12.
- **Conclusion** : le Jeffrey intégré n'est plus utilisé depuis environ trois semaines. L'impression de
  Yoann est juste.

### Comment la mesure a été choisie (pour mémoire)

- **Les dates de `jeffreyLog` ne prouvent rien.** Le point et le bilan demandés par JEFFREY y sont rangés
  aussi.
- **La bonne mesure est le compteur `aiUsage`** (Réglages › Conso, depuis le 14/12/2026). Il note pour
  chaque appel d'où il part :
  - `ctx: "app"` : la conversation dans PROTOCOLE ouverte, mais aussi la photo de plat et la carte resto ;
  - `ctx: "fond"` : le brief de secours et les réponses depuis la notification ;
  - `ctx: "jeffrey"` : le pont.
- Lu avec le champ `feature` (`jeffrey`, `brief`, `memoire`, `photo`, `resto`), il dit si Yoann parle
  encore à Jeffrey dans PROTOCOLE.
- Pas lu : il faut le téléphone branché et l'accord de Yoann.
- **À faire avant le premier lot de retrait** : lire les jours du 14/12 à aujourd'hui, seulement les
  comptes par `ctx` et `feature`, sans aucun chiffre de santé ni aucune clé.

## 3. Ce qu'on gagnerait, ce qu'on perdrait

**Gains**
- **Code en moins** : de l'ordre de 1 000 à 2 000 lignes, estimation grossière à préciser lot par lot.
  - Côté web, environ 800 lignes : les écrans (~450), la voix (`voice.js`, `speechText.js`) et la
    notification. Plus des morceaux d'`App.jsx` et des Réglages.
  - Côté Android, quelques centaines de lignes : la synthèse de `JeffreyVoice.kt`, `JeffreyNotifReceiver`,
    `BriefService`, et la partie « brief » de `BriefRunner`. `BriefRunner`, `BriefPlugin` et
    `RestAlarmReceiver` restent en grande partie.
- **Tests** : `speechText.test.mjs`, une partie de `jeffrey.test.mjs` (outils de la conversation) et de
  `brief.test.mjs`.
- **Simplicité** :
  - un seul Jeffrey qui parle ;
  - plus de brief de secours, ni de course « qui dit le brief », ni de réveil à +62 s ;
  - plus de bulle qui double l'appli JEFFREY ;
  - une seule voix (celle de JEFFREY), plus de `voiceKey` dans PROTOCOLE.
- **Coût IA** : seulement ce que coûtent encore les conversations dans PROTOCOLE et les briefs de secours
  (inconnu tant qu'`aiUsage` n'est pas lu). Le point, le bilan et `verser` restent payés par la
  configuration IA de PROTOCOLE.

**Pertes et risques**
- **Plus de secours si JEFFREY est absent, en panne ou désinstallé.** Aujourd'hui, PROTOCOLE écrit le brief
  si JEFFREY ne confirme pas dans la minute. Retiré, il n'y aurait plus de brief ce jour-là.
- **Plus de conversation écrite dans PROTOCOLE.** JEFFREY a son historique chiffré de 30 jours et son mode
  secours hors ligne, mais rien dans PROTOCOLE même. D'où la décision G5 de garder l'écrit.
- **Bouton « Le brief tout de suite » du Bord perdu** (JEFFREY fait son brief lui-même sur demande).
- **Les cinq actions « avec un tap »** (eau, genou, note, repas d'hier, habituel) existent déjà dans JEFFREY
  par `agir`, avec relecture à la voix : rien de perdu.
- **Le choix de séance avec « Démarrer »** existe aussi dans JEFFREY (`demarrer_seance`) : rien de perdu.
- **Risques de casse** : les deux pièges ci-dessus (personnalité du point, copie du matin), plus les tests
  datés (`packages/core/test/snapshots/`) qui figent des requêtes de Jeffrey.

**Ce que JEFFREY sait déjà faire à la place** :
- brief du matin, point et bilan (écrits par PROTOCOLE) ;
- conversation libre à la voix, actions avec relecture, séance à la voix ;
- record, fin d'exercice, compte rendu et santé du genou ;
- historique chiffré.

**Ce qui lui manquerait** : un brief quand JEFFREY ne répond pas, et une conversation écrite lisible dans
PROTOCOLE.

## 4. Clés localStorage

**Aucune clé n'est retirée de `DATA_KEYS` ni renommée.**

**Restent lues (état du pont ou de l'IA)** :
- `jeffreyLog` (point, bilan, mémoire) et `jeffreyPersona` (ton du point et du bilan) ;
- `coachJournal`, `coachProfile`, `coachProfileAt`, `coachProfileBase` et `noteLog` ;
- `aiProvider`, `litellmUrl`, `litellmKey`, `litellmModel`, `model`, `apiKey`, `aiSpend` et `aiUsage` ;
- hors `DATA_KEYS` : `jeffreyMemoryDate`, `jeffreyAgir`, `jeffreyVerse` et `jeffreyStart` ;
- `jeffreyBrief` (marqueur `brief_fait` et copie du matin).

**Deviendraient non lues** :
- `jeffreyVoice` reste dans `DATA_KEYS` pour l'historique, comme `elbowLog` ;
- `voiceKey` est un secret hors export : on cesse simplement de la lire (l'effacer serait une décision à
  part) ;
- `lastPosition` (météo du brief de PROTOCOLE) : à vérifier, car le sujet `brief` du pont peut aussi
  donner la météo.

**Préférences Android** : `jeffrey_voice`, `jeffrey_thread` et `rest_voice` deviendraient non lues ;
`jeffrey_brief` reste (voir le piège 3).

## 5. Recommandation

**Faire G5, en quatre lots, garder tout le pont et le moteur.** Avant le lot 1, lire `aiUsage` sur le
téléphone (accord de Yoann).

| Lot | Ce qui part | Ce qui reste | Contrôle |
|---|---|---|---|
| 1. Bulle et carte | `JeffreyBubble`, `JeffreyOverlay`, `JeffreyCard`, et la bulle dans `App.jsx` | la conversation dans Analyse › Jeffrey (écrit, secours G5) | appli ouverte sur chaque onglet, aucune bulle |
| 2. Voix | `voice.js`, la synthèse de `JeffreyVoice.kt` (la dictée reste si la conversation écrite reste), Réglages › voix, `voiceKey` plus lue | `Headset` sorti de `JeffreyVoice.kt` dans son propre fichier (signaux et minuteur en dépendent) | record coché casque branché : JEFFREY félicite toujours |
| 3. Brief et notification | seulement l'**écriture** du brief par PROTOCOLE (dans l'appli et en secours), la notification de conversation (`JeffreyNotifReceiver`, `BriefService`, `post` de `BriefPlugin`), le mode `reply` de `briefPage.js`, le bouton « Le brief tout de suite » | **la règle du brief (`briefInApp`) et le signal `PROTOCOLE_BRIEF_READY`** (c'est le déclencheur du brief de JEFFREY) ; **copie du matin recâblée** (sur `brief_fait`, ou après la synchro Health Connect du matin) ; `BriefRunner` pour `mode=backup` (14 h et 23 h) ; signaux de `BriefPlugin` ; `brief_fait` ; interrupteur `jeffrey_brief` pour `a_faire` | un vrai matin : brief par JEFFREY, copie du matin arrivée sur le serveur ; copies de 14 h et 23 h arrivées |
| 4. Ménage | code devenu mort (`voice.js`, `speechText.js`, `voiceConfig.js` une fois nettoyé, `BriefAlarmReceiver`, outils de la conversation si elle part), tests et captures datées actées | le moteur, le pont, `RestAlarmReceiver` et `restSpeech.js` (bip et carnet) | `npm test`, `release.mjs build`, un point et un `verser` réels par JEFFREY |

Chaque lot :
- version augmentée, journal mis à jour, installation sur accord ;
- un lot à la fois, avec un essai réel entre deux.

Le lot 3 est le plus risqué (sauvegardes) : on le fait seul.

**Collisions possibles avec d'autres sessions** :
- `SettingsPanel.jsx` et les libellés de `aiUsage` sont aussi touchés par la session Conso ;
- `App.jsx` est touché par presque tout le monde.

Lancer `git status` avant chaque lot.

Deux vieux dossiers de travail traînent dans `.claude/worktrees/` (`pont-pas-frais-db0115`,
`pont-coach-contexte-39f02b`). Ils ne gênent pas, mais un ménage serait à proposer à part.

## 6. Décisions de Yoann (formulaire du 20/12/2026)

1. **Conversation écrite de secours : « Tout retirer ».** Cela remplace la décision G5 du 05/11 (« garder
   l'écrit ») : l'écran Analyse › Jeffrey part aussi, avec la dictée, qui ne sert que là.
2. **Mesure sur le téléphone : « Oui, je branche ».** Faite, voir le §2 : aucun usage depuis le 14/12.
3. **Brief de secours : « Le retirer ».** JEFFREY seul fait le brief. La copie du matin est à recâbler.
4. **Rythme : « on enlève tout d'un coup ; par contre les textes façon Jeffrey restent, on est
   d'accord ? »**
   - **Oui** : le recueil `PHRASES` (`lib/jeffrey.js`, `say`, `sayStable`, `sayError`) reste. Ce sont les
     messages fixes de l'appli dans le ton « Monsieur », sans IA.
   - Tout se fait donc en **une seule livraison**. Elle sera faite et vérifiée par étapes dans la même
     session, et installée une fois.

### Hypothèses à confirmer par Yoann avant de coder

- **La personnalité du point et du bilan reste.**
  - `jeffreyPersona` est encore lue en silence pour le point et le bilan dits par JEFFREY.
  - On garde la valeur rangée aujourd'hui, mais on retire l'écran pour la modifier.
  - Sans cela, le ton du point changerait.
- **Le point et le bilan restent rangés dans `jeffreyLog`, invisibles.**
  - Ils y sont rangés, et la mémoire de la veille en est tirée vers le carnet de bord.
  - Plus aucun écran ne les montre.
- **Restent inchangés** :
  - le bip de fin de repos, les copies de 14 h et 23 h, les cinq signaux vers JEFFREY ;
  - la règle du brief qui déclenche JEFFREY (genou noté, 5 h–midi), l'interrupteur `jeffrey_brief` ;
  - la photo de plat, la carte resto et Réglages › Conso.
- **Contrôle de fin** :
  - `npm test` et `release.mjs build` ;
  - après installation, un vrai matin : brief par JEFFREY, copie du matin sur le serveur ;
  - puis un point demandé à JEFFREY, et un record coché casque branché.

## 7. Questions posées à Yoann (formulaire)

1. **Conversation écrite de secours** :
   - la garder, comme décidé le 05/11 (recommandé) ;
   - ou tout retirer, y compris l'écran Analyse › Jeffrey.
2. **Lire `aiUsage` sur le téléphone avant de commencer** : oui, téléphone branché (recommandé) ; ou non,
   on commence sans.
3. **Brief de secours quand JEFFREY ne répond pas** :
   - le retirer, JEFFREY seul (recommandé, c'est G5) ;
   - ou le garder en écrit seulement, sans voix ni notification.
4. **Rythme** : un lot à la fois avec essai réel entre deux (recommandé) ; ou les lots 1, 2 et 4 d'un coup,
   le 3 seul.
