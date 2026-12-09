# Au cœur d'une session

[English](../en/how-it-works.md) · **Français**

Une session, c'est ce que lance une demande : vous demandez des tests, et des agents cartographient vos applications, conçoivent les tests, les écrivent et les exécutent. Cette page suit une session du début à la fin, pour que vous sachiez ce qui se passe et où vous avez votre mot à dire.

<p align="center">
  <img src="../assets/fr/whole-flow.svg" width="100%" alt="Le flux complet d'Open QA Stack : ce que vous savez de vos applications, votre demande et la mémoire des agents entrent. Les agents cartographient chaque source une fois. Puis, niveau par niveau, un planificateur explore l'application, un relecteur de plan écarte ce qui est déjà testé, un rédacteur écrit et exécute chaque test Playwright, et deux relecteurs le vérifient, dans un harnais qui accepte sur preuves. Le résultat est un projet Playwright dans votre dépôt, sur une branche. Des personnes relisent chaque test, signalent les anomalies et lancent des campagnes ; une correction retourne au rédacteur et peut devenir une consigne dans la mémoire.">
</p>

En bref :

1. **Les agents cartographient ce que vous savez.** Chaque source est cartographiée une fois et gardée jusqu'à ce qu'elle change, regroupée par domaine métier.
2. **Les agents conçoivent et écrivent les tests, niveau par niveau.** Un planificateur explore votre application et propose des scénarios. Un relecteur écarte ce qui est déjà testé. Un rédacteur écrit chaque test Playwright et l'exécute. Deux autres relecteurs le vérifient : contre son plan, et pour la qualité du code.
3. **Votre équipe décide.** Chaque test attend sa relecture : le valider, l'écarter, ou demander une correction, que le rédacteur fait. Une correction peut être gardée comme consigne que les agents lisent avant chaque tâche.

## En détail

<p align="center">
  <img src="../assets/fr/inside-a-session.svg" width="100%" alt="Une session d'Open QA Stack en détail : configuration, prérequis, cartographie, conception par tours, exécution et bilan ; les agents de chaque étape ; les règles du harnais ; ce qui est gardé ; et ce que décident les personnes.">
</p>

Une session enchaîne les étapes ci-dessous dans l'ordre, et la console montre chacune en direct.

## 0. Accueil

Un **agent d'accueil** lit d'abord la demande.

- **Une question sur les tests que le dépôt a déjà** : il y répond lui-même, à partir de ces tests.
- **Une demande de tests** : il la confie à la conception, avec les niveaux qu'elle appelle.

## 1. Cartographie

La première fois, puis seulement pour les sources qui ont changé, des agents cartographient ce que vous savez de vos applications :

| Agent | Ce qu'il fait |
|---|---|
| **Cartographe de sources** | Lit une API, une base de données ou du code source, et rédige sa fiche. |
| **Cartographe de documents** | Lit les spécifications, section par section. |
| **Explorateur d'application** | Ouvre chaque écran et suit chaque lien. |
| **Agent de regroupement** | Range les éléments de chaque source par domaine métier. |
| **Rédacteur de domaines** | Rédige chaque domaine. |
| **Orchestrateur** | Réunit les sources, et dit pourquoi il écarte quoi que ce soit. |

Le résultat est une base de connaissances : domaines, écrans, endpoints et tables, chacun avec l'endroit où il a été vu. Un écran que personne n'a ouvert ni lié est refusé.

## 2. Conception, par tours

### Niveaux et tours

La conception avance niveau par niveau. Vous choisissez les niveaux parmi smoke, fonctionnel, métier, inter-applications et bout en bout ; les trois premiers sont pris par défaut. Le visuel vient après eux.

Quand tous les niveaux sont faits, un nouveau tour commence. La conception s'arrête dès que :

- 3 tours n'apportent rien de neuf ;
- la limite de temps est atteinte ;
- le lot compte autant de tests que vous l'avez permis, quand vous avez fixé une limite.

Un niveau qui n'a écrit aucun test dans un tour n'est pas reconçu dans les suivants. Les tests visuels sont conçus une fois le premier tour fini, puis de nouveau à la fin quand des tours suivants ont écrit des tests.

### Ce qui se passe dans un tour

- **La référence.** Quand la configuration le demande, les tests que le dépôt a déjà tournent avant la conception. Ceux qui passent doivent encore passer après. La personne peut sauter cette étape.
- **L'API.** Quand une application a une API, chacun des niveaux smoke, fonctionnel et métier de ses écrans est suivi d'une passe sur son API. Ces tests appellent l'API sans ouvrir de navigateur.
- **Les questions.** Un agent qui hésite demande plutôt que de deviner. Il demande à la personne, quand elle a demandé à être sollicitée, sinon à l'**arbitre**, qui répond à sa place.
- **Le plan.** Le **planificateur** explore l'application et propose des scénarios. Le harnais vérifie chaque étape contre ce qui a vraiment été vu, et refuse :
  - une valeur qu'aucun écran n'a montrée ;
  - un localisateur qui ne trouve rien, ou plusieurs éléments ;
  - une connexion que le scénario ne fait pas ;
  - une modification de données présentée comme une lecture.

  Un plan refusé retourne au planificateur avec la raison. Le **relecteur de plan** écarte ensuite ce qu'un test existant vérifie déjà.
