# Les quatre douleurs dans JEFFREY : contrat (24/12/2026)

Demande de Yoann : « tout comme le genou je dois pouvoir lui dire à la voix ou bien qu'il lise directement sur
protocole. en gros les autres douleur doivent etre traité par jeffrey comme le genou ».

**État** : contrat validé par Yoann le 24/12/2026 (règle du brief et seuil d'alerte, par formulaire), puis codé côté PROTOCOLE et installé le même jour (v3.226.0, commit `d73a8ec`). JEFFREY : à coder (§7).
**Exemples** : `exemples-pont-quatre-douleurs.json`, les réponses réelles du code de PROTOCOLE, à prendre comme données de test
(`apps/perso/test/snapshots/`, vérifiées par `apps/perso/test/pontDouleurs.test.mjs`).
**Précisé en codant** : §2 (`reste: "rien"` seul, phrases de relecture), §3 (`signes_a_surveiller`), §4 (`resume` à `null`), §6 (jours concernés, `a_eviter` vide).
Il remplace la partie 3 (« À décider plus tard ») de `2026-12-23-bilan-douleurs.md` et complète le signal de santé de
`2026-12-11-proactivite-sante-rythme.md`. Toutes les valeurs d'exemple sont inventées.

Zones : `genou`, `dos` (bas du dos), `achille` (tendon d'Achille), `coude`.
**Les règles du genou ne changent pas** : `noter_genou`, `corriger_genou`, son rouge (6 et plus, ou pas revenu à la base
sous 24 h), ses séances écartées. La question du retour à la base ne se pose que pour lui.

## 1. Vue d'ensemble

| Ce que JEFFREY fait avec le genou | Pour le dos, l'Achille et le coude |
|---|---|
| Noter à la voix : `noter_genou` | `noter_douleurs`, les quatre zones en une phrase (§2) |
| Corriger ou effacer, 7 derniers jours : `corriger_genou` | `corriger_douleur` (§3) |
| Lire : `genou` dans les sujets du pont | `douleurs_zones` dans les mêmes sujets (§4) |
| Enchaîner le brief : `brief_du_jour: "a_faire"` | Le même champ, une seule fois (§5) |
| Alerte : diffusion `PROTOCOLE_SANTE`, `zone: "genou"` | La même diffusion, avec `zone: "dos"`, `"achille"` ou `"coude"` (§6) |
| Retenir la plus haute douleur du jour déjà dite | Pareil, **par zone** (§6) |

## 2. Noter à la voix : `noter_douleurs`

Action de `agir`, relue puis écrite après « oui », avec jeton, comme `noter_genou`. Aujourd'hui seulement.

| Paramètre | Valeur | Sens |
|---|---|---|
| `dos`, `achille`, `coude`, `genou` | entier de 0 à 10 | La note **dite** par Yoann. 0 seulement s'il dit que cette zone ne fait pas mal |
| `retour_base` | booléen | Genou seulement, demandé si sa note dépasse 0 |
| `rien` | `true` | « Rien ne fait mal » : les quatre zones à 0. Seul paramètre dans ce cas |
| `reste` | `"rien"` | « Le reste, ça va » : les zones pas encore notées aujourd'hui sont à 0, genou compris. Accepté seul si une zone est déjà notée aujourd'hui |
| `reste` | `"inconnu"` | La question a été posée, Yoann n'a pas répondu ou ne sait pas : ces zones restent non notées |

Exemples :

| Yoann dit | Paramètres |
|---|---|
| « dos 4, coude 2 » | `{ "dos": 4, "coude": 2 }` |
| « dos 4, le reste ça va » | `{ "dos": 4, "reste": "rien" }` |
| « rien ne fait mal » | `{ "rien": true }` |
| « genou 3, revenu à la base, et le dos à 5 » | `{ "genou": 3, "retour_base": true, "dos": 5 }` |

Règles de JEFFREY :
- Une note n'est **jamais déduite**. « J'ai un peu mal au dos » ou « 4 ou 5 » : demander un chiffre.
- Une zone dont Yoann n'a pas parlé n'est **jamais** envoyée à 0. `reste: "rien"` ou `rien: true` seulement s'il l'a dit.
- « J'ai mal au tendon » : demander lequel (genou ou Achille).
- Une séance d'escalade notée avec une gêne au coude (`gene` de `noter_seance_faite`) n'est pas une douleur du matin : ne
  pas la recopier.

### Relecture (`verifier: true`)

Tout est là : `{ ok: true, resume, jeton }`. `resume` dit chaque zone écrite et ce qu'elle remplace :
« Noter le dos à 4 sur 10 et le coude à 2 sur 10 aujourd'hui, à la place de 5 sur 10 pour le coude ».
Les zones laissées non notées sont dites à la fin : « ; pas noté : le tendon d'Achille et le genou ».

Il manque une réponse : `{ ok: false, raison, besoin, zones? }`, rien n'est écrit. `raison` est une phrase prête.

| `besoin` | Quand | Ce que JEFFREY fait |
|---|---|---|
| `zones` | Aucune zone, ni `rien` | Demander où et combien |
| `note` | Note absente, décimale ou hors de 0 à 10 | Demander un entier de 0 à 10 pour la zone citée dans `zones` |
| `reste` | Le matin, avant le brief, si le genou n'est ni dit ni déjà noté (§5). `zones` : celles qui manquent, genou en dernier, par exemple `["achille", "genou"]` | Poser **une** question : « Et l'Achille et le genou, Monsieur ? », puis rappeler l'outil avec les notes dites, `reste: "rien"` ou `reste: "inconnu"` |
| `retour_base` | Genou au-dessus de 0 sans `retour_base` | Même question qu'aujourd'hui |

PROTOCOLE demande dans cet ordre, une chose à la fois. JEFFREY renvoie à chaque rappel tout ce qui a déjà été dit.

### Écriture (`verifier: false`)

`{ fait: true, resume, brief_du_jour?, signes_a_surveiller? }`, ou `{ fait: false, raison }` comme aujourd'hui.
- Seules les zones dites (et `reste` ou `rien`) sont écrites. Les notes déjà là pour les autres zones restent.
- `signes_a_surveiller` : l'alarme, présente quand une des quatre zones (genou compris, aussi avec `noter_genou` et
  `corriger_genou`) est notée **9 ou 10** aujourd'hui, comme à l'écran (v3.227.0, choix de Yoann après son essai ; avant : 7, sans
  le genou). Note, « va voir un médecin aujourd'hui », puis signes graves. JEFFREY le dit après `resume`, tel quel.
  À 7 ou 8 : ni médecin, ni urgences, ni 15 ; l'alerte du §6 reste à 7.
  Ce n'est pas l'avertissement « ceci n'est pas un avis médical », que Yoann ne veut plus.

## 3. Corriger ou effacer un jour : `corriger_douleur`

| Paramètre | Valeur |
|---|---|
| `zone` | `dos`, `achille` ou `coude` (genou : `corriger_genou`, inchangé) |
| `douleur` | entier de 0 à 10, dit par Yoann |
| `effacer` | `true`, à la place de `douleur` |
| `jour` | `aujourdhui` (défaut), `hier`, ou une date des 7 derniers jours ; jamais un jour à venir |

- Mêmes limites que `corriger_genou`, même relecture : « Corriger le dos hier : 3 sur 10, au lieu de 5 sur 10 ».
- Un matin d'avant le 24/12/2026 n'a qu'un mot : « au lieu de moyen ».
- `douleur: 0` veut dire « ça ne faisait pas mal ». `effacer` veut dire « pas noté ce jour-là ». JEFFREY ne confond pas les deux.
- Effacer une zone ne touche pas aux autres : leurs notes, leurs 0 et leurs anciens mots restent. Effacer celle d'aujourd'hui rouvre
  le bilan à l'écran pour cette zone. Effacer la dernière zone notée d'un jour retire le bilan de ce jour.
- Refus (`raison`) : rien à effacer, rien ne change, jour hors limite. `besoin` : `zones` ou `note`.
- Corriger **aujourd'hui** à 9 ou 10 rend aussi `signes_a_surveiller`.
- Une correction ne lance jamais le brief. Elle peut déclencher l'alerte du §6 si c'est la note la plus récente.

## 4. Lire

Une note saisie à l'écran ou à la voix se lit pareil. JEFFREY ne redemande pas une zone déjà notée aujourd'hui.

### Champ `douleurs_zones`

Dans `sport_du_jour`, `forme`, `brief`, `semaine` et `point`, à côté de `genou` :

```json
"douleurs_zones": {
  "dos": {
    "aujourdhui": { "note": 4 },
    "hier": { "note": 6 },
    "resume": {
      "derniere_note": 4, "derniere_date": "2026-12-28",
      "moy_7j": 4.8, "moy_7j_precedents": 5.5, "jours_7_ou_plus_14j": 1
    }
  },
  "achille": { "aujourdhui": { "note": 0 }, "hier": null, "resume": { "…": "…" } },
  "coude": { "aujourdhui": null, "hier": { "mot": "moyen" }, "resume": { "…": "…" } },
  "a_consulter": ["Bas du dos : 7/10 ou plus 3 matins de suite. Prends rendez-vous avec ton médecin ou ton kiné."]
}
```

- `{ "note": 0 }` : Yoann a dit que ça ne fait pas mal. `null` : **pas noté**, à dire « pas noté », jamais « zéro ».
- `{ "mot": "moyen" }` : matin d'avant le 24/12/2026. Ne pas le changer en chiffre ; il ne compte pas dans les moyennes.
- `resume` : `null` si la zone n'a aucune note sur 14 jours. Moyennes sur les jours notés seulement.
- `a_consulter` : présent seulement s'il y a lieu. À dire une fois dans la journée, pas à chaque lecture.

Dans `jour` : `douleurs_zones: { dos: { note: 4 }, achille: null, coude: { mot: "moyen" } }`, à côté de `genou`.
Dans `periode` : `dos`, `achille`, `coude` (nombre), ou `dos_mot` pour un ancien matin, sur la ligne du jour, à côté de
`genou` ; et `dos`, `achille`, `coude` (`{ moyenne, min, max, jours }`) dans `totaux_et_moyennes`.

Quand aucun bilan n'est rempli, PROTOCOLE garde déjà les notes de la veille, un seul jour de plus. Avec un bilan incomplet, cette règle
est **étendue zone par zone** : une zone non dite garde sa note de la veille pour adapter la séance. JEFFREY ne présente pas cette note comme celle du jour.

`manque` ne change pas (« nuit », « pesée », « genou ») : un ancien JEFFREY annoncerait sinon des manques inconnus.

### Consignes de lecture

PROTOCOLE les ajoute dans `regles`, que JEFFREY transmet déjà à son modèle. Il n'y a donc **rien à recopier dans JEFFREY**,
sauf dans la description de l'outil de lecture (§7). Elles reprennent celles de `2026-12-23-bilan-douleurs.md`, que JEFFREY n'a pas :

- `adaptation` (une ligne de `propositions`) : dire la phrase ou la résumer, sans inventer une autre adaptation ;
- `adaptee_douleur` (séance passée) : un exercice de `retires` n'est **pas** « sauté », ne pas le reprocher ;
- `adapte: true` (exercice) : ni baisse, ni tendance, ni plateau à commenter. Un vrai record compte ;
- `soin` (exercice) : un soin de la zone citée. Ni ajout de Yoann, ni objectif de charge, ni record, ni tendance ;
- `a_eviter` pour ces trois zones veut dire « déconseillé » : Yoann décide ;
- pas de diagnostic ; `a_consulter` et `signes_a_surveiller` se disent, sans rien ajouter.

## 5. Le brief du matin

**Choix de Yoann (24/12/2026)** : « le brief part dès quand je dis que le genou est dans sa base ou base c'est ce que je dois inscrire en
dernier ». Le genou se note en dernier ; sa réponse sur la base, oui ou non, fait partir le brief.

Le matin (5 h à midi, brief pas encore fait, brief activé) :

| Ce que Yoann dit | Ce qui se passe |
|---|---|
| Le genou, seul ou avec d'autres zones | Aucune question sur le reste. Relecture, « oui », brief |
| D'autres zones, sans le genou | PROTOCOLE répond `besoin: "reste"`. JEFFREY demande les zones manquantes **une seule fois**, genou en dernier, puis sa base s'il dépasse 0. Relecture, « oui », brief |
| « Je ne sais pas », « plus tard » ou rien à cette question | `reste: "inconnu"` : relecture de ce qui est dit, « oui », brief |
| « Rien ne fait mal » | Les quatre zones à 0, genou compris. Relecture, « oui », brief |

- Si le genou est déjà noté aujourd'hui, PROTOCOLE ne demande pas le reste non plus.
- Une zone non dite ne bloque jamais le brief. Elle y est dite « pas notée », jamais 0.
- Un genou à 0 est à sa base : la question ne se pose pas, comme aujourd'hui.
- La réponse de l'écriture porte `brief_du_jour: "a_faire"` : JEFFREY enchaîne le brief dans la conversation.
- `noter_genou` (ancien JEFFREY) fait partir le brief tout de suite, comme aujourd'hui.
- **Jamais deux briefs** : `brief_du_jour` n'est là que si le brief n'est pas fait. JEFFREY garde ses protections du genou, et
  les étend à `noter_douleurs` : pendant une minute, le signal « brief prêt » de l'application ouverte est ignoré ; et le brief
  du jour est pris une seule fois (`recu`). Une zone ajoutée ou corrigée après ne le relance pas.
- **Jamais bloqué** : `reste: "inconnu"` est toujours accepté. Si Yoann répond « non » à la relecture, rien n'est écrit et rien ne
  part, comme pour le genou ; « mon brief » reste possible à tout moment.
- **À l'écran** : rien ne change, le brief part quand le bilan est complet. Un bilan commencé à la voix y est repris, avec ses
  notes, et les zones manquantes restent à remplir.
- **Hors du matin**, ou brief déjà fait : PROTOCOLE ne demande jamais le reste.

## 6. L'alerte quand une douleur monte

**Choix de Yoann (24/12/2026)** : **7 et plus** pour le dos, l'Achille et le coude. C'est le palier où PROTOCOLE déconseille déjà des
séances. Le genou garde sa règle : 6 et plus, ou pas revenu à la base. (Une réponse « 6 et plus » du même jour est annulée par lui.)

`a_eviter` d'aujourd'hui ne cite que les séances encore possibles à cette heure, et le basket seulement s'il est prévu ce jour-là (règle
déjà en place pour le genou). Il peut donc être vide : JEFFREY dit alors l'`adaptation` si elle est là, sinon seulement la note.

