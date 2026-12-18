# DVF France V7 — étude de marché du neuf

## Installation et mise à jour
Décompresser l'archive dans un dossier. Pour mettre à jour le projet GitHub existant,
téléverser le contenu de l'archive **à la racine du dossier déjà déployé** (notamment
le dossier `src`). Ne pas créer un dossier supplémentaire. Vercel : Next.js, Root Directory
identique au projet actuel. Aucun secret ou clé d'API requis. `npm ci`, `npm run dev`,
`npm run build`, `npm test`.

## Méthode
- DVF géolocalisées, API tabulaire de data.gouv.fr. Les VEFA sont filtrées au niveau de
  la source, contrôlées par le total des lignes annoncé, et paginées en cas d'échec CSV.
- Les VEFA dans le rayon/commune depuis 2021 identifient les programmes **présumés**. La V6 analyse automatiquement l’historique disponible du 01/07/2021 au 30/06/2026, sans sélection de dates.
- Pour chaque commune concernée, les mutations de nature exacte « Vente » sont chargées
  sur toute cette période. Une vente est retenue comme candidate si elle correspond à une
  VEFA antérieure par adresse complète (commune, numéro, suffixe, voie), ou à la même
  parcelle. Priorité adresse+parcelle, puis adresse, puis parcelle. Aucun rapprochement
  automatique par proximité seule. Les ventes purement commerciales/parking sans indice
  résidentiel et les actes symboliques (1 € ou moins) restent visibles, séparés du total neuf potentiel.
- Le rapprochement n'est pas une preuve du même programme ni de la livraison. Une vente
  peut être une revente ; la DVF n'identifie pas le promoteur. Un lot cadastral déjà
  rencontré dans un acte antérieur est signalé comme revente possible, sans certitude
  (annexe commune ou renumérotation possible).
- Les ventes classiques survenues après la première VEFA observée sont listées, même
  si des VEFA plus tardives existent. La dernière VEFA observée n'est pas une date
  de livraison. L'utilisateur peut saisir une date de livraison vérifiée pour le groupe,
  et qualifier chaque vente classique (première vente confirmée ou revente) avec sa source.
- Le total neuf potentiel comprend VEFA + premières ventes confirmées + ventes à vérifier,
  mais exclut les reventes possibles/confirmées et les ventes avant livraison renseignée.
  Les prix VEFA et ventes classiques sont séparés. Le détail conserve toutes les ventes
  rattachées, même celles signalées ou écartées des statistiques.
- Les actes ne sont pas équivalents à des logements. Les lots distincts cadastraux peuvent
  inclure des annexes et ne sont pas exhaustifs si les références de lots manquent.
  Le calcul €/m² reste limité aux appartements avec surface exploitable ou documentée.
  Les prix sont les valeurs foncières publiées (annexes éventuellement comprises).
- Si le programme n'a aucune VEFA observée dans l'historique disponible, il ne peut pas être détecté automatiquement. Les changements d'adresse ou de
  parcelle, mutations complexes, géocodage incomplet et erreurs source peuvent limiter
  la couverture. Les erreurs de téléchargement sont signalées ; ne pas interpréter une
  analyse partielle comme exhaustive.

## Export Excel
Trois onglets seulement :
1. **Programmes** : prix moyen acté (VEFA + premières ventes classiques confirmées), taille commerciale vérifiée, stock restant, taux acté avant livraison, lancement documenté et première VEFA, livraison effective/annoncée, dernière vente neuve observée. Le prix moyen est une moyenne arithmétique des €/m² individuels.
2. **Transactions** : toutes les mutations rattachées, avec les dates, prix, surfaces, qualifications et références cadastrales.
3. **Sources et méthode** : sources commerciales, candidats RNIC, règles et avertissements.

Le stock réel nécessite une source commerciale datée, et le taux exact un total commercialisé et un nombre de logements vendus avant livraison sourcés. Saisir ces données dans le panneau du programme, vérifier le périmètre, enregistrer puis exporter. La date effective de livraison se renseigne séparément dans le détail. Sans source de stock ou de taux, l'indication DVF utilise uniquement les actes logement unitaire avec prix exploitable, en évitant les répétitions de lots cadastraux ; elle ne tient pas compte des réservations, des ventes non identifiées ou des actes hors historique. La date de lancement réelle n'est pas renseignée par les DVF : la première VEFA est une date de référence distincte. Les indicateurs non renseignés restent vides.

