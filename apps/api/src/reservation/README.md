# Module réservation (architecture hexagonale légère)

- `domaine/` : les règles métier pures (limite de 2 rendez-vous, crédit, délais). Aucune dépendance à un outil extérieur, donc testées sans base de données.
- `ports/` : ce dont le domaine a besoin, décrit comme des interfaces (envoyer un SMS, un e-mail, lire les rendez-vous).
- `adaptateurs/` : les vrais outils branchés sur les ports (PostgreSQL, fournisseur SMS, Amazon SES, paiement manuel ; plus tard MTN MoMo / Orange Money).
- `api/` : les points d'entrée appelés par le site.

Les dossiers `adaptateurs/` et `api/` seront remplis à l'étape suivante.
