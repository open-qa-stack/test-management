# @open-qa-stack/agents

[English](../../../../en/contributing/packages/agents/README.md) · **Français**

Ce paquet contient les agents du produit. Chaque agent est une boucle sur un `AgentRuntime`, le runtime qui ouvre les sessions des agents (voir [Runtime des agents](../../agent-runtime.md)).

| Agent | Ce qu'il fait | Plus |
|---|---|---|
| Réceptionniste | Lit ce que demande d'abord une session. Il y répond à partir des tests du dépôt, trouvés avec `find_tests` et lus avec `read_test`, ou fait concevoir les tests demandés avec `design_tests`, aux niveaux qu'il choisit. | |
| Cartographe | Cartographie une application en une base de connaissance. | [Cartographe](../../../agents/cartographer.md) |
| Concepteur | Écrit des tests Playwright à partir de la base de connaissance sur une nouvelle branche locale, avec les agents qui relisent ses plans et ses tests et l'arbitre qui répond à ses questions. | [Concepteur](../../../agents/designer.md) |
| Analyste des échecs | Lit les tests en échec d'une exécution et donne pour chacun, avec `give_readings`, une qualification, une confiance et ses sources. Il regarde la capture d'écran de l'échec avec `view_screenshot` quand son modèle lit les images. | |
