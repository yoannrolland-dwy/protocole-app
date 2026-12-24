# Structure des fichiers

Fiche de référence, sortie de CLAUDE.md le 16/11/2026.

### Structure des fichiers

**Monorepo npm workspaces depuis le chantier RawCare Phase 0 (05/08/2026, voir plus bas).**
La racine du dépôt ne contient plus que le manifeste de workspaces + la config partagée
(`CLAUDE.md`, `ROADMAP.md`) : l'app elle-même vit dans `apps/perso/`, et la logique métier pure
(moteur de séances, TDEE, nutrition, recommandeur, prompt Coach IA, Jeffrey) vit dans
`packages/core/`. Le monorepo vient de la version publique RawCare, arrêtée le 02/11/2026
(archive : `docs/archive/rawcare/`) ; il est gardé tel quel, le changer ne rapporterait rien.

```
protocole-app/                    (racine = workspaces npm uniquement)
  package.json                    { private:true, workspaces:["apps/*","packages/*"] }
  package-lock.json                (unique, couvre tout le monorepo)
  packages/
    core/                          # @rawcare/core — logique métier pure, zéro React/DOM
      package.json                 # exports en wildcard : "./*" → "./src/*.js"
      src/
        dateUtils.js               # today/localDateKey/shiftDateKey/lastN/daysBetween/fmtHM...
        training.js                # progression, records, détection de records
        tdee.js                    # dépense énergétique adaptative (V7)
        pain.js                    # PAIN_FRESH_DAYS + zoneState (genou/coude)
        douleurs.js                # bilan du matin (dos, Achille, coude) : table zone × niveau, état, alertes
        recommender.js             # recommendSessions ("Prochaine séance")
        targets.js                 # PHASES, cibles macro, fenêtre de sèche, tdeeNow
        session/
          templates.js             # TEMPLATES, HSR_TABLE, PERI, BASKET_PROTOCOLS...
          perf.js                  # lastPerf/perfHistory/medianTarget (carnet muscu)
          adaptation.js            # séance adaptée aux douleurs, refus, résumé
        coach/
          claudeApi.js             # appel API Anthropic/LiteLLM (PRICING, callClaude, streamClaude)
          prompt.js                # buildCoachPrompt/buildCoachBriefing, splitCarnet
          jeffrey.js, brief.js,    # Jeffrey (moteur du point et du bilan du pont), règles du
          stream.js                #   brief et de la copie du matin, flux (voir jeffrey-etat.md)
        nutrition/
          ciqual.js, off.js, scan.js, imageUtils.js
          foodStore.js             # fonctions pures (le hook useFoodLog reste dans l'app)
        data/ciqual.json           # table CIQUAL compactée (3178 aliments, 246 Ko)
      scripts/build-ciqual.mjs     # régénère data/ciqual.json (lancé à la main)
  apps/
    perso/                         # l'app perso (= tout ce qui existait avant Phase 0)
      index.html
      vite.config.js               # React + Tailwind v4 + PWA + optimizeDeps exclude core
      capacitor.config.json        # config app native (SystemBars insetsHandling: css)
      package.json                 # nom inchangé "protocole-pwa", dépend de @rawcare/core
      public/                      # icônes PWA + privacypolicy.html (Health Connect)
      src/
        main.jsx                   # point d'entrée + enregistrement service worker
        App.jsx                    # composant racine seul : état, synchro, navigation (U0)
        version.js                 # APP_VERSION (à bumper à chaque livraison)
        lib/navigation.js          # onglets, faces Agir / Analyser, anciennes clés d'écran
        lib/mealNow.js, lib/focus.js # repas ouvert d'office ; exercice montré dans la séance
        demo/                      # démonstrations 3D ; stills.js : images fixes (public/demo/) ; DemoLive.jsx : animation dans la séance
        lib/helpers.js, lib/plan.js # utilitaires partagés, planning idéal / semaine de match
        lib/jeffrey*.js, brief.js, # Jeffrey : phrases fixes, tour de conversation, brief,
          voice*.js, ai.js...       #   notification, voix, fournisseur IA (voir en tête)
        lib/serverBackup.js,       # serveur Oracle : sauvegarde (02/11/2026) et relevé de
          usageServer.js            #   consommation LiteLLM pour Réglages › Conso (16/12/2026)
        components/                # composants partagés (SyncedBanner, TabBar, Faces,
                                    # SubTabs, SessionBar...)
        screens/                   # un fichier par écran (U0, 25/10/2026) :
                                    # dashboard/ (Dashboard, PalierCard, WhyNot,
                                    # MorningCheck, BodyMap, MeasureStrip, InsightsCard),
                                    # CorpsToday, WeightTab, SleepTab,
                                    # StepsTab, PainTab, train/ (TrainTab, MuscuLogger,
                                    # TrainReview, ProgressScreen, GeneField, VolumeCard ; carnet/ :
                                    # useCarnet, SessionFocus, ExerciseCard, SetRows, RestTimer,
                                    # AddExercise), perf/ (PerformanceTab : pages Dépense et
                                    # Calories de Nutrition › Analyser, TdeeCard, ReferenceCards),
                                    # douleurs/ (Adaptation, PainMornings),
                                    # settings/ (SettingsPanel, BasketScheduleCard)
        briefPage.js (+ brief.html) # page sans écran : sauvegardes serveur (14 h, 23 h, matin)
        store.js                   # persistance localStorage + export/import JSON
        healthSync.js              # synchro Health Connect (pas/sommeil/macros/eau)
        design/                    # design system v2 (U2) : tokens.js (source unique des
                                    # jetons) + theme.css (classes p-*, polices)
        ui.jsx                     # primitives v1 (jetons C) + ré-export de T/COLORS v2,
                                    # ré-exporte dateUtils depuis @rawcare/core
        claudeApi.js                # shim de ré-export vers @rawcare/core/coach/claudeApi
        nutrition/
          foodStore.js              # hook useFoodLog + ré-export du reste depuis core
          NutritionTab.jsx, FoodSearch.jsx, RestaurantMenu.jsx, PhotoDish.jsx,
          RecipesPanel.jsx, FoodsPanel.jsx, BalanceView.jsx
        index.css                  # @import "tailwindcss" + resets minimaux
      android/                     # projet natif Capacitor — commandes préfixées
                                    # apps/perso/, voir "Mise à jour de l'app native"
        app/src/main/java/com/yoannrolland/protocole/
          MainActivity.java
          HealthNutritionPlugin.kt # lecteur natif maison (macros complètes,
                                    # voir section Health Connect)
          HealthReads.kt            # nuit, pesée, FC repos (partagé avec le brief)
          Headset.kt, JeffreySignal.kt,
          Brief*.kt                 # casque, signaux vers JEFFREY, page sans écran, réglage du brief
          RestTimerPlugin.kt, RestAlarmReceiver.kt  # minuteur de repos, réveil, voix
          DashboardWidgetProvider.kt, WidgetBridgePlugin.kt,
          WidgetStepsRefresher.kt   # widget d'écran d'accueil
          WatchBridge.kt            # montre : publie l'instantané, relit les pas (30 min)
        wear/                       # appli de la montre (Wear OS, Compose), lecture seule,
                                    # même identifiant et même clé que le téléphone
  docs/                            # maquettes (refonte-ihm), prompts et comptes rendus
                                    # (sauvegarde-oracle), archive RawCare (archive/rawcare)
```
