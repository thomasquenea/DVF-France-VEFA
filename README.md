# DVF France — programmes neufs (VEFA + ventes classiques)

## Installation et mise à jour
Décompresser l'archive dans un dossier. Pour mettre à jour le projet GitHub existant,
téléverser le contenu de l'archive **à la racine du dossier déjà déployé** (notamment
le dossier `src`). Ne pas créer un dossier supplémentaire. Vercel : Next.js, Root Directory
identique au projet actuel. Aucun secret ou clé d'API requis. `npm ci`, `npm run dev`,
`npm run build`, `npm test`.

## Méthode
- DVF géolocalisées, API tabulaire de data.gouv.fr. Les VEFA sont filtrées au niveau de
  la source, contrôlées par le total des lignes annoncé, et paginées en cas d'échec CSV.
- Les VEFA dans le rayon/commune et la période choisie identifient les programmes **présumés**.
- Pour chaque commune concernée, les mutations de nature exacte « Vente » sont chargées
  pour la période choisie. Une vente est retenue comme candidate si elle correspond à une
  VEFA antérieure par adresse complète (commune, numéro, suffixe, voie), ou à la même
  parcelle. Priorité adresse+parcelle, puis adresse, puis parcelle. Aucun rapprochement
  automatique par proximité seule. Les ventes purement commerciales/parking sans indice
  résidentiel sont écartées.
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
- Si le programme n'a aucune VEFA observée dans la période, il ne peut pas être détecté
  automatiquement : élargir le début de la recherche. Les changements d'adresse ou de
  parcelle, mutations complexes, géocodage incomplet et erreurs source peuvent limiter
  la couverture. Les erreurs de téléchargement sont signalées ; ne pas interpréter une
  analyse partielle comme exhaustive.

## Export Excel
Synthèse par programme et catégorie ; onglets Tous les actes, Actes VEFA, Ventes classiques,
Logements retenus, Actes à contrôler, par programme et année/typologie, méthodologie.
Le fichier mentionne « Vente » ou « Vente en l'état futur d'achèvement » dans la colonne
Nature DVF, le rapprochement, la catégorie de commercialisation et la date de livraison
renseignée. Les prix non calculables restent vides.