- **L'écriture.** Pour chaque scénario, le **rédacteur** écrit le test et ses page objects, et l'exécute jusqu'à obtenir un verdict. Le test lui-même ne peut être mis en cause qu'après trois exécutions en échec. Le harnais vérifie comment le rédacteur clôt le test : un échec est imputé à l'application ou au test avec des preuves, et un test n'est pas abandonné avant d'avoir été réparé. Ensuite, le **relecteur de cohérence** vérifie que le test fait ce que dit son plan, et le **relecteur de code** le vérifie contre votre charte.
- **La branche.** Chaque test, son plan et l'état de la conception sont commités sur une branche `oqas/design-…`. Rien n'est poussé.

## 3. Exécution

Une fois la conception finie, Playwright exécute toute la suite. Chaque test reçoit un verdict : réussi, en échec à cause de l'application, ou en échec à cause du test. Le bilan dit ce qui a été demandé, ce qui en est sorti, ce qui reste et ce que ça a coûté.

### Parcours entre applications

Un parcours qui traverse plusieurs applications est un test comme les autres, avec quelques règles à lui :

| Ce qui se passe | Verdict |
|---|---|
| L'une de ses applications ne répond pas avant l'exécution | Pas lancé, et bloqué. |
| Une application cesse de répondre pendant l'exécution | Bloqué, ou indéterminé si elle répond de nouveau ensuite. Il n'échoue jamais pour cela. |
| Ce qui a été fait sur une application n'apparaît jamais sur la suivante | En échec, et le verdict nomme ce relais. |

Son résultat montre chaque bloc appelé et chaque relais vérifié, avec leur issue et leur durée.

Une personne peut ajouter un bloc à un parcours depuis son écran. Elle choisit :

- le bloc, et sa place ;
- l'origine de chacune de ses entrées : ce que renvoie un bloc précédent, ou les données de test ;
- ce qu'il faut vérifier après lui.

Les agents modifient alors le parcours, et la modification attend sa relecture comme les autres.

### Ce qui est gardé

- **Votre dépôt de tests**, dans git : tests, page objects, fixtures, étiquettes par niveau et par domaine, et le plan.
- **L'instance**, en SQLite par défaut : les sessions et chaque événement, les relectures, les anomalies, la mémoire, les campagnes, les planifications, les exécutions et la configuration.
- **Les traces** : chaque requête, chaque refus et chaque jeton.

## 4. Les personnes décident

Tout cela se fait dans la console, dans le terminal ou par l'API.

### Relecture

Chaque test attend d'être validé ou écarté.

- Un test que les agents ont réécrit, par exemple parce que l'application a changé, attend parmi les mises à jour, avec le texte qu'il remplace. Il prend la place de ce texte une fois validé.
- Un test écarté peut être restauré.
- Une correction retourne à la session qui a écrit le test, et le rédacteur le répare.

### Anomalies

Un test qui échoue peut signaler une anomalie, qui est ensuite corrigée, fermée ou rouverte. Une anomalie ouverte indique les campagnes non closes qu'elle empêche de passer : celles dont la dernière exécution de son test a échoué.

### Échecs

Une fois que les tests lancés tels quels ont gardé leur exécution, l'**analyste des échecs** lit chaque test en échec. Il regarde :

- où et pourquoi il a échoué ;
- ce qu'il a donné dans les dix exécutions précédentes ;
- son fichier ;
- avec un modèle qui lit les images, la capture prise par le lanceur au moment de l'échec.

Il en donne ensuite une lecture : une régression probable, un test instable, une donnée manquante, une dépendance externe ou un changement voulu, avec sa confiance, ses sources et la raison. Un état que la capture seule suggère, comme un bouton qui semble désactivé, reste une hypothèse tant que l'échec ne le confirme pas.

La lecture est un diagnostic, jamais un fait. Elle ne change aucun verdict, et un échec non lu dit pourquoi.

La personne confirme la lecture, ou qualifie l'échec autrement en disant pourquoi, sur la fiche du test ou avec `oqas executions qualify`. Sa qualification prend la place de la lecture ; la lecture reste, et chacune est gardée.

Un échec lu comme un changement voulu, sauf si la personne l'a qualifié autrement, ouvre une session qui répare le test pour suivre le changement. Le test réécrit attend sa relecture comme une mise à jour.

### Campagnes

Une campagne se planifie contre un environnement, reçoit ses tests, est rendue prête, lancée, puis close. Son écran dit ce qui l'empêche de passer :

- chaque test dont la dernière exécution a échoué ;
- comment il est qualifié : par une personne, sinon par la lecture de l'analyste, avec la cause qu'il partage avec d'autres ;
- combien de chaque.

### Planifications

Une planification lance une campagne, ou des fichiers de tests contre un environnement, chaque jour ou un jour de la semaine, à une heure donnée, dans le processus de l'instance.

- Une occurrence qu'une session ou un autre lancement empêche ne lance rien, et la planification dit pourquoi.
- Une occurrence tombée pendant que l'instance était arrêtée n'est pas rattrapée.

### Mémoire

Les agents la lisent avant chaque tâche. Elle contient vos consignes, les corrections gardées en leçons, et ce que les agents ont noté en travaillant. Chaque ligne peut être reformulée ou écartée, jamais perdue.
