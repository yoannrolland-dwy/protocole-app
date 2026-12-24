# Soins des douleurs : tableau validé

Statut : **validé par Yoann le 24/12/2026 (« Oui, code-le ») et codé** (`packages/core/src/session/soins.js`,
`douleurs.js`, `session/adaptation.js`). Précisions prises en codant : partie 7.
Matériel confirmé : mollets assis, banc à lombaires, marche ou cale. Durées calculées repos compris, avec 30 s
d'installation par exercice. (N) = exercice nouveau dans l'appli.

## 1. La note du matin et ce qu'elle change dans la séance

| Note | Squat et roumain (dos) | Mollets et basket (Achille) | Tirages, curl, escalade (coude) |
|---|---|---|---|
| 1 à 3 | 1 série en moins | Rien ne change, mollets lents | Rien ne change, prise neutre |
| 4 à 6 | Presse et hip thrust à la place | 1 série de mollets en moins, pas de sauts à l'échauffement | 1 série en moins, escalade facile |
| 7 à 10 | Pareil, avec 1 série en moins ; basket déconseillé | Mollets tenus sans bouger ; basket déconseillé | Tirages à 2 séries, sans curl ; escalade déconseillée |

Ce sont les règles déjà installées ; seuls les mots deviennent des notes. Le genou garde ses seuils :
prudence à 4, rouge à 6 ou s'il n'est pas revenu à la normale en 24 h.

## 2. Les 10 minutes en fin de séance

**Zone reposée** : la séance ne l'a pas fait travailler. **Zone déjà travaillée** : on soigne autour, sans la recharger.

| Zone et note | Zone reposée | Zone déjà travaillée |
|---|---|---|
| **Genou**, toutes notes | Iso leg extension à 60° 5 × 45 s (plus légère à partir de 6), pont fessier 1 × 12 | Après Lower et Full Body, ou genou pas revenu à la normale en 24 h : abducteurs 3 × 12, pont fessier 2 × 12, levée de jambe tendue 2 × 8 |
| **Dos** 1 à 3 | Levée de jambe tendue 2 × 8, bird dog 2 × 10, gainage latéral 4 × 20 s, extension au banc à lombaires 2 × 12 (N) | Après Lower et Full Body : bloc 4 à 6 |
| **Dos** 4 à 6 | Chat-vache 1 × 10, levée de jambe tendue 2 × 8, bird dog 2 × 10, gainage latéral 4 × 20 s, pont fessier 2 × 12 | Pareil |
| **Dos** 7 à 10 | Repos sur le dos, jambes sur un banc 2 min (N), chat-vache 2 × 10, levée de jambe tendue 2 × 8, bird dog 2 × 10, essuie-glaces 2 × 10 | Pareil |
| **Achille** 1 à 3 | Mollets debout sur une jambe, lents 3 × 12 par côté (N) | Après Lower et Full Body : cheville au mur 2 × 10, équilibre sur une jambe 3 × 30 s (N), pont fessier 2 × 12 |
| **Achille** 4 à 6 | Iso mollets 3 × 30 s, mollets assis lents 3 × 12 (N) | Pareil |
| **Achille** 7 à 10 | Iso mollets 5 × 30 s, pont fessier 2 × 12 | Équilibre 2 × 30 s, pont fessier 2 × 12, abducteurs 3 × 12 |
| **Coude** 1 à 3 | Curl marteau, descente lente 3 × 10 (N), rotation externe d'épaule 2 × 12 | Après Upper et Full Body, à toutes les notes : rotation externe d'épaule 2 × 12, anges au mur 2 × 10, rotation du haut du dos 2 × 8, cercles de bras 2 × 10 |
| **Coude** 4 à 6 | Iso coude 5 × 30 s, rotation externe d'épaule 2 × 12 | Pareil |
| **Coude** 7 à 10 | Iso coude 4 × 30 s, légère, rotation externe d'épaule 2 × 12 | Pareil |

De 8 à 10 minutes selon la case. Hypothèse : genou, mollets tenus et coude se font des deux côtés en même temps.

**Deux zones ou plus** : 10 minutes au total, environ 5 pour la plus douloureuse et 5 pour la deuxième. La
troisième attend. À égalité, d'abord celle que la séance n'a pas fait travailler. Version courte :

| | Zone reposée | Zone déjà travaillée |
|---|---|---|
| Genou | Iso leg extension 3 × 45 s | Abducteurs 3 × 12 |
| Dos | Levée de jambe tendue 2 × 8, bird dog 1 × 10, gainage latéral 2 × 20 s | Pareil |
| Achille | Iso mollets 3 × 30 s | Équilibre 3 × 30 s |
| Coude | Iso coude 3 × 30 s | Rotation externe d'épaule 2 × 12 |

