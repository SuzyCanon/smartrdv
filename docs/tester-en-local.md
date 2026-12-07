# Tester SmartRDV sur son ordinateur (Windows + VS Code)

Durée : environ 30 minutes la première fois, 1 minute ensuite.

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

La première fois seulement, créez le fichier `.env` qui contient l'adresse de la base
(il est ignoré par Git : il ne part jamais sur GitHub) :

```powershell
Copy-Item apps/api/.env.exemple apps/api/.env     # Mac ou Linux : cp apps/api/.env.exemple apps/api/.env
```

Puis :

```powershell
pnpm build
pnpm --filter @smartrdv/api db:migrer    # crée les tables
pnpm --filter @smartrdv/api db:demo      # 4 médecins, 4 patients, 1 admin, créneaux sur 14 jours
pnpm --filter @smartrdv/api start        # l'API écoute sur http://localhost:3000
```

Les commandes lisent `DATABASE_URL` dans `apps/api/.env`. Si vous tapez aussi `$env:DATABASE_URL = …`
dans le terminal, c'est la valeur du terminal qui l'emporte.

**Les fois suivantes**, les tables et les données restent dans le conteneur Docker. Il suffit de :

```powershell
docker start smartrdv-pg
pnpm --filter @smartrdv/api start
```

À refaire seulement dans certains cas :
- après un `git pull` : `pnpm build` puis `db:migrer` (il n'applique que les nouvelles migrations) ;
- pour repartir des données de départ, ou au bout de 14 jours (les créneaux de démo partent du jour du chargement) : `db:demo`.

Les données ne sont perdues que si le conteneur est supprimé (`docker rm smartrdv-pg`).

Vérification : ouvrez http://localhost:3000/sante dans le navigateur, vous devez voir `{"statut":"ok"}`.

## 6. Essayer le parcours de réservation

Ouvrez `apps/api/essais.http` dans VS Code et cliquez sur « Send Request » au-dessus de chaque demande, dans l'ordre.
On y fait : recherche, fiche médecin, réservation, conflit de créneau, saisie de la référence, paiement avec un crédit, limite de 2 rendez-vous.

Sans l'extension, dans PowerShell :

```powershell
Invoke-RestMethod "http://localhost:3000/medecins?specialite=1&region=centre"
```

En mode démo (le réglage par défaut en local), l'API reconnaît le patient grâce à l'en-tête `x-patient-id`.
Ce mode est **refusé en production**, où la connexion passe par Amazon Cognito (voir [aws-cognito.md](aws-cognito.md)).

## 7. Essayer le site (pages du patient)

Dans un **deuxième** terminal (l'API doit rester démarrée dans le premier) :

```powershell
pnpm --filter @smartrdv/web dev          # le site écoute sur http://localhost:3001
```

Ouvrez http://localhost:3001, cliquez sur « changer » dans le bandeau jaune « Mode démo » et choisissez Awa ou Brice.
Ensuite : recherche (Cardiologie, Centre), fiche du médecin, choix d'un créneau, écran de paiement, « Mes rendez-vous ».
Le mode démo n'existe qu'en développement : il disparaît dès que le site tourne en production.

## 8. Essayer l'écran admin « Paiements à vérifier »

Après avoir récupéré une nouvelle version (`git pull`), refaites d'abord, dans l'ordre :
arrêter l'API (Ctrl+C), `pnpm install`, `pnpm build`, `db:migrer`, `db:demo`, puis redémarrer l'API (étape 5).
Sans cela, l'ancienne API tourne encore et ne connaît pas l'écran admin, ou l'admin de démo n'existe pas dans la base.

Ouvrez http://localhost:3001/admin (ou cliquez sur « espace admin » dans le bandeau jaune)
et cliquez sur « Continuer en tant qu'admin de démonstration ».
Les données de démo contiennent deux paiements à vérifier (Chantal et Hervé, celui d'Hervé est en retard).
Cochez les 4 points pour activer « Valider le paiement », ou cliquez sur « Refuser : paiement introuvable ».
Astuce : réservez avec Awa côté patient, saisissez une référence, puis validez-la ici : son rendez-vous passe à « Confirmé ».
Pour remettre les données de départ : relancez `pnpm --filter @smartrdv/api db:demo`.

## 9. Voir l'e-mail envoyé au patient après la décision

Quand vous validez ou refusez un paiement, le patient reçoit un e-mail avec le résultat :
« Rendez-vous confirmé » (médecin, date, adresse) ou « Paiement non trouvé » (et ce qu'il peut faire).

En local, **aucun e-mail ne part vraiment** : il s'affiche dans le terminal où tourne l'API
(le premier terminal), sous la ligne `[E-mail (mode journal, rien n'est envoyé)]`.
C'est le réglage `EMAIL_MODE=journal` du fichier `apps/api/.env` (c'est aussi la valeur par défaut hors production).

Pour essayer :
1. après le `git pull`, refaites les étapes du début de la section 8 (dont `db:demo` : Chantal et Hervé ont maintenant une adresse e-mail de démo) ;
2. dans l'écran admin, validez le paiement de Chantal ou refusez celui d'Hervé ;
3. regardez le terminal de l'API : l'e-mail complet y est écrit.

L'écran admin affiche aussi « Le patient a reçu un e-mail avec le résultat », ou un message rouge si le patient
n'a pas d'adresse e-mail (compte par téléphone seul) : il faut alors le prévenir par téléphone.

## 10. Voir l'e-mail de rappel et confirmer sa présence

24 h avant un rendez-vous confirmé, le patient reçoit un e-mail de rappel avec un lien « Je confirme ma présence »
(c'est lui qui remplace le SMS « OUI » pendant le pilote). L'API vérifie toutes les 15 minutes s'il y a des rappels à envoyer.

Les données de démo contiennent un rendez-vous confirmé de Brice dans 20 h, chez le Dr Ngono. Pour ne pas attendre 15 minutes :

```powershell
pnpm build                                     # après le git pull
pnpm --filter @smartrdv/api db:migrer          # ajoute les colonnes du rappel
pnpm --filter @smartrdv/api db:demo
pnpm --filter @smartrdv/api rappels:envoyer    # envoie tout de suite les rappels dus
```

L'e-mail s'affiche dans ce terminal. Copiez le lien `http://localhost:3001/confirmer/…` dans le navigateur
(l'API et le site doivent tourner), puis cliquez sur « Je confirme ma présence ».
Relancez `rappels:envoyer` : il répond `Rappels envoyés : 0`, car un rappel ne part jamais deux fois.

Pour de vrais e-mails (test en ligne ou production), voir `docs/amazon-ses-production.md`.

## Problèmes fréquents

- `DATABASE_URL manquante` : le fichier `apps/api/.env` n'existe pas (voir l'étape 5).
- `bad option: --env-file-if-exists` : Node.js est trop ancien, installez la version 22 la plus récente.
- `ECONNREFUSED 127.0.0.1:5432` : la base n'est pas démarrée (`docker start smartrdv-pg`).
- `port 5432 already in use` : un autre PostgreSQL tourne déjà ; utilisez `-p 5433:5432` et `localhost:5433` dans l'adresse.
