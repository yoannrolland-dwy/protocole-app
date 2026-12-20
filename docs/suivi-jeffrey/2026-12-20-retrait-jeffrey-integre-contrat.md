# Retrait du Jeffrey intégré : ce que JEFFREY voit (20/12/2026, PROTOCOLE v3.217.0)

PROTOCOLE n'a plus de conversation, de voix, de notification de conversation ni de brief écrit par lui
(décision de Yoann, étude `2026-12-20-retirer-jeffrey-integre-etude.md`). **Rien à changer côté JEFFREY** :
les opérations du pont, les sujets et les cinq signaux sont identiques.

Ce qui change dans les réponses :
- `brief_fait` : une confirmation arrivée **après** la minute d'attente est maintenant acceptée
  (`{ fait: true }`), au lieu de `{ fait: false, deja: true }` quand PROTOCOLE avait fait son brief de
  secours. `essai: true` et brief déjà fait : inchangés.
- `agir` (genou noté) : `brief: "a_faire"` n'est plus bloqué par une réservation de PROTOCOLE (champ
  `claimDate`, plus écrit).
- Plus de brief de secours : si JEFFREY reçoit `PROTOCOLE_BRIEF_READY` et se tait (modèle pas prêt,
  lien PROTOCOLE coupé, ni voie de parole ni notifications), Monsieur n'a aucun brief ce matin-là.
  Cas relevés en lecture dans `MorningBrief.kt` (lignes 87 à 107 au 20/12/2026).
- `analyse` (point, bilan) : inchangé, toujours servi par le moteur de Jeffrey de PROTOCOLE.

Copie du matin sur le serveur : après `brief_fait`, ou une minute après le signal sans réponse.
