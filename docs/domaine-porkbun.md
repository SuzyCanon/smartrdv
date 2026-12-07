# Le nom de domaine `smart-rdv.com` chez Porkbun

Décision du 7 déc. 2026 : le domaine est **`smart-rdv.com`** (`smartrdv.com` était déjà pris), acheté chez
**Porkbun** (un bureau d'enregistrement, ou *registrar*). Ce guide explique, pas à pas :

1. sécuriser le compte Porkbun ;
2. acheter le domaine au nom de la société ;
3. saisir les **enregistrements DNS** dont Amazon a besoin (SES pour les e-mails, Cognito pour la connexion) ;
4. vérifier que tout marche.

Les écrans de Porkbun sont en anglais : les noms des boutons sont donnés en anglais, **en gras**.

## Vocabulaire

- **DNS** (*Domain Name System*) : le « carnet d'adresses » d'Internet. Chaque **enregistrement** (*record*) dit
  par exemple « les e-mails de ce domaine sont signés par Amazon » ou « connexion.smart-rdv.com, c'est tel serveur ».
- Types d'enregistrements utilisés ici :
  - **CNAME** : « ce nom est un autre nom pour... » ;
  - **TXT** : un texte lu par les autres services (règles anti-spam) ;
  - **MX** : « les e-mails pour ce nom vont vers ... » ;
  - **A** / **ALIAS** : l'adresse du serveur du site (on la réglera avec l'hébergement).

---

## Partie 1 : sécuriser le compte Porkbun (avant d'acheter)

Qui contrôle le domaine contrôle le site et les e-mails : ce compte doit être aussi protégé que le compte AWS.