## V5 : identification et prix affichés

- Enrichissement automatique et gratuit via le registre national des copropriétés
  (RNIC, ANAH / data.gouv.fr) : noms d'usage, adresses, parcelles cadastrales,
  dates d'immatriculation/construction, nombre de lots d'habitation. Le registre
  courant est découvert dans le catalogue ; les candidats sont affichés et exportés
  même quand plusieurs copropriétés partagent une parcelle. Le nom unique avec
  adresse et parcelle concordantes est proposé, jamais certifié.
- Cliquer sur un programme pour accéder aux liens "SeLoger Neuf" ou "Sites
  promoteurs / web" : recherche préremplie, gratuite et sans clé.
- Facultatif : recherche web intégrée par Brave Search API. Créer une clé sur
  https://api-dashboard.search.brave.com/, puis ajouter dans Vercel > Settings >
  Environment Variables (Production) deux variables serveur :
  BRAVE_SEARCH_API_KEY (clé) et BRAVE_SEARCH_ACCESS_CODE (code secret choisi).
  Redéployer. Saisir le code d'accès dans le panneau pour lancer des recherches
  à la demande. Ce service tiers peut entraîner des frais selon le plan.
  Ne pas exposer les clés dans GitHub ou dans des variables NEXT_PUBLIC.
  Les résultats sont des pistes à vérifier, pas une extraction des annonces.
- Saisir nom, promoteur, date de livraison, nombre de logements, URL source, et
  les prix affichés observés : moyenne €/m², nombre d'offres, date et URL.
  Il est possible de coller des lignes prix ; surface pour calculer la moyenne.
  Le calcul de l'écart exige une source, une date, un nombre d'offres et la
  validation du périmètre par l'utilisateur. Aucune annonce n'est aspirée.
- Les informations commerciales sont propres à la session d'analyse et au
  groupe ; exporter Excel avant de relancer une recherche ou changer de groupement.
  L'onglet « Rapprochements RNIC » contient toutes les propositions, le nombre de
  lots d'habitation par copropriété et la source. Le registre ne fournit pas
  nécessairement le nom commercial, le promoteur ni la date exacte de livraison.

## V7 — recoupement nom commercial et nombre de logements

- Le RNIC est interrogé automatiquement après l'analyse DVF. Seul un candidat unique avec adresse + parcelle concordantes peut proposer un nom et un nombre de lots d'habitation. Plusieurs copropriétés ne sont jamais additionnées automatiquement.
- Pour rechercher des noms commerciaux et des volumes issus de SeLoger Neuf et des sites web indexés (promoteurs, brochures, etc.), configurer les deux variables Brave Search décrites ci-dessus. Après l'analyse, entrer le code d'accès et cliquer sur **Recouper les programmes**. Chaque lot traite au maximum 25 groupes, avec jusqu'à 50 requêtes Brave, facturées selon le plan. Relancer pour continuer. Les recherches sont réalisées sur une adresse représentative de chaque groupe ; les résultats publics doivent mentionner l'adresse et la commune et un total explicite de logements. L'outil ne récupère pas l'intégralité des catalogues, ne contourne pas les protections d'accès et ne garantit pas de retrouver chaque programme ancien.
- Les extraits concordants (deux domaines web ou nombre RNIC concordant) sont des propositions, non des certifications. En cas d'écart ou de périmètre ambigu, vérifier les sources. Cliquer sur le programme, reprendre le couple nom / volume, vérifier le périmètre commercial, cocher la validation puis enregistrer. Un nombre de logements d'une opération mixte ou de copropriété ne constitue pas forcément le programme commercialisé en accession.
- Les trois onglets Excel sont conservés. Les nombres proposés apparaissent en orange dans Programmes, avec le statut de rapprochement ; les sources sont détaillées dans Sources et méthode. Seuls les totaux validés servent au calcul du stock théorique et du taux acté.