**Choix de Yoann (24/12/2026)** : après Upper, Lower et Full Body, **une fois par jour**. Pas de deuxième bloc si
les soins ont déjà été faits le même jour, en Mobilité ou dans une autre séance. Rien après Basket ni Escalade.

## 3. Quand on monte, quand on redescend, quand on arrête

| Situation | Ce que fait l'appli |
|---|---|
| La note entre dans un palier plus haut | Exercices plus doux, tout de suite |
| La note est dans un palier plus bas **deux matins de suite** | Exercices du palier plus bas, plus chargés |
| Deux soins de suite sans hausse le lendemain | Un peu plus : 2 répétitions, 5 s de tenue ou un peu de poids |
| La note prend 2 points ou plus le lendemain d'un soin | Retour au dosage d'avant |
| Pendant l'exercice, la douleur dépasse 5/10 | On arrête cet exercice |
| Dos : la douleur descend plus bas dans la jambe | On arrête |
| Note à 0 | Plus de soins ; les séances normales continuent à charger la zone |
| 7 ou plus trois matins de suite, ou douleur depuis plus de 3 semaines | Conseil de consulter (déjà en place) |

- **Achille et coude, exercices lents avec charge : un jour sur deux au plus.** Zone travaillée la veille : tenues à la place.
- **Retour du squat et du roumain après un jour à 7 ou plus** : quand la note est de 3 ou moins, 1 série en moins
  (déjà en place) et environ 80 % de la charge. Pas de hausse le lendemain : charge normale la fois suivante.

## 4. La Mobilité

**Matin de douleur : 30 minutes pour la douleur, puis 14 à 18 minutes de général. Total : 44 à 50 minutes.**

| Matin | La zone | Autour | Puis le général |
|---|---|---|---|
| **1 zone, dos** (4 à 6) | Chat-vache 3 × 10, levée de jambe tendue 4 × 8, bird dog 3 × 10, gainage latéral 6 × 20 s, pont fessier 3 × 12 | Fente basse 4 × 30 s, hanche 90/90 2 × 45 s, essuie-glaces 2 × 10, haut du dos 4 × 8, charnière 2 × 10 | Iso genou 3 × 45 s, squat profond, cheville au mur, anges au mur, épaule, planche |
| **1 zone, Achille** (4 à 6) | Iso mollets 5 × 30 s, mollets assis lents 3 × 12 | Cheville au mur 3 × 10, équilibre 4 × 30 s, pont fessier 3 × 12, abducteurs 3 × 12 | Iso genou, chat-vache, haut du dos, bird dog, hanche 90/90, squat profond, anges au mur, gainage latéral, planche |
| **1 zone, genou** | Iso leg extension 5 × 45 s | Pont fessier 3 × 12, abducteurs 3 × 12, levée de jambe tendue 2 × 8, hanche 90/90 2 × 45 s, équilibre 4 × 30 s, cheville au mur 2 × 10 | Dos, épaules et gainage, sans flexion profonde du genou |
| **1 zone, coude** (4 à 6) | Iso coude 5 × 30 s | Rotation externe d'épaule 4 × 12, anges au mur 3 × 10, haut du dos 4 × 8, cercles de bras 2 × 10, chat-vache 3 × 10, face pull léger 2 × 12, fente basse 4 × 30 s, bird dog 2 × 10 | Iso genou, hanche 90/90, squat profond, cheville au mur, levée de jambe tendue, planche |
| **2 zones, dos et Achille** | Dos : chat-vache 2 × 10, levée de jambe tendue 4 × 8, bird dog 3 × 10, gainage latéral 4 × 20 s, pont fessier 3 × 12. Achille : iso mollets 5 × 30 s | Cheville au mur 2 × 10, équilibre 3 × 30 s, fente basse 2 × 30 s | Iso genou, haut du dos, hanche 90/90, squat profond, anges au mur, planche |

- Iso genou gardé dans toutes les versions.
- Note à 7 ou plus : mêmes 30 minutes avec les exercices doux ; dos : ni squat profond ni charnière.
- Trois ou quatre zones : la version courte de chacune, puis ce qui les entoure.
- Jour de basket : tendon d'Achille en tenues seulement, pas de mollets avec charge le matin.

**Matin sans douleur (choix de Yoann) : environ 36 minutes**, 16 exercices au lieu de 20 (la séance actuelle : environ 39).
- Prévention, 12 minutes : iso genou 3 × 45 s, bird dog 1 × 10, gainage latéral 2 × 20 s, iso coude 2 × 30 s, mollets
  sur une jambe 1 × 12.
- Général, 24 minutes : chat-vache, haut du dos, fente basse, hanche 90/90, squat profond, levée de jambe tendue, anges
  au mur, épaule, cheville au mur, crunch machine, planche.
- Retirés, à retrouver dans « Ajouter un exercice » : bascule vers les talons, essuie-glaces, pont fessier, charnière,
  cercles de bras.

