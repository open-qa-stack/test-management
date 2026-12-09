# Pourquoi Open QA Stack

[English](../en/why-open-qa-stack.md) · **Français**

Les équipes qui veulent aujourd'hui des tests de bout en bout écrits par l'IA prennent en général l'une de trois voies. Chacune règle une partie du problème. Open QA Stack reprend ce qui marche dans chacune et ajoute ce qui manque : **des preuves avant qu'un test soit gardé, et des personnes avant qu'il soit fusionné.**

<p align="center">
  <img src="../assets/fr/three-roads.svg" width="100%" alt="Une comparaison entre un agent de code avec un navigateur, une plateforme pilotée par intention, des tests écrits à la main et Open QA Stack sur sept points : rapide à écrire, vérifié sur preuves avant qu'un test soit gardé, tourne dans votre pipeline sans modèle, aucune régression masquée par l'auto-réparation, ni doublons ni données laissées, des tests à vous, et la raison de chaque test gardée. Seul Open QA Stack coche les sept.">
</p>

## Les trois voies habituelles

### Un agent de code avec un navigateur

Vous donnez un navigateur à un agent de code généraliste — par un serveur d'outils de navigation, ou par les agents de test fournis avec Playwright — et vous lui demandez des tests. Il est rapide, il écrit du vrai code Playwright, et les premiers tests sont souvent bons.

Mais l'agent est le seul juge de son propre travail. Sur toute une suite, les mêmes défauts reviennent :

- un localisateur deviné d'après le nom d'un bouton plutôt que lu sur la page ;
- une assertion affaiblie jusqu'à ce qu'elle passe, ou une qui ne peut que passer — elle attend le texte même par lequel l'élément a été trouvé ;
- un test qui échoue à cause de l'application, « corrigé » en attendant l'erreur ;
- le même parcours écrit cinq fois sous cinq noms ;
- des enregistrements créés pendant l'exécution et jamais supprimés, si bien que la deuxième exécution échoue ;
- rien de gardé sur la raison d'être d'un test, sur ce qui a été écarté, ni sur qui a décidé.

Une consigne peut demander que rien de tout cela n'arrive. Rien ne vérifie que c'est le cas.

### Une plateforme pilotée par intention

Vous écrivez les tests comme des intentions en langage courant — *« se connecter, chercher un client, vérifier que sa fiche s'ouvre »* — et un modèle interprète chaque étape à chaque exécution, en réparant ce qui a changé dans la page.

Il n'y a pas de code à maintenir, et tout le monde peut écrire un test. Le prix se paie à chaque exécution :

- le modèle est dans la boucle à chaque fois : chaque exécution coûte des jetons et du temps, et deux exécutions du même test peuvent ne pas faire la même chose ;
- une étape qui se répare seule peut masquer une régression : si le bouton a bougé parce que l'application est cassée, le test passe quand même ;
- les tests vivent dans le format de la plateforme : vous ne pouvez ni les lire dans une pull request, ni les lancer dans votre propre pipeline sans elle, ni partir avec.

### Des tests écrits à la main

Un ingénieur QA écrit des tests Playwright. Ils se relisent, ils sont déterministes, et ils sont à vous. Ils sont aussi lents à écrire et à tenir à jour — c'est pourquoi il n'y en a jamais assez.

## Ce que fait Open QA Stack à la place

**Les agents écrivent le code une fois. Un harnais le vérifie contre ce qui a vraiment été vu. Des personnes décident. Le résultat est du Playwright, exécuté sans aucun modèle.**

<p align="center">
  <img src="../assets/fr/harness.svg" width="100%" alt="Un agent soumet un plan ou un test. Le harnais le vérifie contre ce qui a vraiment été vu dans l'application. Quand il refuse, l'agent reçoit un code et une raison, par exemple TEST-TAUT : l'assertion ne peut que passer, et recommence. Quand il accepte, le test, son plan et son verdict vont dans votre dépôt, sur une branche.">
</p>

