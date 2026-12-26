# MTGA Hidden Cards

Discover overlooked cards on MTG Arena, including Cube Prize Packs, Special Guests and special releases. Search in English or French, save favourites and export filtered lists to Arena. Coverage is partial.

Suggested repository name `mtga-hidden-cards`.

Le dossier dist est un site statique. Aucune image n’est intégrée au dépôt. Les illustrations proviennent des impressions Scryfall, avec un dernier recours vers Gatherer. La liste initiale est dans dist/cards.txt. Le cache des métadonnées et les favoris sont locaux au navigateur. Les nouvelles cartes viennent du filtre des récompenses du Cube et de 17 éditions spéciales. La couverture dépend des données de Scryfall.

## Installation GitHub

Extraire cette archive et placer son contenu à la racine du dépôt, en incluant le dossier caché .github. Le workflow doit être sur la branche par défaut. Autoriser les Actions et l’écriture du GITHUB_TOKEN sur cette branche pour enregistrer dist/catalog.json. Aucun secret personnel à ajouter.

Lancer Actions > MTGA Hidden Cards > Run workflow une première fois si souhaité. Ensuite, le mercredi à 12 h 17 UTC, la tâche vérifie le code, interroge Scryfall et enregistre le catalogue. En cas d’échec réseau, le dernier catalogue validé reste disponible. Les horaires GitHub peuvent être décalés.

Le site ChatGPT reste indépendant. Pour héberger aussi sur GitHub Pages, sélectionner GitHub Actions dans Settings > Pages, définir la variable de dépôt PUBLISH_PAGES à true et relancer le workflow. Vérifier la visibilité voulue avant activation. La publication Pages est désactivée par défaut.

## En local avec Node 22 ou plus récent

    node --test scripts/test.cjs
    node scripts/update.cjs
    python3 -m http.server 8000 --directory dist

Ouvrir http://localhost:8000. Sans tâche planifiée, le navigateur actualise le catalogue à la première ouverture après sept jours. Le bouton Actualiser force la synchronisation.

## Invités spéciaux

L’onglet dédié recherche les impressions SPG sur Arena, conserve la plus récente pour chaque nom et trie par date décroissante. Les rééditions restent visibles dans cet onglet. Les sorties SPG des 30 derniers jours apparaissent aussi dans Nouveautés. Cette date est celle de l’impression fournie par Scryfall.

## Support · Soutien

[☕ Buy me a coffee · M’offrir un café](https://buymeacoffee.com/adrienpajon)