## 5. Ce qui est prouvé, ce qui est une précaution

- **Bien appuyé** : bouger malgré la douleur, 5/10 au plus, retour à la normale le lendemain. Dos : le gainage et le
  renforcement. Achille : charger lentement et lourd pendant 12 semaines (programme complet, pas 10 minutes).
- **Faible** : l'iso 5 × 45 s et le travail des hanches pour le genou (tendon voisin du tien) ; l'iso 5 × 30 s pour
  l'Achille ; la descente lente pour le coude (cas isolés).
- **À savoir pour le dos** : dans la comparaison de 118 études, les étirements seuls ne réduisent pas la douleur, le
  gainage si. La levée de jambe tendue reste, parce que l'étirement t'a été conseillé, mais le gainage prend plus de place.
- **Précautions choisies ici, sans étude** : 10 et 30 minutes, « deux matins de suite », « 2 points », 80 %, les
  paliers, tout ce qui travaille « autour ».
- **Coude** : l'endroit exact de ta douleur reste inconnu. Les exercices sont donc restés en prise neutre et légers.

**Le genou** : ni la règle de Silbernagel, ni la table HSR, ni le recommandeur ne changent. Deux nouveautés, acceptées par
Yoann le 24/12/2026 : le bloc genou en fin de séance, et l'iso genou qui passe de 3 à 5 séries en Mobilité les matins où il fait mal.

## 6. Sources ajoutées le 24/12/2026

| Source | Lu | Ce qu'on en retient |
|---|---|---|
| [Université du Delaware, guide tendon rotulien](https://bpb-us-w2.wpmucdn.com/sites.udel.edu/dist/c/3448/files/2016/01/Patellar-Tendinopathy.pdf) | texte | Phase douloureuse : iso 5 × 45 s, tous les jours si la douleur revient à la base. Lourd un jour sur deux, iso possible les autres jours. 5/10 au plus |
| [Boonstra et al., 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5043012/) | texte (discussion résumée) | Douleur chronique : 1-5 / 6-7 / 8-10 en moyenne ; 1-3 / 4-6 / 7-10 chez ceux que la douleur inquiète peu |
| [Holshouser et Jayaseelan, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7739288/) | texte (méthode) | Un seul cas, biceps distal : descente lente en 3 s, amélioration |
| [Beyer et al., 2015](https://doi.org/10.1177/0363546515584760) | résumé | 58 personnes, milieu du tendon d'Achille : lourd et lent ou excentrique, 12 semaines, aussi efficaces |
| [Baxter et al., 2021](https://doi.org/10.1249/mss.0000000000002459) | résumé | 8 adultes sans douleur : les mollets assis chargent le moins le tendon d'Achille (0,5 fois le poids du corps) |
| [Fernández-Rodríguez et al., 2022](https://doi.org/10.2519/jospt.2022.10671) | résumé | 118 essais, dos chronique : Pilates et gainage en tête ; étirements sans effet sur la douleur |
| [Hayden et al., 2021](https://doi.org/10.1016/j.jphys.2021.09.004) | résumé | 217 essais, dos chronique : presque tout exercice aide ; la souplesse aide la gêne, pas la douleur |
| [Pocovi et al., 2024](https://doi.org/10.1016/s0140-6736(24)00755-4) | résumé | 701 personnes : un programme de marche retarde la rechute (208 jours au lieu de 112). Garder les 30 min de marche |
| [Scattone Silva et al., 2015](https://doi.org/10.2519/jospt.2015.6242) | résumé | Un seul cas, tendon rotulien : hanches renforcées et réceptions corrigées, sans douleur à 6 mois |

## 7. Précisions prises en codant (24/12/2026)

- **Mobilité à une note de 1 à 3** : le tableau ne donne la composition que pour 4 à 6. Même composition, sauf l'Achille :
  mollets sur une jambe à la place des tenues, si la zone est reposée.
- **Autres paires de zones** : composées par l'appli avec la même méthode (version courte ou moyenne de chaque zone, puis
  ce qui l'entoure). Vérifié sur toutes les combinaisons : 30 à 34 minutes pour la douleur, 44 à 50 minutes en tout.
- **Coude à 4 ou plus** : deux séries de gainage latéral au plus (appui sur l'avant-bras), règle du 23/12/2026 gardée.
- **« Un peu plus »** : deux crans au plus au-dessus de la dose du tableau, et jamais à 7 ou plus. Le poids, lui, reste
  choisi par Yoann : l'appli propose celui du dernier soin.
- **Un matin sans note** ne compte ni comme une hausse ni comme « sans hausse ».
- **Les matins d'avant les chiffres** gardent leur mot (un peu, moyen, fort) : même palier, aucun chiffre inventé.
- **« En option » disparaît de la Mobilité** : les 16 exercices sont tous prévus, et chacun peut se passer.