- Même diffusion `PROTOCOLE_SANTE`, même permission, envoyée même sans casque, après chaque note enregistrée à l'écran ou à la voix.
- **Une diffusion par zone** au seuil, la plus douloureuse d'abord. Seulement si la note est nouvelle ou changée, si c'est la
  plus récente de cette zone, et si elle date d'aujourd'hui ou d'hier (au-delà, elle ne change plus aucune séance).

```json
{
  "date": "2026-12-28", "heure": "15:02",
  "zone": "dos",
  "douleur": 8,
  "douleur_precedente_du_jour": 4,
  "etat": "rouge",
  "raison": "douleur 8/10",
  "consequence": {
    "aujourdhui": {
      "date": "2026-12-28",
      "a_eviter": [{ "type": "Basket", "raison": "Dos 8/10 : sauts et changements de direction déconseillés." }],
      "adaptation": { "type": "Lower A", "phrase": "Séance adaptée (Dos 8/10) : Presse à cuisses à la place de Squat sur sécurités, …" }
    },
    "demain": { "date": "2026-12-29", "a_eviter": [] }
  }
}
```

Différences avec le genou : `zone` ; pas de `base_ok` ni de `base_ok_precedente_du_jour` ; `adaptation` en plus, facultatif
(première séance proposée, si la douleur la change). `brief_du_jour: "a_faire"` et `essai: true` ont le même sens.

