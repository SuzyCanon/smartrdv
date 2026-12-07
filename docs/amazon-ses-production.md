# Amazon SES : ce qu'il faut faire pour envoyer de vrais e-mails

Amazon SES (Simple Email Service) est le service d'Amazon qui envoie les e-mails de SmartRDV :
résultat de la vérification du paiement, rappel 24 h avant et lien « Je confirme ma présence ».

**En local, rien de tout cela n'est nécessaire** : avec `EMAIL_MODE=journal`, l'e-mail s'affiche dans le terminal
de l'API (voir `docs/tester-en-local.md`). Ce guide sert pour un environnement de **test en ligne** (« préproduction »)
et pour la **production**.

Durée totale : environ 1 h de travail, plus **24 h à quelques jours** d'attente (DNS et validation par Amazon).
Commencez donc tôt, bien avant le pilote.

---

## Étape 1. Avoir un nom de domaine (une seule fois)

Les e-mails doivent partir d'une adresse à vous, par exemple `rdv@smartrdv.cm`. Une adresse Gmail ne convient pas :
les messageries la prendraient pour du spam.

- Achetez le domaine (ex. `smartrdv.cm` ou `smartrdv.com`) chez un registraire, ou dans **Route 53** (le service DNS d'Amazon).
- **Avantage de Route 53** : SES ajoute lui-même les enregistrements DNS de l'étape 4 en un clic.
  **Inconvénient** : un service AWS de plus (environ 0,50 $ par mois et par domaine).

## Étape 2. Sécuriser le compte AWS (une seule fois)

Si ce n'est pas déjà fait (le fil Cognito en a peut-être besoin aussi) :

1. Créez le compte AWS **au nom de la société** (Allemagne), avec une adresse e-mail de la société.
2. Activez la **MFA** (authentification à deux facteurs) sur le compte « root » (propriétaire), puis ne l'utilisez plus au quotidien.
3. Créez un utilisateur pour vous dans **IAM Identity Center** (gestion des accès) et travaillez avec lui.
4. Mettez une **alerte de budget** (*Billing → Budgets*), par exemple 20 €/mois, pour être prévenue d'une dépense anormale.

## Étape 3. Choisir la région (une seule fois)

Choisissez une région **en Europe**, à cause du RGPD (Règlement général sur la protection des données) :
**eu-central-1 (Francfort)** est conseillée, car la société est en Allemagne.
Prenez la **même région** pour SES, la base de données et l'API. Toutes les étapes suivantes se font dans cette région
(menu en haut à droite de la console AWS).

## Étape 4. Vérifier le domaine dans SES

Dans la console AWS : **Amazon SES → Configuration → Identities → Create identity → Domain**.

1. Tapez votre domaine (`smartrdv.cm`).
2. Cochez **Easy DKIM**, clé **RSA 2048 bits**.
   DKIM (DomainKeys Identified Mail) est une signature : elle prouve que l'e-mail vient bien de vous.
3. Cochez **Use a custom MAIL FROM domain** et tapez `mail.smartrdv.cm`.
   Cela permet à SPF (Sender Policy Framework, la liste des serveurs autorisés à envoyer pour vous) de fonctionner avec votre domaine.
4. SES affiche des enregistrements DNS à ajouter chez votre registraire (ou automatiquement avec Route 53) :
   - 3 enregistrements **CNAME** pour DKIM ;
   - 1 **MX** et 1 **TXT** (`v=spf1 include:amazonses.com ~all`) pour `mail.smartrdv.cm`.
5. Ajoutez vous-même un enregistrement **DMARC** (Domain-based Message Authentication), qui dit aux messageries
   quoi faire d'un e-mail qui prétend venir de vous sans les signatures :
   - nom : `_dmarc.smartrdv.cm`, type **TXT** ;
   - valeur pour commencer : `v=DMARC1; p=none; rua=mailto:dmarc@smartrdv.cm`
   - après 2 à 4 semaines sans problème, passez à `p=quarantine` (les faux e-mails vont dans les spams).
6. Attendez que l'identité passe à **Verified** (de quelques minutes à 72 h).

## Étape 5. Sortir du « bac à sable » (sandbox)

Au début, SES est en **bac à sable** : il n'envoie qu'aux adresses que vous avez vérifiées une par une,
et seulement 200 e-mails par jour. Parfait pour un test en ligne, impossible pour de vrais patients.

**Amazon SES → Account dashboard → Request production access**. Remplissez en anglais, honnêtement :

- *Mail type* : **Transactional** (e-mails liés à une action du patient, pas de publicité).
- *Website URL* : l'adresse du site SmartRDV (une page en ligne, même simple, aide beaucoup).
- *Use case description*, exemple à adapter :
  > SmartRDV is a medical appointment booking platform in Cameroon (company registered in Germany).
  > We only send transactional emails to patients who created an account and booked an appointment:
  > payment verification result, a reminder 24 hours before the appointment with a link to confirm attendance.
  > Pilot: about 200 patients, fewer than 1,000 emails per month. No marketing emails.
  > Bounces and complaints are handled by the SES account-level suppression list, and we monitor them in SES.

La réponse arrive en général sous 24 h. Si Amazon refuse ou pose des questions, répondez simplement dans le même dossier.

## Étape 6. Donner à l'API le droit d'envoyer, et seulement ça

Principe du **moindre privilège** : l'API ne doit pouvoir faire **que** envoyer des e-mails depuis votre domaine.

- **En production**, l'API tournera sur AWS : on lui donne un **rôle IAM** (une identité de service, sans mot de passe à
  stocker). La librairie AWS trouve ce rôle toute seule. Rien à copier, rien à cacher : c'est la méthode recommandée.