1. Créez le compte avec une **adresse e-mail de la société** (pas une adresse personnelle).
2. **Account** > **Account Settings** > activez la **vérification en deux étapes** :
   - une **appli d'authentification** (Google Authenticator, Microsoft Authenticator...) :
     [guide Porkbun](https://kb.porkbun.com/article/19-how-to-enable-app-based-two-factor-authentication) ;
   - si possible aussi une **clé de sécurité ou une passkey** (*WebAuthn*), plus résistante au hameçonnage.
3. Notez les **codes de secours** et rangez-les hors de l'ordinateur (coffre-fort, gestionnaire de mots de passe).

## Partie 2 : acheter `smart-rdv.com`

1. Sur https://porkbun.com, cherchez `smart-rdv.com`. S'il est affiché comme disponible, ajoutez-le au panier
   pour **1 an** (renouvelé automatiquement ensuite).
2. Coordonnées (*contact*) : mettez le **nom de la société** dans **Organization**, avec son adresse en Allemagne.
   Le domaine appartient ainsi à la société, pas à une personne.
3. Gardez **WHOIS Privacy** activé (c'est le réglage par défaut, gratuit) : vos coordonnées ne sont pas publiées.
4. Payez. Puis, dans **Domain Management**, sur la ligne du domaine :
   - **Auto-Renew** : **activé** ([guide](https://porkbun.com/llms/kb/70)). Un domaine qui expire, c'est le site et
     les e-mails coupés, et quelqu'un peut le racheter ;
   - **Lock** (verrouillage du transfert) : **activé**. Personne ne peut alors déplacer le domaine chez un autre
     vendeur sans que vous le déverrouilliez d'abord ;
   - vérifiez que la carte bancaire enregistrée est valable au moins un an.
5. **Boîtes de réception** : SmartRDV n'a pas encore de messagerie. L'offre gratuite **Email Forwarding** de Porkbun
   ([guide](https://porkbun.com/llms/kb/10)) renvoie les e-mails reçus vers votre boîte actuelle. Créez au moins :
   - `support@smart-rdv.com` (les réponses des patients) ;
   - `dmarc@smart-rdv.com` (les rapports anti-usurpation, voir plus bas) ;
   - `aws@smart-rdv.com` (l'adresse du compte AWS).

   Porkbun ajoute alors lui-même 2 enregistrements **MX** (`fwd1.porkbun.com`, `fwd2.porkbun.com`) et un **TXT**
   `v=spf1 include:_spf.porkbun.com ~all` sur le domaine principal. **Ne les supprimez pas.**

## Partie 3 : saisir les enregistrements DNS demandés par Amazon

### La règle d'or du champ « Host »

Chez Porkbun : **Domain Management** > bouton **DNS** sous le domaine > **Add Record**
([guide](https://porkbun.com/llms/kb/231)). Le champ **Host** ne prend que **le début du nom** : Porkbun ajoute
`.smart-rdv.com` tout seul.

Amazon, lui, affiche le nom **complet**. Il faut donc **enlever `.smart-rdv.com` à la fin** :

| Amazon affiche | À taper dans **Host** chez Porkbun |
|---|---|
| `abc123._domainkey.smart-rdv.com` | `abc123._domainkey` |
| `mail.smart-rdv.com` | `mail` |
| `_dmarc.smart-rdv.com` | `_dmarc` |
| `smart-rdv.com` (le domaine lui-même) | *(laisser vide)* |

Erreur la plus fréquente : laisser `.smart-rdv.com` dans **Host**. On obtient alors `...smart-rdv.com.smart-rdv.com`
et Amazon ne trouve rien. Dans **Answer**, recopiez la valeur d'Amazon **telle quelle** (copier-coller). Laissez
**TTL** par défaut.

### A. Les e-mails (Amazon SES), voir [amazon-ses-production.md](amazon-ses-production.md) étape 4

Quand vous créez l'identité `smart-rdv.com` dans SES (région Francfort), SES affiche ces enregistrements :

| Type | Host (Porkbun) | Answer | Priorité |
|---|---|---|---|
| CNAME | `xxxx1._domainkey` | `xxxx1.dkim.amazonses.com` | |
| CNAME | `xxxx2._domainkey` | `xxxx2.dkim.amazonses.com` | |
| CNAME | `xxxx3._domainkey` | `xxxx3.dkim.amazonses.com` | |
| MX | `mail` | `feedback-smtp.eu-central-1.amazonses.com` | 10 |
| TXT | `mail` | `v=spf1 include:amazonses.com ~all` | |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:dmarc@smart-rdv.com` | |

- Les `xxxx` sont propres à votre compte : **copiez-les depuis SES**, ne les tapez pas à la main.
- Les 3 CNAME sont la signature **DKIM** (*DomainKeys Identified Mail*), qui prouve que l'e-mail vient bien de vous.
- Le MX et le TXT sur `mail` sont le **MAIL FROM personnalisé** : ils permettent à **SPF** (*Sender Policy Framework*,
  la liste des serveurs autorisés à envoyer pour vous) de fonctionner.
- Le TXT `_dmarc` (**DMARC**, *Domain-based Message Authentication*) dit aux messageries quoi faire d'un faux e-mail
  qui prétend venir de vous. Commencez par `p=none` ; après 2 à 4 semaines sans problème, passez à `p=quarantine`.
- On ne touche **pas** au TXT SPF de Porkbun sur le domaine principal : un seul enregistrement SPF par nom.

### B. La connexion (Cognito avec vos propres adresses), voir [aws-cognito.md](aws-cognito.md) étape 7

Seulement pour la production, quand vous passez des adresses `...amazoncognito.com` à
`connexion.smart-rdv.com` (patients) et `connexion-equipe.smart-rdv.com` (équipe).

1. **Le certificat** (le cadenas HTTPS) : console AWS, région **us-east-1 (Virginie)**, service **Certificate Manager**
   (ACM) > **Request** > certificat public pour `connexion.smart-rdv.com` et `connexion-equipe.smart-rdv.com`,
   validation **DNS**. ACM affiche un CNAME par adresse :

   | Type | Host (Porkbun) | Answer |
   |---|---|---|
   | CNAME | `_abc....connexion` | `_def....acm-validations.aws.` |
   | CNAME | `_ghi....connexion-equipe` | `_jkl....acm-validations.aws.` |

   Laissez ces deux enregistrements **pour toujours** : ACM s'en sert pour renouveler le certificat chaque année.
2. **Le domaine Cognito** : dans chaque annuaire, **Domaine** > **Domaine personnalisé**, choisissez le certificat.
   Cognito affiche une **cible d'alias** (*alias target*) du type `d1234abcd.cloudfront.net`. Ajoutez :

   | Type | Host (Porkbun) | Answer |
   |---|---|---|
   | CNAME | `connexion` | la cible d'alias de l'annuaire « patients » |
   | CNAME | `connexion-equipe` | la cible d'alias de l'annuaire « équipe » |

   Cognito exige que `smart-rdv.com` lui-même ait déjà une adresse (un enregistrement A ou ALIAS). Si Cognito refuse
   à cause du « domaine parent », c'est que le site n'est pas encore hébergé : on fera cette étape avec l'hébergement.

### C. Le site (plus tard)

Les enregistrements `A`/`ALIAS` de `smart-rdv.com`, `www` et `admin` seront donnés par l'hébergeur du site.
Porkbun a peut-être mis des enregistrements de « parking » (page d'attente) sur le domaine : on les remplacera à ce moment-là.

## Partie 4 : vérifier

- **SES** : l'identité `smart-rdv.com` passe à **Verified**, et le MAIL FROM à **Successful** (de quelques minutes à 72 h).
- **ACM** : le certificat passe à **Issued**.
- Depuis PowerShell, vous pouvez lire un enregistrement vous-même :

  ```powershell
  Resolve-DnsName -Type TXT _dmarc.smart-rdv.com
  Resolve-DnsName -Type CNAME connexion.smart-rdv.com
  ```

Si rien ne change après 24 h, relisez le champ **Host** (la règle d'or).

## Et Route 53 ?

On pourrait confier le DNS à **Route 53**, le service DNS d'Amazon, tout en gardant le domaine chez Porkbun. Il suffit
de remplacer les « serveurs de noms » (*nameservers*) de Porkbun par ceux que Route 53 donne.

- **Avantages** : SES et ACM créent leurs enregistrements eux-mêmes, en un clic (moins d'erreurs de saisie) ; les
  adresses vers les services AWS (ALIAS) sont plus simples.
- **Inconvénients** : 0,50 $ par mois de plus ; le domaine et le DNS sont à deux endroits ; le changement de serveurs
  de noms est une étape délicate (une erreur coupe le site et les e-mails le temps de corriger), et il faut recopier
  dans Route 53 les enregistrements du renvoi d'e-mails de Porkbun.

**Recommandation** : rester sur le DNS de Porkbun. Il n'y a qu'une douzaine d'enregistrements, saisis une fois,
et tout reste au même endroit. On pourra passer à Route 53 plus tard si l'hébergement le rend utile.
