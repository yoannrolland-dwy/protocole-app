# Démonstrations 3D : technique de référence

Recherche documentaire du 13/11/2026, demandée par Yoann (« cherche dans la vraie littérature toutes
les perfect formes de tous les exercices du carnet »). Elle sert à régler les poses du mannequin
(`apps/perso/src/demo/demos.js`), séances et catalogue.

- `technique-halteres-barre.md` : développés couché, incliné et militaire, élévations latérales,
  curl marteau, oiseau, squat sur sécurités, mollets à la barre, soulevé de terre roumain, curls
  poignets (28 sources).
- `technique-machines-poulies.md` : tirage vertical, rowings, écarté poulie basse, élévations à la
  poulie, extension triceps, face pull, rear delt, leg extension et isométrie, leg curl, hip thrust,
  presse et mollets à la presse, développés en machine, crunch machine (25 sources).
- `technique-mobilite-gainage.md` : les exercices de la séance Mobilité, la planche et l'échauffement
  basket (56 sources).

Chaque chiffre y porte son origine : tiré d'une source, consensus d'entraîneurs, ou estimation pour
l'animation à régler à l'œil. Les sources se contredisent parfois (angle du banc incliné, durée de
la planche) : c'est dit à chaque fois. Plusieurs sources n'ont pu être lues qu'en résumé (manuel
NSCA, ExRx, PubMed refusent la lecture automatique) : c'est indiqué dans chaque fiche.

Ce ne sont pas des avis médicaux. Les remarques sur les tendinopathies de Yoann sont signalées, sans
changer la technique standard.

## Le rendu depuis la refonte du 23/12/2026

- `body.js` et `sculpt.js` : le corps est sculpté par calcul au premier affichage, puis gardé en
  mémoire. Aucun modèle de tiers, aucun fichier téléchargé.
- `muscles.js` : les muscles qui se colorent, et leur nom à l'écran. Chaque démonstration cite ses
  muscles principaux (citron vif) et ceux qui aident (citron atténué).
- `equipment.js` : bancs, barre, haltères, poulies et machines. Ce sont des modèles types, pas les
  machines précises de la salle.
- Développés : haltères sur banc réglable (à plat, incliné, droit) ; poulie et disque sur machine
  assise (réponse de Yoann, 23/12/2026).
- `apps/perso/test/demo.test.mjs` mesure les articulations sur tout le trajet (coude, genou, cheville).

## Ajouts du 24/12/2026 (demandes de Yoann)

- **Corps « massif »** (choisi par Yoann sur planche) : épaules, dos et bras plus gros, taille fine, petite tête sans
  visage. Le squelette et les longueurs n'ont pas changé, donc les gestes non plus.
- **Haltères** : 35 cm de long, têtes de 17,5 cm ; deux disques de 45 cm de chaque côté de la barre. Le curl marteau
  s'arrête à 120° de flexion : plus haut, l'haltère entrerait dans l'épaule de ce mannequin.
- **Tous les exercices ont leur démonstration** (test dans `demo.test.mjs`). Les curls poignets restent hors séances et
  gardent leur mise en garde ; leurs haltères sont plus petits.
- **Animation dans la séance** (`DemoLive.jsx`) : elle démarre seule sur l'exercice affiché, à 30 images par seconde.
  Une seule scène vit à la fois. Elle s'arrête pendant le repos, sous une feuille ouverte, écran éteint ou appli en
  arrière-plan ; elle est libérée quand le lecteur plein écran s'ouvre. Si Android demande de réduire les
  animations, ou si le dessin échoue, l'image fixe reste.

### Mesurer sur le téléphone (à faire avec l'accord de Yoann)

1. Fluidité : séance ouverte sur le S25 branché, appeler `window.demo3dStats()` dans la page. `parSeconde` doit
   approcher 30, `lentes` (plus de 50 ms entre deux images) rester près de 0, `dessinMs` rester sous 10.
2. Batterie : câble débranché, même luminosité, 20 minutes sur un exercice avec l'animation, puis 20 minutes avec
   les animations réduites dans les réglages d'Android. Vérifier d'abord que l'image reste bien fixe (pas encore vu sur
   le S25). Comparer la baisse de charge (`adb shell dumpsys batterystats` avant et après).