Ce que JEFFREY fait, comme pour le genou, mais **par zone** :
- `brief_du_jour: "a_faire"` : pas d'alerte, le brief le dira ;
- première alerte du jour pour cette zone : la dire. Note plus haute que celle déjà dite : « s'aggrave ». Égale ou plus basse : rien ;
- la plus haute note déjà dite est retenue par date **et par zone**. Un dos à 8 déjà dit ne fait pas taire un coude à 7, et une
  zone ne remplace pas l'alerte en attente d'une autre ;
- plusieurs zones en attente : une seule phrase, et les séances à éviter dites une seule fois. `a_eviter` réunit toutes les
  causes : ne jamais dire « à cause du dos » ;
- mots : comme le genou, « votre dos est au rouge, 8 sur 10 », « votre tendon d'Achille », « votre coude » ;
- mêmes règles que le genou pour le quota, la séance en cours, la nuit, la réunion, l'appel et la voiture ;
- une séance déjà ouverte n'est **pas** réadaptée. JEFFREY ne dit pas qu'elle l'est.

## 7. À faire dans JEFFREY

Relevé dans le code le 24/12/2026, en lecture seule.

| Fichier | À faire |
|---|---|
| `ProtocoleAction.kt` | Ajouter `noter_douleurs` et `corriger_douleur` au catalogue, à la définition de l'outil et aux phrases d'accusé ; `needsResult` : `zones`, `note`, `reste`. Le texte actuel de `douleur` parle du genou, d'où `note` ici |
| `ProtocoleAction.kt`, `check` | Lire `zones` avec `besoin` ; à l'écriture, lire `signes_a_surveiller` et le dire après `resume` |
| `ActionSuite.kt` | Noms des deux actions (« les douleurs », « la correction de la douleur ») |
| `ConversationModel.kt`, `SessionRuntime.kt`, `MorningBrief.kt` | `voiceKneeAt` et `kneeNoted` : aussi pour `noter_douleurs`. N'enchaîner le brief que si la réponse porte `brief_du_jour: "a_faire"` |
| `ProactifSante.kt`, `signal` | Accepter les quatre zones ; `verdict` par zone |
| `ProactifEtat.kt` | Plus haute note par date et par zone, sans perdre celles du genou déjà gardées |
| `Guetteur.kt`, `Proactif.kt` | Un sujet par zone, phrases regroupées |
| `Reglages.kt` | « le genou » devient « les douleurs » |
| `ProtocoleTool.kt` | Descriptions des sujets : ajouter dos, tendon d'Achille, coude |
| `BriefTool.kt` | Phrase de conclusion : les douleurs, pas seulement le genou |
| `CartesAppli.kt` | Écran verrouillé : ces douleurs n'y sont jamais montrées, comme le genou |
| `secours/Sante.kt` | Vérifier que « j'ai mal au dos, 4 sur 10 » arrive bien à `noter_douleurs` quand le mode secours est éteint |

