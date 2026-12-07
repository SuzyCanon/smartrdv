# Régler Amazon Cognito (connexion) : test et production

Ce guide liste **ce que vous devez faire vous-même chez Amazon**. Claude ne peut pas le faire à votre place :
il faut un compte au nom de la société, une carte bancaire et vos accès personnels.

En local, rien de tout cela n'est nécessaire : le **mode démo** (`AUTH_MODE=demo`) suffit pour tester
(voir [tester-en-local.md](tester-en-local.md)).

## Vocabulaire

- **AWS** (Amazon Web Services) : les services d'hébergement d'Amazon.
- **Cognito** : le service d'Amazon qui gère la connexion (comptes, codes, passkeys).
- **Annuaire d'utilisateurs** (*user pool*) : la liste des comptes et les règles de connexion. On en a **deux** :
  - **patients** : connexion par **code à 6 chiffres reçu par e-mail**, sans mot de passe ;
  - **équipe** (médecins et admins) : **vérification en deux étapes obligatoire** (MFA, *multi-factor authentication*).
    Soit une **passkey** (empreinte ou visage sur le téléphone ou l'ordinateur), soit un **mot de passe + un code
    d'appli** (Google Authenticator, Microsoft Authenticator...). Pas de SMS.
- **Application** (*app client*) : la façon dont notre site parle à un annuaire. Elle a un numéro (*client ID*) et un
  **secret** (*client secret*) qui ne doit **jamais** aller sur GitHub.
- **SES** (*Simple Email Service*) : le service d'e-mails d'Amazon. Cognito l'utilise pour envoyer les codes aux patients.
- **Région** : la ville des serveurs. On prend **Europe (Frankfurt), `eu-central-1`** : les données restent dans
  l'Union européenne (RGPD).

**Pourquoi deux annuaires ?** Cognito ne permet pas, dans un même annuaire, la connexion par code e-mail **et** la
vérification en deux étapes obligatoire. Avantage : un jeton de patient ne peut jamais ouvrir l'espace admin.
Inconvénient : deux annuaires à régler.

**Prix** : il faut l'offre **Essentials** de Cognito (les passkeys et les codes e-mail n'existent pas dans l'offre
« Lite »). Elle est gratuite jusqu'à 10 000 utilisateurs actifs par mois, ce qui couvre largement le pilote.
SES coûte environ 0,10 $ pour 1 000 e-mails. Sources : [prix Cognito](https://aws.amazon.com/cognito/pricing),
[prix SES](https://aws.amazon.com/ses/pricing/).

---

## Étape 1 : créer et protéger le compte AWS (une seule fois, environ 30 min)

1. Créez le compte sur https://aws.amazon.com/fr/ avec une **adresse e-mail de la société** (par exemple
   `aws@smart-rdv.com`), pas une adresse personnelle. Indiquez la société allemande comme titulaire.
2. **Protégez le compte principal** (*root*) : Menu du compte > « Informations d'identification de sécurité » >
   ajoutez une **MFA** (passkey ou appli d'authentification). Ensuite, n'utilisez plus ce compte au quotidien.
3. Créez votre utilisateur de tous les jours avec **IAM Identity Center** (IAM : *Identity and Access Management*,
   la gestion des droits), lui aussi avec MFA. C'est avec lui que vous ferez la suite.
4. **Alerte de budget** : « Billing and Cost Management » > « Budgets » > créez un budget mensuel de **10 $** avec
   une alerte par e-mail. Vous serez prévenue si quelque chose coûte plus que prévu.
5. En haut à droite de la console, choisissez la région **Europe (Frankfurt) eu-central-1**. Vérifiez-la à chaque fois.

**RGPD** : l'accord de traitement des données d'AWS (*DPA*, *Data Processing Addendum*) fait déjà partie des
conditions d'AWS, il n'y a rien à signer. Notez simplement « Amazon Web Services EMEA SARL, région Francfort,
données : e-mail et façon de se connecter » dans le registre des traitements de la société.

## Étape 2 : SES, pour envoyer les codes aux patients

Cognito ne peut envoyer les codes de connexion par e-mail qu'avec **votre** SES.

**Pour les essais :**

1. Console AWS > **Amazon SES** > « Identités » > « Créer une identité » > **Adresse e-mail** : votre adresse.
   Cliquez sur le lien reçu.
2. Au début, SES est dans un « bac à sable » (*sandbox*) : il n'envoie qu'aux adresses **vérifiées**. Vérifiez aussi
   les 2 ou 3 adresses avec lesquelles vous ferez vos essais. C'est suffisant pour tester.

**Pour la production** (à faire quelques jours avant l'ouverture, car Amazon répond en 1 à 3 jours) :

1. Il faut un **nom de domaine** à la société (**`smart-rdv.com`**, choisi le 7 déc. 2026). « Identités » > « Créer une identité » >
   **Domaine**. SES donne 3 lignes **DKIM** (une signature qui prouve que l'e-mail vient bien de vous) à ajouter chez
   le vendeur du domaine. Ajoutez aussi une ligne **DMARC** (`_dmarc`, valeur `v=DMARC1; p=none;`) pour éviter les spams.
2. Demandez la **sortie du bac à sable** : SES > « Tableau de bord du compte » > « Demander l'accès à la production ».
   Expliquez : « e-mails transactionnels (codes de connexion, confirmations de rendez-vous), environ 2 000 par mois,
   uniquement à nos utilisateurs inscrits ».
3. La même identité SES servira aussi aux e-mails envoyés par l'API (résultat du paiement, rappels).

## Étape 3 : l'annuaire « patients »

Console AWS > **Amazon Cognito** > « Créer un groupe d'utilisateurs » (les noms exacts des boutons peuvent changer un peu).

1. Type d'application : **Application web traditionnelle**. Nom : `smartrdv-patients-test` (puis
   `smartrdv-patients` pour la production).
2. Identifiant de connexion : **e-mail**. Inscription libre (*self sign-up*) : **oui**. Attribut obligatoire : **email**.
3. URL de retour (*return URL*) : `http://localhost:3001/connexion/retour` pour les essais.
4. Créez. Puis, dans l'annuaire :
   - **Offre** (*feature plan*) : **Essentials**.
   - « Méthodes d'authentification » > **Configuration des e-mails** : « Envoyer avec Amazon SES », région Frankfurt,
     adresse d'expédition = celle vérifiée à l'étape 2.
   - « Connexion » > **Connexion au choix** (*choice-based sign-in*) : cochez **Mot de passe à usage unique par e-mail**.
     Si la console impose aussi un mot de passe à l'inscription, ce n'est pas grave : le patient pourra se
     connecter ensuite par code.
   - **MFA** : désactivée (le code e-mail est déjà la vérification).
   - « Récupération du compte » : **e-mail uniquement**.
5. « Applications » > votre application :
   - **Secret client** : il doit exister (type « application web traditionnelle »).
   - Flux OAuth : **Code d'autorisation** seulement. Portées (*scopes*) : **openid** et **email**.
   - URL de rappel : `http://localhost:3001/connexion/retour` ; URL de déconnexion : `http://localhost:3001/`.
   - Durée des jetons : jeton d'accès et jeton d'identité **1 jour** (le patient se reconnecte au plus une fois par jour).
6. « Domaine » : gardez le domaine Cognito proposé (`https://smartrdv-patients-test.auth.eu-central-1.amazoncognito.com`)
   avec la version **Connexion gérée** (*managed login*). « Connexion gérée » > **éditeur de style** : mettez le logo et
   les couleurs SmartRDV. Le site affiche ces pages en **français**.

## Étape 4 : l'annuaire « équipe » (médecins et admins)

1. Nouveau groupe d'utilisateurs, **Application web traditionnelle**, nom `smartrdv-equipe-test`.
2. Identifiant : **e-mail**. Inscription libre : **NON** (c'est vous qui créez les comptes).
3. URL de retour : `http://localhost:3001/admin/connexion/retour`.
4. Dans l'annuaire :
   - Offre **Essentials**.
   - **MFA : obligatoire**, méthode **Applications d'authentification** seulement (décochez SMS et e-mail).
   - « Connexion au choix » : **Mot de passe** et **Passkey**. Passkey : vérification de l'utilisateur **obligatoire**,
     et cochez l'option qui permet à la passkey de **compter comme MFA** (`MULTI_FACTOR_WITH_USER_VERIFICATION`).
   - Politique de mot de passe : 12 caractères minimum.
   - E-mails : l'envoi par défaut de Cognito suffit ici (seulement les invitations, quelques-unes par mois).
5. Application :
   - Flux **Code d'autorisation**, portées **openid** et **email**.
   - URL de rappel : `http://localhost:3001/admin/connexion/retour` **et** `http://localhost:3001/admin/paiements`
     (la 2e sert au retour après « Ajouter une passkey »).
   - URL de déconnexion : `http://localhost:3001/admin/deconnecte`.
   - Durée des jetons : **8 heures** (une journée de travail).
6. Domaine Cognito + **Connexion gérée**, comme pour les patients.

**Avantages** : très solide contre le vol de compte, pas de frais SMS.
**Inconvénient** : quelqu'un qui perd son téléphone doit vous demander de réinitialiser sa MFA (console Cognito >
Utilisateurs > la personne).

## Étape 5 : créer votre compte admin

1. Annuaire « équipe » > « Utilisateurs » > **Créer un utilisateur** : votre adresse e-mail, « envoyer une invitation ».
2. Ouvrez la page de la personne et copiez son **sub** (un numéro du type `a1b2c3d4-...`).
3. Reliez ce compte à SmartRDV (dans VS Code, avec le `.env` de la bonne base) :

   ```powershell
   pnpm --filter @smartrdv/api build
   pnpm --filter @smartrdv/api db:ajouter-admin -- <sub> <votre e-mail>
   ```

4. Première connexion sur http://localhost:3001/admin : mot de passe provisoire, nouveau mot de passe, puis scan du
   QR code avec l'appli d'authentification. Ensuite, cliquez sur **« Ajouter une passkey »** dans le menu admin.

Les médecins suivront le même chemin quand leurs écrans seront prêts (une prochaine étape).

## Étape 6 : brancher le code sur Cognito (essais)

Les numéros se trouvent dans la console (page de l'annuaire et page de l'application).

`apps/api/.env` :

```ini
AUTH_MODE=cognito
COGNITO_PATIENTS_POOL_ID=eu-central-1_XXXXXXXXX
COGNITO_PATIENTS_CLIENT_ID=...
COGNITO_EQUIPE_POOL_ID=eu-central-1_YYYYYYYYY
COGNITO_EQUIPE_CLIENT_ID=...
```

`apps/web/.env` (modèle : `apps/web/.env.exemple`) :

```ini
AUTH_MODE=cognito
SITE_URL=http://localhost:3001
COGNITO_PATIENTS_DOMAINE=https://smartrdv-patients-test.auth.eu-central-1.amazoncognito.com
COGNITO_PATIENTS_CLIENT_ID=...
COGNITO_PATIENTS_CLIENT_SECRET=...
COGNITO_EQUIPE_DOMAINE=https://smartrdv-equipe-test.auth.eu-central-1.amazoncognito.com
COGNITO_EQUIPE_CLIENT_ID=...
COGNITO_EQUIPE_CLIENT_SECRET=...
```

Redémarrez l'API et le site. « Se connecter » envoie alors vers la page de Cognito. À la 1re connexion, le patient
remplit son prénom, son nom et accepte les conditions (la preuve du consentement est gardée pour le RGPD).
Pour revenir au mode démo, remettez `AUTH_MODE=demo` des deux côtés.

## Étape 7 : la production

### 7 a. Acheter le domaine `smart-rdv.com`

Choisi le 7 déc. 2026 (`smartrdv.com` était déjà pris). Le registre .com n'en a aucune fiche, il est donc
*probablement* libre : le vendeur le confirmera au moment de payer. Achetez-le **au nom de la société**.

- **Route 53** (le service de domaines d'Amazon) : console AWS > Route 53 > « Enregistrer un domaine ».
  - Avantages : tout est dans le même compte. Amazon ajoute lui-même les lignes DNS (le « carnet d'adresses »
    d'Internet) pour SES et pour les certificats, donc moins d'erreurs.
  - Inconvénients : environ 15 $ par an + 0,50 $ par mois pour la zone DNS ; tout repose sur un seul fournisseur ;
    console surtout en anglais.
- **Un vendeur comme OVH ou Gandi** : interface en français, parfois moins cher, mais les lignes DNS sont à recopier à la main.

Activez le **renouvellement automatique** et le **verrouillage du transfert** : un domaine perdu, c'est le site et
les e-mails perdus.

### 7 b. Les adresses de production

| Adresse | Rôle |
|---|---|
| `https://smart-rdv.com` | le site des patients |
| `https://connexion.smart-rdv.com` | les pages de connexion Cognito des patients |
| `https://admin.smart-rdv.com` | l'espace admin (adresse séparée, se réglera avec l'hébergement) |
| `https://connexion-equipe.smart-rdv.com` | les pages de connexion Cognito de l'équipe |
| `noreply@smart-rdv.com` | l'expéditeur des e-mails (SES) |

Chaque annuaire a besoin de **son propre** sous-domaine de connexion. Pour un sous-domaine à vous, Cognito demande :
un **certificat** (ACM, *AWS Certificate Manager*, gratuit) créé dans la région **us-east-1 (Virginie)**, même si
l'annuaire est à Francfort, et que `smart-rdv.com` lui-même pointe déjà quelque part (le site).

- Avantage : le patient reste sur une adresse SmartRDV, ce qui inspire confiance.
- Inconvénient : un peu plus de réglages qu'avec l'adresse gratuite `...amazoncognito.com`.

**Passkeys de l'équipe** : dans l'annuaire « équipe », mettez le **domaine de la passkey** (*relying party ID*) sur
`smart-rdv.com`. Ainsi, une passkey reste valable même si on change plus tard de sous-domaine. **Réglez-le avant que
quiconque crée sa passkey** : si on le change ensuite, chacun doit recréer la sienne.

### 7 c. Les annuaires de production

Refaites les étapes 3 et 4 avec des annuaires **séparés** (`smartrdv-patients`, `smartrdv-equipe`). Ainsi, les essais
ne touchent jamais les vrais comptes. Seules les adresses changent :

- patients : URL de rappel `https://smart-rdv.com/connexion/retour`, URL de déconnexion `https://smart-rdv.com/` ;
- équipe : URL de rappel `https://admin.smart-rdv.com/admin/connexion/retour` et `https://admin.smart-rdv.com/admin/paiements`,
  URL de déconnexion `https://admin.smart-rdv.com/admin/deconnecte`.

(Si l'admin reste d'abord sur `https://smart-rdv.com/admin`, mettez ces adresses-là ; on pourra en ajouter d'autres.)

Les variables de production (dont les **secrets**) seront rangées dans le coffre de l'hébergeur (par exemple AWS
Secrets Manager), jamais dans un fichier sur GitHub. Le mode démo est **refusé** en production : l'API et le site
refusent de démarrer avec `AUTH_MODE=demo`.

## Ce qui viendra plus tard

- Garder la session au-delà d'un jour sans se reconnecter (jeton de renouvellement, *refresh token*).
- Les écrans des médecins (leur connexion est déjà prévue dans l'annuaire « équipe »).
- La page « Conditions d'utilisation et confidentialité » (texte juridique à rédiger), à lier aussi dans Cognito
  (« Connexion gérée » > « Documents de conditions »).
