# Module réservation (architecture hexagonale légère)

- `domaine/` : les règles métier pures (limite de 2 rendez-vous, garde de 15 min, crédit, délais). Aucune dépendance à un outil extérieur, donc testées sans base de données.
- `ports/` : ce dont le module a besoin, décrit comme des interfaces (lire/écrire les rendez-vous, l'heure, envoyer un SMS ou un e-mail).
- `application/` : le parcours étape par étape (réserver, saisir le paiement, annuler). Il demande au domaine ce qui est permis et passe par les ports.
- `adaptateurs/` : les vrais outils branchés sur les ports (aujourd'hui PostgreSQL ; plus tard fournisseur SMS, Amazon SES, MTN MoMo / Orange Money).
- `api/` : les points d'entrée HTTP appelés par le site.

## Parcours du patient

```
choisir un créneau ──► en_attente_paiement (créneau gardé 15 min)
      │                    │ référence saisie à temps          │ pas de référence après 15 min
      │                    ▼                                    ▼
      │              paiement_a_verifier (admin : 2 h, 8 h-20 h)   reservation_expiree (créneau libéré)
      │                    │ admin valide          │ admin rejette
      ▼                    ▼                       ▼
 payé avec un crédit ─► confirme              paiement_rejete
                           │ le patient annule > 24 h avant : crédit de 500 FCFA
                           ▼
                     annule_patient
```

Une référence déjà utilisée est refusée et notée dans le journal d'audit (`paiement.reference_en_double`).
