# Plan par lots, piste B « Agir / Analyser »

Statut : piste B choisie et plan validé par Yoann le 23/12/2026, après l'installation des douleurs (v3.219.0).
**Vague 1 (lots 1, 2a et 6) codée le 23/12/2026, v3.220.0** (voir `docs/journal/2026-12.md`).
**Vague 2 (lots 3, 4, 5 et 2b) codée le 23/12/2026, v3.221.0** (même journal).
Travail en deux vagues : validé par Yoann le 23/12/2026.
Maquettes : `U5-trois-pistes.html` (même dossier).

## Règles communes à tous les lots
- Un lot = un commit à part, chaque installation avec l'accord de Yoann et un essai réel avant la suivante.
- Aucune clé de stockage changée, aucune règle métier touchée (genou, HSR, paliers, recommandeur), pont JEFFREY et montre inchangés.
- Dans l'aperçu à 360 px : vrais clics sur chaque écran du lot, plus `npm test` et le build.
- Retour arrière : étiquette Git et copie de l'APK avant chaque lot. Sur demande de Yoann, on réinstalle l'APK gardé à la main
  (`adb install -r` ; `release.mjs` n'installe que la version en cours). Les données restent lisibles, leur format ne change pas.
- Cette session prépare le code et ses essais. Le commit, le numéro de version, le journal et l'installation se font après l'accord
  de Yoann, un lot à la fois.

## Ordre avec les deux autres sessions
- **Par défaut : les douleurs d'abord**, comme annoncé à Yoann. Elles sont installées, puis ramenées ici, puis le lot 1 commence.
- **Modèles 3D** : le lot 2b montre le modèle en grand, il attend le nouveau rendu. `src/demo/` reste à cette session.

## Deux vagues (validé le 23/12/2026)
Vérifié dans le code : les écrans des lots 2, 3, 4, 5 et 6 sont des fichiers différents. Ils partagent `design/primitives.jsx`,
`design/compat.jsx`, `ui.jsx` et `SubTabs.jsx`. Le lot 1 livre donc aussi les nouvelles pièces communes (blocs, barre d'onglets, boutons Agir / Analyser),
et les lots de la vague 2 ne modifient pas ces fichiers communs.
- **Vague 1, en même temps** : lots 1, 2a et 6.
- **Vague 2, en même temps, à partir de la vague 1 réunie** : lots 2b (quand les modèles 3D sont prêts), 3, 4 et 5.
- **Installations, l'une après l'autre** : vague 1 entière (1 + 2a + 6) en une seule fois, validé par Yoann le 23/12/2026,
  puis 3, puis 4 + 5, puis 2b. Quatre au lieu de sept. Commits de la vague 1 : 2a d'abord, puis 1 + 6 (l'ordre des essais).
- Seule la session qui réunit les lots touche à la version, à `App.jsx` après le lot 1, et relance tous les tests avant chaque installation.

## Les lots

### Lot 1. Les quatre onglets et leurs deux faces
- **Change** : Bord, Séance, Nutrition, Corps. Analyse disparaît ; Dépense et Calories vont dans Nutrition › Analyser. Journal, Progrès, Force
  et Repères vont dans Séance › Analyser. Recettes et Aliments restent des boutons de Nutrition › Agir en attendant le lot 4.
  Corps ne change pas avant le lot 5.
- **Ce que Yoann verra** : Agir / Analyser en haut, et dessous une deuxième rangée de boutons (Journal, Progrès, Force, Repères dans Séance ;
  Dépense, Calories dans Nutrition). Cette double rangée est provisoire, elle disparaît aux lots 4 et 5.
- **Fichiers** : `App.jsx`, `TabBar.jsx`, `SubTabs.jsx`, `TrainTab.jsx`, `NutritionTab.jsx`, `PerformanceTab.jsx`.
- **Risque : faible.** Vérifié : aucune tuile du widget ne vise Analyse (elles visent `dash`, `macro`, `sleep`, `steps`). Les noms internes sont gardés et `perf`
  est redirigé.
- **À vérifier** : les cinq tuiles du widget, « Démarrer », une séance ouverte par JEFFREY, un brouillon repris.

### Lot 2a. Le carnet découpé, sans rien changer à l'écran
- **Change** : rien de visible. `MuscuLogger.jsx` (623 lignes) est coupé en morceaux.
- **Pourquoi seul** : si quelque chose casse, on sait que c'est le découpage et pas le nouvel écran.
- **À vérifier** : une vraie séance, identique à avant.

### Lot 2b. La séance en cours
- **Change** : un exercice par écran, modèle 3D en grand, « Valider la série » sous le pouce, liste complète à une touche. Reps en réserve
  après la dernière série ; note, historique, suppression dans « Remplacer et plus ». La charge se règle avec − et +, ou se tape en touchant
  le chiffre.
- **Images** : une image fixe par exercice, préparée à l'avance avec le nouveau rendu 3D ; l'animation se charge au toucher. Poids ajouté à l'app
  à mesurer. L'effet d'une animation permanente sur la batterie du S25 n'est pas mesuré, donc pas prévu.
- **Risque : le plus élevé.** L'écran doit gérer : brouillon repris, minuteur, squat et mollets enchaînés (un seul écran pour les deux), séries par
  jambe, exercices en secondes, Basket avec durée et effort ressenti, Mobilité à 18 exercices, séance passée rouverte depuis le Journal, séries
  écrites ou corrigées à la voix pendant que l'écran est ouvert, exercices adaptés aux douleurs. Le format du brouillon ne change pas.
- **À vérifier** : chacun de ces cas dans l'aperçu, puis une vraie Upper A, une Lower, une Mobilité et un record casque branché.

### Lot 3. Le Bord
- **Change** : bande des cinq mesures, grande carte de séance, bilan avec le corps à toucher (image fixe). Le bilan
  porte tout le cadre de la session douleurs : rappel de la veille, bouton « Valider », exercice remplacé, allégé ou retiré, séance déconseillée. Score, autres séances, « à éviter »,
  « pourquoi pas », demain, constats, palier et alerte de sauvegarde restent dessous.
- **Fichiers** : `Dashboard.jsx` et l'écran de bilan livré par la session douleurs (forme seulement, ses règles ne bougent pas).
- **Risque : moyen.** Le brief de JEFFREY et la copie du matin partent d'ici.
- **À vérifier** : un vrai matin, bilan vide puis rempli, brief reçu, copie du matin arrivée.

### Lot 4. Nutrition
- **Change** : ce qu'il reste en grand, repas du moment ouvert, eau, barre d'ajout en bas ; Recettes et Aliments dans « Ajouter ».
- **Fichiers** : `NutritionTab.jsx`, `FoodSearch.jsx`, `RecipesPanel.jsx`, `FoodsPanel.jsx`.
- **Risque : moyen**, c'est l'écran le plus utilisé.
- **À vérifier** : ajout par recherche, scan, photo, recette, carte de restaurant ; modification, copie, repas rempli à l'avance.

### Lot 5. Corps et les pages d'analyse
- **Change** : saisies du jour refaites, courbes redessinées, historique des douleurs sur 14 matins.
- **Fichiers** : `WeightTab`, `SleepTab`, `StepsTab`, `PainTab`, `PerformanceTab`, `ProgressScreen`, `StrengthCard`.
- **Risque : faible.** **À vérifier** : une pesée, une nuit importée, une sieste, la semaine HSR.

### Lot 6. Réglages et ménage
- **Change** : textes périmés sur Jeffrey corrigés, dépense IA à un seul endroit, code devenu inutile retiré.
- **Risque : faible.** **À vérifier** : sauvegarde, restauration, synchro Health Connect.

## Changement par rapport à la première version de la page
Les deux premiers lots sont inversés : la séance en cours dépend des douleurs et des modèles 3D, les onglets beaucoup moins.

## Vague 2 : approche retenue (23/12/2026)
Yoann, 23/12/2026 : « code la vague 2 puis installe-la ». Commits dans l'ordre : pièces communes, lot 3, lot 4, lot 5, lot 2b.
Une seule installation à la fin ; le lot 2b est le dernier pour pouvoir installer les autres sans lui si un de ses cas échoue.
- **Pièces communes** : `Block`, `LinkRow`, `Sheet` dans `design/primitives.jsx`, cartes plus rondes et sans filet (jetons).
- **Lot 3** : `MorningCheck` garde ses règles et son écriture (`write` : douleurs, puis genou) ; seule la forme change. Refuser
  l'adaptation se fait dans la séance, comme avant.
- **Lot 4** : un seul repas ouvert, choisi avec `MEAL_WINDOWS` du cœur ; barre d'ajout en bas ; Recettes et Aliments dans « Ajouter ».
- **Lot 5** : Corps a ses deux faces. Tuiles Poids, Énergie, Pas (Bord et widget) : face Analyser, sur la bonne mesure.
  Séance › Analyser et Nutrition › Analyser deviennent une page chacune, le détail derrière une ligne.
- **Lot 2b** : l'écran « un exercice à la fois » se pose par-dessus la liste, qui reste entière à une touche (même état,
  `useCarnet`). Exercice affiché : `currentSet` du moteur. Images fixes écrites par `apps/perso/scripts/demo-images.mjs`.
