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
