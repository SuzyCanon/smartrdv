# SmartRDV

Prise de rendez-vous chez les médecins spécialistes au Cameroun. Pilote (V1) : réservation uniquement.

## Organisation du dépôt (monorepo)

| Dossier | Contenu |
|---|---|
| `apps/api` | L'API (le serveur) en NestJS. La réservation suit une architecture hexagonale légère (`domaine`, `ports`, `adaptateurs`, `api`). |
| `apps/api/db/migrations` | Le schéma de la base PostgreSQL, en fichiers SQL numérotés. |
| `apps/web` | Le site en Next.js, utilisable sur téléphone. |
| `apps/mobile` | L'application Android/iOS (phase 2, vide pour l'instant). |
| `packages/shared` | Ce qui est commun : règles du pilote (500 FCFA, 2 rendez-vous max...) et validation des saisies (Zod). |
| `infra` | L'hébergement AWS décrit en code OpenTofu (à venir). |

## Commandes

Prérequis : Node.js 22 et pnpm (`corepack enable`). Docker pour les tests d'intégration.

```bash
pnpm install            # installer les bibliothèques
pnpm lint               # vérifier le style (ESLint)
pnpm typecheck          # vérifier les types TypeScript
pnpm test               # tests unitaires + couverture (80 % minimum)
pnpm test:integration   # tests sur un vrai PostgreSQL (Docker)
pnpm build              # construire le site et l'API
```

Sans Docker, les tests d'intégration peuvent utiliser un PostgreSQL installé sur l'ordinateur :
`TEST_DATABASE_URL=postgres://utilisateur:motdepasse@localhost:5432/postgres pnpm test:integration`
(chaque fichier de tests crée puis efface sa propre base).

## Tester en local

Le guide pas à pas (Windows + VS Code) est dans [docs/tester-en-local.md](docs/tester-en-local.md) :
base PostgreSQL dans Docker, données de démonstration (`db:demo`), démarrage de l'API et demandes d'essai (`apps/api/essais.http`).

Connexion : en local, le **mode démo** (`AUTH_MODE=demo`, par défaut) permet de tester sans compte AWS ;
il est **interdit en production**. La vraie connexion passe par Amazon Cognito (`AUTH_MODE=cognito`) :
voir [docs/aws-cognito.md](docs/aws-cognito.md) pour ce qu'il faut régler chez Amazon.

## Contrôles automatiques (CI)

Le fichier `.github/workflows/ci.yml` (GitHub Actions) lance à chaque pull request : style et types,
tests unitaires et d'intégration, construction, Gitleaks (mots de passe oubliés dans le code),
Semgrep (SAST : analyse de sécurité du code) et OSV-Scanner (failles connues dans les bibliothèques). Les failles ignorées volontairement sont listées,
avec une raison et une date limite, dans `osv-scanner.toml`.