## 8. Anciennes et nouvelles versions ensemble

`pont` reste 1. Nouvelles valeurs de `BRIDGE_CAPACITES` : `douleurs_voix` (§2 et §3), `douleurs_zones` (§4), `signal_sante_zones` (§6).

| Cas | Ce qui se passe |
|---|---|
| Ancien JEFFREY, nouveau PROTOCOLE | `noter_genou`, `corriger_genou`, brief et alerte du genou inchangés. Une alerte d'une autre zone est ignorée (`signal` n'accepte que `genou`). `douleurs_zones` et ses consignes arrivent quand même au modèle |
| Nouveau JEFFREY, ancien PROTOCOLE | `noter_douleurs` et `corriger_douleur` répondent l'erreur `inconnu`. JEFFREY passe par `noter_genou` si seul le genou est dit ; sinon il dit que PROTOCOLE est trop ancien et que rien n'est noté |
| `douleurs_zones` absent | Lire `douleurs` (texte de la séance du jour). Absent aussi : « pas noté », jamais « aucune douleur » |

JEFFREY n'appelle pas `version` aujourd'hui : l'erreur `inconnu` suffit comme test, comme pour `semaine`. Les capacités servent s'il
préfère le savoir avant.

## 9. Dans PROTOCOLE (étape 2, codé le 24/12/2026)