- **N'utilisez pas de clé d'accès** (`AWS_ACCESS_KEY_ID`) en production. Si un jour il en faut une (par exemple
  pour un test depuis votre PC), elle ne va **jamais** dans Git ni dans le chat.

Politique (règles d'accès) à attacher au rôle, en remplaçant la région, le numéro de compte et le domaine :

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "ses:SendEmail",
      "Resource": "arn:aws:ses:eu-central-1:123456789012:identity/smartrdv.cm",
      "Condition": { "StringEquals": { "ses:FromAddress": "rdv@smartrdv.cm" } }
    }
  ]
}
```

## Étape 7. Les réglages de l'API

| Variable | Exemple | À quoi elle sert |
|---|---|---|
| `EMAIL_MODE` | `ses` | Envoyer pour de vrai (c'est la valeur par défaut en production). |
| `EMAIL_EXPEDITEUR` | `SmartRDV <rdv@smartrdv.cm>` | L'expéditeur, sur le domaine vérifié à l'étape 4. |
| `EMAIL_REPONSE_A` | `support@smartrdv.cm` | Où arrivent les réponses des patients (ex. paiement refusé par erreur). Une vraie boîte, lue chaque jour. |
| `AWS_REGION` | `eu-central-1` | La région choisie à l'étape 3. |
| `SITE_URL` | `https://smartrdv.cm` | Pour le lien « Je confirme ma présence ». |

L'API **refuse de démarrer** en production s'il manque `EMAIL_EXPEDITEUR`, `AWS_REGION` ou `SITE_URL` :
mieux vaut une erreur visible tout de suite qu'aucun e-mail envoyé.

## Étape 8. Surveiller les e-mails qui n'arrivent pas

- **Liste de suppression** (*Configuration → Suppression list*) : vérifiez qu'elle est active pour **Bounces** et
  **Complaints**. SES n'écrit alors plus aux adresses inexistantes ni aux personnes qui ont signalé un spam.
  C'est important : au-delà d'environ 5 % d'e-mails rejetés, Amazon peut suspendre l'envoi.
- **Tableau de bord** (*Reputation metrics*) : regardez-le une fois par semaine pendant le pilote.
- **Plus tard (pas encore codé)** : être prévenue automatiquement d'un rejet, pour afficher à l'admin
  « e-mail invalide, appelez le patient ». Il faudra un *configuration set* et une notification (Amazon SNS).

## Coût

Voir la [page des prix d'Amazon SES](https://aws.amazon.com/ses/pricing/). Pour le pilote (moins de 1 000 e-mails par mois),
le coût est de l'ordre de quelques centimes à quelques euros par mois.

## Liste de contrôle avant le pilote

- [ ] Domaine acheté
- [ ] Compte AWS : MFA sur le root, utilisateur personnel, alerte de budget
- [ ] Identité du domaine **Verified** dans SES (DKIM + MAIL FROM)
- [ ] Enregistrement DMARC ajouté
- [ ] Accès production accordé (sortie du bac à sable)
- [ ] Rôle IAM de l'API avec la seule permission `ses:SendEmail`
- [ ] Variables de l'étape 7 réglées sur le serveur
- [ ] Boîte `EMAIL_REPONSE_A` créée et lue chaque jour
- [ ] Essai réel : un rendez-vous de test, validé par l'admin, e-mail reçu (et pas dans les spams) sur Gmail, Yahoo et Outlook
