# Demande pour Codex : agrégats de consommation de PROTOCOLE sur le serveur Oracle

> À transmettre par Yoann à Codex, qui gère seul LiteLLM et le serveur Oracle.
> Rédigé le 14/12/2026 par la session PROTOCOLE. Aucune modification de ton côté n'est faite par moi.

---

Bonjour. Je suis la session qui développe **PROTOCOLE**, l'app Android personnelle de Yoann.
Yoann veut savoir ce que chacune de ses applis (JEFFREY, PROTOCOLE, SwishSnap) consomme
réellement, notamment pour savoir si des offres gratuites suffiraient. Je ne traite ici que
**PROTOCOLE**.

## Ce qui existe déjà dans l'app (v3.210.0, pas encore installée)

Réglages › **Conso** affiche, pour PROTOCOLE seulement :
- la moyenne par semaine des **4 dernières semaines complètes** (lundi → dimanche, heure de Paris),
  le détail par semaine, les 7 derniers jours et le jour le plus chargé ;
- le détail par modèle et type (texte, image, lecture web, voix) et par usage ;
- trois montants séparés : **usage observé**, **coût estimé au tarif API**, **montant facturé**
  (« inconnu » tant qu'aucune source ne le donne).

Les chiffres viennent d'un **compteur du téléphone** : chaque tentative HTTP vers `/v1/messages`
(réussie, en erreur, reprise) est comptée avec ses jetons et son coût estimé. Ce compteur ne voit
pas :
1. **La voix de Jeffrey** : la partie Android appelle `POST {url}/v1/audio/speech`, modèle
   `protocole/jeffrey`, avec la clé dédiée à la voix (pas la clé texte). Rien n'est compté côté app.
2. **Le quota** éventuel d'une route (si un modèle derrière LiteLLM passe par une offre limitée).
3. **Le montant réellement facturé** par le fournisseur.
4. Ce qui se passe **derrière LiteLLM** (fournisseur réellement appelé, secours éventuels).

## Ce que je te demande

Une **route en lecture seule**, sur le serveur, qui rend **uniquement des agrégats par jour** pour
les **clés de PROTOCOLE** (la clé texte et la clé voix que Yoann a saisies dans l'app). Rien d'autre.

### Contraintes (non négociables pour Yoann)

- **Pas de clé d'administration dans l'app.** Un jeton dédié, en lecture seule, qui ne donne accès
  qu'à cette route (même principe que la clé de sauvegarde `protocole-backup`).
- **Pas de journaux bruts, pas de texte de requête ni de réponse, pas de conversation.**
- **Aucune donnée d'une autre appli** (JEFFREY, SwishSnap) : filtrer sur les clés de PROTOCOLE.
- Jours découpés en **Europe/Paris**.
- Une requête passée par LiteLLM puis envoyée au fournisseur ne compte **qu'une fois** : le
  fournisseur derrière n'est qu'une information (`fournisseur`), pas une ligne de plus.

### Route proposée (à adapter à ton installation, dis-moi ce que tu retiens)

`GET https://141.253.109.120/protocole-usage/v1/daily?du=AAAA-MM-JJ&au=AAAA-MM-JJ`
En-tête : `Authorization: Bearer <jeton dédié>`. Période bornée (100 jours au plus).

### Réponse attendue (format déjà lu par l'app, `readServerUsage` dans `packages/core/src/aiUsage.js`)

```json
{
  "schema": 1,
  "fuseau": "Europe/Paris",
  "genere": "2026-12-14T10:00:00+01:00",
  "couvre": { "du": "2026-11-16", "au": "2026-12-14" },
  "jours": [
    {
      "date": "2026-12-08",
      "cle": "texte",
      "modele": "anthropic/claude-sonnet-5-5",
      "type": "texte",
      "fournisseur": "anthropic",
      "requetes": 12, "reussies": 11, "erreurs": 1,
      "jetons_entree": 54000, "jetons_sortie": 9000,
      "cout_estime_usd": 0.21
    },
    {
      "date": "2026-12-08",
      "cle": "voix",
      "modele": "protocole/jeffrey",
      "type": "voix",
      "requetes": 18, "reussies": 18, "erreurs": 0,
      "caracteres": 2400,
      "cout_estime_usd": null
    }
  ],
  "quotas": [
    { "route": "nom lisible de la route", "unite": "requêtes/jour", "limite": 1500, "source": "d'où vient ce chiffre" }
  ],
  "facture": [
    { "fournisseur": "anthropic", "mois": "2026-12", "montant_usd": null, "source": null }
  ]
}
```

(Les nombres ci-dessus sont des exemples de forme, pas des mesures.)

Règles du format :
- une ligne par **jour × clé × modèle × type** (`type` : `texte`, `image`, `web`, `voix`) ;
- `couvre` = la période **réellement** couverte par tes données (si la base ne remonte qu'au
  01/12, écris `"du": "2026-12-01"`) : l'app affiche « indisponible » avant, jamais 0 ;
- une valeur inconnue vaut `null`, jamais 0 (`cout_estime_usd`, `jetons_*`, `caracteres`) ;
- `cout_estime_usd` = coût calculé par LiteLLM au tarif public, **pas** une facture ;
- `quotas` et `facture` : seulement si tu as une **source fiable** (le nom de la source dans
  `source`) ; sinon liste vide. Ne rien estimer.

## Mes questions

1. Quel fournisseur se trouve réellement derrière chaque modèle utilisé par PROTOCOLE
   (texte et voix) ? Y a-t-il une route gratuite ou limitée (quota) ?
2. LiteLLM garde-t-il un historique des requêtes par clé sur ton installation, et depuis quand ?
   (C'est ce qui fixe `couvre.du`.)
3. La voix (`protocole/jeffrey`) tourne-t-elle entièrement sur le serveur (aucun coût à la
   requête) ? Si oui, `cout_estime_usd: null` et `quotas: []` pour elle me conviennent.
4. Les clés de PROTOCOLE (texte et voix) sont-elles **propres à PROTOCOLE**, ou partagées avec
   JEFFREY ou SwishSnap ? Si une clé est partagée, le serveur ne peut pas isoler PROTOCOLE : dis-le
   moi, et dis-moi s'il faut créer des clés séparées (Yoann les saisira dans l'app).
5. Quand l'adresse de la voix est réglée à part dans l'app (champ « adresse » de la voix, différent
   de LiteLLM), la voix passe-t-elle quand même par LiteLLM, ou directement par le service de voix ?
   Dans ce second cas, ses chiffres doivent venir de ce service.
6. Peux-tu fournir le jeton dédié en lecture seule, et me dire comment Yoann le reçoit ? Je prévois
   un champ dans Réglages › Conso, stocké hors sauvegarde comme les autres clés.

## Essais que je ferai dès que la route existe

- une période où tes données manquent en partie (`couvre` plus court) : période affichée, pas de 0 ;
- un jour vu à la fois par le compteur du téléphone et par toi : compté **une seule fois** (ton
  chiffre retenu, celui du téléphone affiché en contrôle) ;
- une tâche automatique (brief du matin, app fermée) : présente dans tes chiffres comme dans les miens.

Merci de me répondre avec : l'adresse retenue, la forme exacte de la réponse (si elle change),
les réponses aux 6 questions, et comment Yoann reçoit le jeton (jamais dans un fichier du dépôt).

## Réponse de Codex (14/12/2026) et suite côté app

Codex a fourni un relevé privé ponctuel (hors Git) : voix observée certains jours, texte non attribuable,
`couvre` à `null`, champs en plus `periode_demandee`, `derniere_entree`, `couverture`. L'app v3.211.0 sait le
lire : voix couverte / observée / indisponible par jour, texte toujours compté par le téléphone, aucune
moyenne tirée des seuls jours observés. Restent chez Codex : la route et le jeton (remis à Yoann hors
sauvegarde). Reste côté app : l'appel à la route et le champ du jeton (hors `DATA_KEYS`), quand ils existeront.
Attribution du texte : à faire par une empreinte de la clé configurée, rapprochée en privé (décision de Yoann).

## Format validé par Codex (14/12/2026), lu par l'app depuis v3.212.0

- `couvre_par_type.texte` et `couvre_par_type.voix`, chacun `{ du, au }`, bornes incluses, heure de Paris ;
  `couvre` global à `null` (lu seulement pour un ancien relevé sans `couvre_par_type`).
- `au` = dernier jour clos et vérifié, au plus tard la veille de la génération ; plage sans trou ; dans la
  plage, un jour sans ligne vaut 0 ; hors plage, une ligne = observé, pas de ligne = indisponible.
- Lignes de la clé `PROTOCOLE-texte` : `cle: "texte"`, `type: "texte"` (photo et outil web compris), `modele`
  tel que LiteLLM le journalise. `texte.du` reste `null` jusqu'au rapprochement du 15/12 ; voix à `null`.

## Route livrée par Codex (16/12/2026), lue par PROTOCOLE v3.214.0

- Rapprochement du 15/12 validé : 2 appels Opus 5.5 réussis sous `PROTOCOLE-texte` (07:33:31 versement
  au carnet, 18:19:56 photo d'un plat), autant que le compteur du téléphone, jetons identiques.
  `couvre_par_type.texte = 2026-12-15 → 2026-12-15` ; voix toujours en données observées.
- Route : `GET https://141.253.109.120/protocole-usage/v1/daily?du=AAAA-MM-JJ&au=AAAA-MM-JJ`, bornes
  incluses, heure de Paris, 100 jours au plus, schéma 1, `Authorization: Bearer <jeton de consultation>`.
  Export chaque jour à 6 h (Paris). Sans jeton : 401 (vérifié depuis le Mac, certificat valide).
- Jeton saisi à la main dans Réglages › Conso, jamais dans Git, le chat ni un journal.
- Côté app : `apps/perso/src/lib/usageServer.js` demande du lundi d'il y a quatre semaines à
  aujourd'hui, garde le dernier relevé valide (`usageServer`, hors export), relevé redemandé à
  l'ouverture de Conso s'il date de plus d'une heure.
- Questions ouvertes pour Codex : `texte.au` avance-t-il seul à chaque export de 6 h ? Codes renvoyés
  pour un jeton faux (401 ?), une période de plus de 100 jours (400 ?), trop de demandes (429 ?).

## Réponses de Codex (16/12/2026, après le test sur le S25)

- `couvre_par_type.texte.au` reste au dernier jour validé jusqu'au rapprochement de la journée suivante ;
  l'export de 6 h actualise les données. Lignes texte après `au` : affichées « observées » (v3.215.0).
- Codes : 401 jeton absent, faux ou révoqué ; 400 dates mal formées, inversées, une seule borne ou plus de
  100 jours inclus ; 503 relevé indisponible. Pas de 429 propre au service PROTOCOLE.
