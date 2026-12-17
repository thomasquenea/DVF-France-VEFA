# DVF Neuf – VEFA

Application indépendante, dérivée de DVF-France-v2. Elle ne modifie pas le dépôt consacré aux ventes classiques. Elle exploite exclusivement les mutations de nature « Vente en l'état futur d'achèvement » dans les données DVF géolocalisées.

## Installation GitHub et déploiement

1. Créer un **nouveau repository GitHub** (ex. DVF-France-VEFA).
2. Décompresser le ZIP et déposer le contenu du dossier à la racine du nouveau repository via Add file → Upload files.
3. Committer, puis importer ce dépôt dans votre hébergeur Next.js (Vercel ou autre).
4. En local, Node.js 20.9+ : `npm ci`, `npm run dev`, puis http://localhost:3000. Pour préparer la production : `npm run build` et `npm start`.

Pas de clé API nécessaire. Le serveur doit pouvoir joindre data.gouv.fr, tabular-api.data.gouv.fr, geo.api.gouv.fr et data.geopf.fr. Le fond de carte OpenStreetMap est chargé par le navigateur. Le cache DVF local peut être configuré via `DVF_CACHE_DIR` ; prévoir du temps et de la mémoire lors d'une analyse multi-années ou multi-départements.

## Mode d'emploi

- Rechercher une adresse dans un rayon (100 à 5 000 m côté API) ou une commune / un arrondissement INSEE.
- Période initiale : janvier 2024 à juin 2026 ; ajustable. Couverture de 2026 au 16 décembre 2026 : premier semestre uniquement.
- Les VEFA sont regroupées par identifiant de mutation et millésime avant les calculs, sans additionner un prix répété plusieurs fois sur les lignes d'une vente.
- Les programmes sont **présumés** par parcelle cadastrale (défaut) ou adresse exacte avec repli parcellaire si celle-ci est manquante. Les actes multi-parcelles sont isolés par défaut en mode parcelle. La DVF ne fournit pas de nom commercial ou d'identifiant de programme. Donnez le même nom vérifié à des groupes d'une même commune pour les fusionner.
- Cliquez sur un programme pour voir les actes, dates, lots disponibles, valeurs foncières, surfaces, statuts, prix au m², typologies et ventilation annuelle.
- Les actes dont la surface ou le type est absent sont visibles mais sans €/m². Pour compléter un acte ambigu sans vente mixte ou collective connue, cliquez sur Vérifier, confirmez qu'il s'agit d'un logement unique, saisissez sa surface et sa source vérifiée (acte, grille de lots identifiant précisément le lot, etc.). Les surfaces déclarées manuellement sont identifiées distinctement.
- Excluez les mutations suspectes de l'échantillon. Renommages, exclusions et enrichissements sont appliqués à l'export courant et restent locaux à la session jusqu'à une nouvelle recherche ou un rechargement. L'export inclut toute l'analyse, pas uniquement les groupes filtrés à l'écran.

## Méthode de calcul

Le montant de l'acte est la valeur foncière globale telle que publiée. Il ne faut pas le considérer automatiquement comme un prix de logement isolé, un prix net de parking ou un prix commercial TTC vérifié. Les ventes groupées, commerces, parkings et actes non typés peuvent être inclus dans le **montant moyen des actes**. Le nombre d'actes n'est pas nécessairement le nombre de logements vendus.

Le **prix moyen logement au m²** est la moyenne des ratios individuels uniquement pour les mutations unitaires exploitables (ou confirmées avec surface documentée). La médiane donne une mesure complémentaire. Le prix pondéré = somme des valeurs / somme des surfaces de ces mêmes mutations. La surface réelle bâtie est privilégiée ; le Carrez est utilisé comme solution de repli seulement lorsque l'appartement et un lot unique sont identifiés, et sa source est explicitement indiquée. Aucune conversion supposée vers la SHAB. Une dépendance peut être comprise dans le prix global mais non dans la surface logement.

Les valeurs divergentes, plusieurs dispositions, plusieurs logements, ou des locaux incompatibles dans un même acte ne permettent pas un prix unitaire fiable : elles sont signalées, sans imputation artificielle. Les mutations sans coordonnées peuvent apparaître en mode commune mais ne sont pas incluses dans un rayon strict. La détection des départements limitrophes est approximative ; ajoutez-les manuellement au besoin. Les données DVF sont limitées par la publication, la géolocalisation et le niveau de renseignement des champs.

## Excel

8 onglets : Synthèse programmes, Synthèse globale, Actes VEFA, Logements retenus, Actes à contrôler, Par programme et typologie, Par programme et année (dont S1), Méthodologie. Chaque ligne d'acte indique la provenance de la surface utilisée. Les actes ambigus ne disparaissent pas du classeur.

## Tests

`npm run typecheck`, `npm test`, `npm run build`. Les tests couvrent nature exacte, ventes classiques exclues, dédoublonnage, vente en bloc, surface absente, repli Carrez, vérification manuelle et génération Excel.
Source : https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees/
