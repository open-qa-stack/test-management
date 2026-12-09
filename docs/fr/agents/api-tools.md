# L'outil qui appelle une API

[English](../../en/agents/api-tools.md) · **Français**

Certaines applications s'explorent mieux par leur API que par leurs écrans. L'outil d'API permet à un agent d'envoyer une requête, de lire la réponse, et de récupérer les lignes d'un test Playwright qui envoient la même requête : ce qu'il apprend se transforme directement en code de test.

## Un premier aperçu

L'agent crée un client avec un `POST` sur `customers`. L'outil l'envoie, puis répond avec le numéro de l'appel, le statut, le corps, et ce `code` :

```ts
const response3 = await request.post("customers", { data: { name: "Oqas Ada", password: `${process.env.SHOP_PASSWORD!}` } });
const body3 = await response3.json().catch(() => undefined);
```

Ici, l'appel est l'action 3, et le mot de passe du compte de test est lu dans sa variable, jamais écrit en clair.

## Obtenir l'outil

`apiTools(applications, access)` donne à une session un outil pour chaque application qui a une API dans son environnement : `<application>_call_api`.

Un agent appelle l'API avec cet outil comme il agit sur une interface avec les [outils du navigateur](browser-tools.md). Chaque appel qui a obtenu une réponse est une **action**, numérotée, qu'un plan cite dans les étapes qu'il accomplit, et son résultat donne les lignes d'un test qui le refont.

## Un appel

L'agent donne :

- la `method` : `GET`, `HEAD`, `OPTIONS`, `POST`, `PUT`, `PATCH` ou `DELETE` ;
- le `path`, relatif à l'adresse de l'API ;
- la `query`, les `headers` et le `body` JSON dont il a besoin ;
- `api`, pour désigner l'API parmi plusieurs de l'environnement.

L'outil répond avec :

| Champ | Ce qu'il contient |
|---|---|
| `action` | Le numéro de l'appel. |
| `status` | Le statut HTTP. |
| `location` | Où se trouve un enregistrement créé, relatif à l'adresse de l'API quand il y est. |
| `body` | Le JSON répondu, ou son texte. Au-delà de 20 000 caractères il est coupé, et `truncated` le signale. |
| `changing` | Pour un appel qui lit — `GET`, `HEAD` ou `OPTIONS` —, que l'outil refait aussitôt : les chemins des valeurs du corps qui ont changé entre les deux, comme `timestamp` ou `items.0.updatedAt`, 20 au plus. Un test ne les attend jamais. |
| `code` | Les lignes d'un test qui refont l'appel avec la fixture `request` de Playwright, et lisent sa réponse JSON. |

Quelques précisions sur `code` :

- Une réponse sans corps, comme peut l'être un refus pour trop de requêtes, se lit comme `undefined`. L'assertion du statut qui suit indique le statut qu'a répondu l'API, pas une erreur de JSON.
- Le chemin n'a pas de barre oblique initiale. Le projet de test donne l'adresse de l'API comme `baseURL`, terminée par une barre oblique, et Playwright garde son chemin, comme `/api/`, qu'une barre oblique initiale ferait disparaître.

Un appel qui n'a pas obtenu de réponse — connexion refusée, ou attente au-delà de `timeoutMs`, 15 secondes par défaut — renvoie une `error` qui nomme l'adresse où l'API était attendue.

## Des valeurs jamais écrites en clair

Une chaîne d'un appel peut contenir des marqueurs. L'outil les remplace avant d'envoyer, et son code les lit là où un test les trouve :

| Marqueur | Représente | Dans le code |
|---|---|---|
| `{{demo.username}}`, `{{demo.password}}` | un identifiant du compte de test `demo` de l'application | `process.env.<variable>!`, la variable que nomme la configuration |
| `{{3.id}}`, `{{3.items.0.id}}` | une valeur du corps qu'a répondu l'action 3 | `body3.id`, `body3.items[0].id` |

Un marqueur qui ne nomme aucun compte déclaré, aucun champ `username` ou `password`, aucune action antérieure, ou aucune valeur de son corps, est refusé avant tout envoi.

Ce que répond l'outil ne montre jamais le mot de passe d'un compte, ni un secret que liste `access.secrets`.

## Ce qu'un appel peut faire

- **Environnement `read-only`** (par défaut). Les méthodes qui écrivent — `POST`, `PUT`, `PATCH` et `DELETE` — sont refusées avant tout envoi, avec ce qu'il faut faire à la place : lire ce que répond l'API, noter ce dont l'opération a besoin.
- **Environnement `read-write`.** Un appel peut écrire. `DELETE` ne supprime qu'un enregistrement que la session a créé : un enregistrement pour lequel un `POST` ou un `PUT` a répondu `2xx`. Il est retrouvé par l'endroit qu'indiquait sa réponse (`location`), par un identifiant que donne son corps — `id`, ou un champ qui se termine par `Id` ou `_id` — sous son chemin, ou, pour `PUT`, à son chemin. Un enregistrement supprimé n'est plus à la session de le supprimer.
- **Comptes de test.** Un compte de test est celui avec lequel chaque test se connecte, et l'outil ne peut pas savoir ce qu'un appel en modifie.
  - Un appel agit en tant qu'un compte quand il lit une valeur de la réponse d'un appel qui a envoyé les identifiants de ce compte, ou d'un appel qui a agi en tant que lui.
  - Pour chaque compte, le premier de ces appels qui écrit et reçoit une réponse `2xx` obtient une `note` avec sa réponse : ce qu'il a modifié du compte lui-même, ou de ce à quoi le compte est lié, chaque test le trouvera modifié. L'agent relit ce que donne le compte, remet ce qui diffère, et essaie ce qui ne peut être remis avec un compte qu'il crée, là où l'application permet l'inscription.
  - La description de l'outil le dit dès le départ, quand l'application déclare un compte.

## Une seule numérotation avec le navigateur

Les outils comptent leurs propres appels à partir de 1. Un harnais qui numérote aussi les actions du navigateur donne `access.number`, pour qu'un appel et un clic partagent une même numérotation, et qu'un plan cite les deux de la même façon.