- **Les agents font le travail d'une équipe QA**, chacun avec une seule tâche : cartographier vos applications, planifier des scénarios niveau par niveau de la pyramide des tests, écrire chaque test et ses page objects, relire le test contre son plan et contre votre charte. [Au cœur d'une session](how-it-works.md) les présente tous.
- **Un harnais se tient entre les agents et votre dépôt.** Chaque plan et chaque test passe par lui, et il refuse sur preuves, avec un code et une raison que l'agent doit traiter. Quelques-uns de ses quelque quatre-vingt-dix contrôles :

  | Code | Ce qu'il refuse |
  |---|---|
  | `PLAN-LOCATOR` | Une étape qui ne cite aucune action réellement faite par un outil du navigateur pendant la session. |
  | `PLAN-EXISTING` | Un scénario qu'un test existant vérifie déjà, avec les mêmes étapes et les mêmes valeurs. |
  | `TEST-TAUT` | Une assertion qui ne peut que passer : elle attend le texte par lequel son propre localisateur a trouvé l'élément. |
  | `TEST-STALE` | Un test qui écrit des données et attend un texte fixe qu'une deuxième exécution trouverait en double. |
  | `PROPOSE-CAUSE` | Un échec imputé à l'application sans qu'une vérification de l'application ait échoué pour le montrer. |
  | `PROPOSE-EARLY` | Un échec imputé au test avant qu'il ait été réparé et ait échoué trois fois. |
  | `TEST-SECRET` | Un test qui contient une clé ou une chaîne de connexion. |

  La liste complète est dans [la conception des tests](../../packages/agents/docs/designer.md#refusals) et [la charte de test](../../packages/harness/docs/test-charter.md), en anglais.
- **Chaque test est exécuté avant d'être gardé**, jusqu'à obtenir un verdict : réussi, ou en échec à cause de l'application — une anomalie, avec les preuves — ou à cause du test.
- **Les données sont suivies.** Un test qui écrit nettoie derrière lui, même quand il échoue ; un registre suit chaque enregistrement qu'une exécution a créé ou modifié, et prévient un agent avant qu'il touche à des données dont dépend un autre test.
- **Les personnes décident.** Chaque test attend sa relecture : le valider, l'écarter, ou demander une correction que fait le rédacteur. Une correction peut devenir une consigne que chaque agent lit avant sa tâche suivante. Rien n'est poussé : chaque exécution est une branche.
- **Les réparations sont des propositions, pas une auto-réparation silencieuse.** Quand un test échoue, un analyste lit l'échec et dit s'il ressemble à une régression, à un test instable, à une donnée manquante ou à un changement voulu. Seul un changement voulu ouvre une réparation, et le test réécrit attend sa relecture comme les autres.

## Côte à côte

| | Agent de code avec un navigateur | Plateforme pilotée par intention | À la main | **Open QA Stack** |
|---|---|---|---|---|
| Vitesse d'écriture | rapide | rapide | lente | rapide |
| Ce qui est vérifié avant qu'un test soit gardé | ce que l'agent décide | ce que la plateforme exécute | le relecteur | **un harnais, sur preuves, puis une personne** |
| Ce qui tourne dans votre pipeline | Playwright | la plateforme | Playwright | **Playwright, sans modèle** |
| Un modèle dans l'exécution | non | à chaque exécution | non | **non** — un modèle écrit, répare et lit les échecs |
| Même test, même résultat | oui | pas garanti | oui | **oui** |
| Une régression masquée par l'auto-réparation | non | possible | non | **non** — une réparation est relue |
| Doublons | fréquents | fréquents | rares | **écartés, avec la raison** |
| Données laissées derrière | fréquentes | selon les cas | rares | **nettoyées et suivies** |
| Pourquoi chaque test existe, qui a décidé | perdu | en partie | dans la relecture | **gardé : plan, refus, verdicts, décisions** |
| Des tests lisibles en pull request, que vous gardez si vous partez | oui | non | oui | **oui** |
| Suit votre architecture et vos règles | si vous le lui dites | non | oui | **oui : pyramide, page objects, fixtures, charte, par configuration** |

## Quand une autre voie convient mieux

- **Vous ne voulez aucun code**, et personne ne lira jamais un test : une plateforme pilotée par intention vous demande moins.
- **Il vous faut un script rapide** pour une seule page, une seule fois : un agent de code avec un navigateur suffit.
- **Vous n'avez pas d'environnement de test** que les agents puissent ouvrir et modifier : Open QA Stack en a besoin, comme un ingénieur QA.

## Ce qu'il vous demande

- Un environnement de test de vos applications, et ce que vous en savez : leurs adresses, le contrat d'une API, une base de données, le code source, des documents — ce que vous avez.
- Un modèle que vous apportez, et sa clé, qui reste sur votre machine. Les jetons servent à écrire les tests, à les réparer et à lire leurs échecs — jamais à les exécuter.
- Du temps pour relire. Les agents proposent ; rien n'atteint votre branche principale avant qu'une personne la fusionne.

Prêt ? [Démarrer](getting-started.md).
