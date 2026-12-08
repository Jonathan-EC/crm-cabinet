# CRM Cabinet

CRM open source et minimaliste pour les **cabinets d'expertise comptable** : suivi des dossiers clients, des missions, des dates de clôture, des tâches et des échanges.

- **Aucune installation, aucun serveur** : trois fichiers statiques (HTML, CSS, JavaScript), sans dépendance.
- **Données 100 % locales** : tout reste dans le navigateur (`localStorage`). Rien n'est envoyé sur Internet.
- **Pensé pour la profession** : forme juridique, IS / IR, régime d'imposition, régime de TVA, date de clôture, missions (tenue, révision, social, juridique…).

## Fonctionnalités

| Module | Contenu |
| --- | --- |
| Tableau de bord | Dossiers actifs, prospects, honoraires annuels cumulés, tâches en retard, clôtures des 90 prochains jours, répartition par mission |
| Dossiers | Fiche client (SIREN, forme, régimes fiscaux et TVA, clôture, missions, honoraires, collaborateur, contact), recherche et filtres |
| Tâches | Échéances, priorité, responsable, statut, tâches internes au cabinet |
| Journal | Historique des échanges par dossier (appel, e-mail, rendez-vous…) |
| Données | Sauvegarde et restauration JSON, export CSV compatible Excel, données de démonstration fictives |

## Démarrage

### Option 1 : en local, en 1 minute

1. Téléchargez le dépôt (bouton **Code → Download ZIP**) et décompressez-le.
2. Ouvrez `index.html` dans votre navigateur.

### Option 2 : en ligne avec GitHub Pages

1. Forkez ce dépôt.
2. Dans **Settings → Pages**, choisissez la branche `main` et le dossier `/ (root)`.
3. L'outil est disponible à l'adresse `https://<votre-compte>.github.io/crm-cabinet/`.

Même publiée en ligne, l'application ne stocke rien sur le serveur : chaque navigateur garde ses propres données.

## Confidentialité et secret professionnel

- Les données saisies restent sur le poste de l'utilisateur, dans le stockage local du navigateur.
- Elles ne sont **ni chiffrées ni synchronisées**. Utilisez un poste et une session sécurisés, et exportez régulièrement une sauvegarde que vous conservez dans un espace protégé.
- Vider les données de navigation efface le CRM : la sauvegarde JSON est votre filet de sécurité.
- Ne publiez jamais de sauvegarde ou d'export dans un dépôt Git.

## Limites actuelles

- Mono-poste : pas de partage entre collaborateurs (voir la feuille de route).
- Les dates de clôture servent au suivi. Le CRM ne calcule pas les échéances fiscales légales : référez-vous au calendrier fiscal officiel.

## Feuille de route

- [ ] Génération des échéances déclaratives à partir du régime (TVA, liasse, CFE…), avec renvoi aux textes
- [ ] Import des dossiers depuis un fichier CSV
- [ ] Modèles de lettres de mission
- [ ] Synchronisation optionnelle entre postes, chiffrée de bout en bout
- [ ] Suivi des temps passés par dossier

Les propositions sont bienvenues : voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Structure

```
index.html      Page unique
css/style.css   Styles (thème clair et sombre)
js/app.js       Application (données, vues, import / export)
```

## Licence

[MIT](LICENSE) © 2026 Jonathan Lafrogne
