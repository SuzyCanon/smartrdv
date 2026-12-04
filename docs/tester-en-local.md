# Tester SmartRDV sur son ordinateur (Windows + VS Code)

Durée : environ 30 minutes la première fois, 2 minutes ensuite.

## 1. Installer les outils (une seule fois)

| Outil | Pourquoi | Où |
|---|---|---|
| Git | récupérer le code depuis GitHub | https://git-scm.com/download/win |
| Node.js **22** (version LTS) | faire tourner l'API et le site | https://nodejs.org |
| Docker Desktop | faire tourner PostgreSQL sans l'installer | https://www.docker.com/products/docker-desktop |
| Extension VS Code **REST Client** (facultatif) | envoyer des demandes à l'API en un clic | onglet Extensions de VS Code |

Puis activez pnpm, le gestionnaire de bibliothèques du projet (une seule fois).
Sous Windows, cette commande écrit dans `C:\Program Files\nodejs` : il faut donc ouvrir PowerShell **en tant qu'administrateur**
(clic droit sur PowerShell > « Exécuter en tant qu'administrateur ») :

```powershell
corepack enable
pnpm --version     # vérification : doit afficher un numéro, par exemple 10.28.0
```

Si vous obtenez `Operation not permitted` (ou `EPERM`) sans pouvoir passer administrateur, installez pnpm autrement,
sans droits d'administrateur : `npm install -g pnpm@10.28.0`. Fermez puis rouvrez le terminal avant de continuer.

## 2. Récupérer le code

```powershell
git clone https://github.com/SuzyCanon/smartrdv.git
cd smartrdv
code .                      # ouvre le dossier dans VS Code
pnpm install                # installe les bibliothèques
```

Les fois suivantes : `git pull` pour récupérer les dernières modifications fusionnées.

## 3. Vérifier que tout va bien (tests)

```powershell
pnpm lint; pnpm typecheck; pnpm test     # rapide, sans base de données
pnpm test:integration                    # Docker Desktop doit être lancé
```

## 4. Démarrer une base PostgreSQL (Docker)

```powershell
docker run --name smartrdv-pg -e POSTGRES_PASSWORD=smartrdv -e POSTGRES_DB=smartrdv -p 5432:5432 -d postgres:17-alpine
```

Les fois suivantes : `docker start smartrdv-pg`.

## 5. Créer les tables, charger les données de démo, démarrer l'API

```powershell
pnpm build
$env:DATABASE_URL = "postgres://postgres:smartrdv@localhost:5432/smartrdv"
pnpm --filter @smartrdv/api db:migrer    # crée les tables
pnpm --filter @smartrdv/api db:demo      # 4 médecins, 4 patients, 1 admin, créneaux sur 14 jours
pnpm --filter @smartrdv/api start        # l'API écoute sur http://localhost:3000
```

Sur Mac ou Linux, remplacez la ligne `$env:…` par `export DATABASE_URL=postgres://postgres:smartrdv@localhost:5432/smartrdv`.
`db:demo` peut être relancé à tout moment pour repartir de zéro.

Vérification : ouvrez http://localhost:3000/sante dans le navigateur, vous devez voir `{"statut":"ok"}`.

## 6. Essayer le parcours de réservation

Ouvrez `apps/api/essais.http` dans VS Code et cliquez sur « Send Request » au-dessus de chaque demande, dans l'ordre.
On y fait : recherche, fiche médecin, réservation, conflit de créneau, saisie de la référence, paiement avec un crédit, limite de 2 rendez-vous.

Sans l'extension, dans PowerShell :

```powershell
Invoke-RestMethod "http://localhost:3000/medecins?specialite=1&region=centre"
```

L'API reconnaît le patient grâce à l'en-tête `x-patient-id` (identification **provisoire**, refusée en production).

## 7. Essayer le site (pages du patient)

Dans un **deuxième** terminal (l'API doit rester démarrée dans le premier) :

```powershell
pnpm --filter @smartrdv/web dev          # le site écoute sur http://localhost:3001
```

Ouvrez http://localhost:3001, cliquez sur « changer » dans le bandeau jaune « Mode démo » et choisissez Awa ou Brice.
Ensuite : recherche (Cardiologie, Centre), fiche du médecin, choix d'un créneau, écran de paiement, « Mes rendez-vous ».
Le mode démo n'existe qu'en développement : il disparaît dès que le site tourne en production.

## 8. Essayer l'écran admin « Paiements à vérifier »

Ouvrez http://localhost:3001/admin et cliquez sur « Continuer en tant qu'admin de démonstration ».
Les données de démo contiennent deux paiements à vérifier (Chantal et Hervé, celui d'Hervé est en retard).
Cochez les 4 points pour activer « Valider le paiement », ou cliquez sur « Refuser : paiement introuvable ».
Astuce : réservez avec Awa côté patient, saisissez une référence, puis validez-la ici : son rendez-vous passe à « Confirmé ».
Pour remettre les données de départ : relancez `pnpm --filter @smartrdv/api db:demo`.

## Problèmes fréquents

- `DATABASE_URL manquante` : la ligne `$env:DATABASE_URL = …` n'a pas été tapée dans CE terminal.
- `ECONNREFUSED 127.0.0.1:5432` : la base n'est pas démarrée (`docker start smartrdv-pg`).
- `port 5432 already in use` : un autre PostgreSQL tourne déjà ; utilisez `-p 5433:5432` et `localhost:5433` dans l'adresse.