- Aucune clé nouvelle. Un bilan incomplet se range dans la ligne de `painLog` du jour, avec un champ en plus (`partiel: true`) ; une zone
  dite 0 y est écrite à 0, une zone absente veut dire « pas notée ». Le bilan complet garde sa forme.
- Effacer une zone d'un bilan complet le rend `partiel` : les autres zones absentes y sont d'abord écrites à 0, sinon elles deviendraient
  « pas notées ». Dans un ancien bilan en mots, les mots restent.
- Un bilan `partiel` n'est pas « rempli » pour l'écran. Pour une zone non dite, la note de la veille compte, un seul jour (`painState`, aujourd'hui
  par bilan entier).
- `douleurs_zones` reste court : JEFFREY garde ses lectures dans 16 000 caractères, et `semaine` a son propre plafond.
- `painLog` rejoint les clés que l'application ouverte relit quand le pont a écrit.
- L'alerte à l'écran part quand le bilan **et** le genou sont enregistrés, pour que `brief_du_jour` soit juste.
- `MorningCheck.jsx` : la note du genou et sa base sont déjà en dernier, juste avant « Valider », et le genou est écrit après les autres
  zones. Le bouton « Genou » passe en dernier dans la liste des zones.
- `SanteSignalTestReceiver` : choix de la zone pour les essais, `--es zone dos` (`achille`, `coude` ; genou par défaut).

## 10. À vérifier en réel

1. Le matin, « dos 4, coude 2 » : une question sur l'Achille et le genou, une relecture, un « oui », un seul brief.
   « Genou 2, revenu à la base » seul : aucune question sur le reste, le brief part après « oui ».
2. « Je ne sais pas » à cette question : le brief part et dit que ces zones ne sont pas notées.
3. « Rien ne fait mal » : quatre zones à 0 après « oui », puis le brief.
4. Bilan fait à l'écran, puis « comment va mon dos ? » : la bonne note, sans redemander.
5. L'après-midi, « le coude est à 7 » : aucune question sur le reste, puis l'alerte une seule fois. À 6 : aucune alerte.
6. « Efface le dos d'hier » : le jour redevient « pas noté », pas 0.
