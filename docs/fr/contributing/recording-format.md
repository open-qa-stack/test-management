# Format des enregistrements

[English](../../en/contributing/recording-format.md) · **Français**

Un enregistrement contient les échanges entre le runtime du modèle et un serveur de modèle, pour qu'une session puisse être rejouée sans modèle. C'est ce qui permet aux tests du harnais de tourner vite, hors ligne et gratuitement : ils ne font jamais que rejouer des enregistrements.

Un enregistrement est un fichier JSON. `parseRecording` en lit un et refuse tout ce qui ne correspond pas à la version 1 du format.

```json
{
  "formatVersion": 1,
  "origin": { "kind": "recorded", "model": "qwen/qwen3-coder-30b", "server": "LM Studio 0.4.28", "recordedOn": "2026-11-12" },
  "exchanges": [
    {
      "request": { "model": "qwen/qwen3-coder-30b", "messages": [{ "role": "user", "content": "…" }], "tools": ["get_inventory"] },
      "response": { "object": "chat.completion", "choices": ["…"] }
    }
  ]
}
```

## Champs

| Champ | Description |
|---|---|
| `formatVersion` | `1`. Un format ultérieur prendra un autre numéro. |
| `origin` | D'où vient l'enregistrement ; voir [Origine](#origine). |
| `exchanges` | Les requêtes et les réponses, dans l'ordre où elles ont eu lieu. |
| `exchanges[].request` | Ce qui identifie la requête : `model`, `messages` et les noms des outils offerts, `tools`. |
| `exchanges[].response` | Le corps de la réponse chat completion, tel que le serveur l'a envoyé. |

### Messages

Un message garde :

- son `role` ;
- son `content` : `null` quand il n'en a pas, une liste de parties quand il en a plusieurs ;
- s'il est présent, `toolCallId` : l'appel auquel répond un résultat d'outil ;
- s'il est présent, `toolCalls` : chacun avec `id`, `name` et `arguments`, sous forme de la chaîne JSON écrite par le modèle.

### Parties

Une partie est soit :

- un texte : `{ "type": "text", "text": "Here is a screenshot:" }` ;
- une image, gardée par le SHA-256 de ses octets et sa taille, jamais par son contenu : `{ "type": "image", "mimeType": "image/png", "sha256": "…", "width": 1280, "height": 800 }`.

La passerelle ne lit que des images PNG données en base64 ; une requête avec toute autre partie est refusée.

## Origine

| `kind` | Champs | Sens |
|---|---|---|
| `recorded` | `model`, `server`, `recordedOn` (`YYYY-MM-DD`) | Capturé sur un vrai serveur de modèle en mode `record`. |
| `handwritten` | `purpose` | Écrit pour un scénario de test ; aucun modèle ne l'a produit. |

Les enregistrements écrits à la main des tests sont produits en enregistrant un serveur de modèle scripté, pour que leurs requêtes soient exactement celles qu'envoie le runtime. Pour les réécrire :

```sh
pnpm recordings:update
```

## Comment une requête est appariée

Au rejeu, une requête est réduite de la même façon, puis appariée au premier échange inutilisé dont la `request` est identique.

- Tout le reste du corps de la requête est ignoré, y compris la date et l'heure courantes que le runtime Copilot ajoute aux messages utilisateur.
- Une requête sans correspondance est une erreur de rejeu qui la décrit par son rang et son dernier message. Elle n'est jamais envoyée à un modèle.

Un enregistrement suit les requêtes d'une version donnée du runtime Copilot. Quand une mise à jour les change, les enregistrements sont produits à nouveau.

## Ce qu'un enregistrement ne contient jamais

- **Aucune clé d'API.** Les clés sont envoyées par la passerelle dans un en-tête, et les en-têtes ne sont pas enregistrés.
- **Vérifié par les tests.** Les tests vérifient que chaque enregistrement qu'ils livrent ne contient ni clé, ni en-tête d'autorisation, ni chemin absolu d'une machine.
- **Les noms, c'est à vous.** Tenir les noms de vraies entreprises ou personnes à l'écart d'un enregistrement revient à qui l'enregistre.
