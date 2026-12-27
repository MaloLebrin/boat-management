# 2026-12-26 — Simulateur : une nouvelle simulation envoie un nouveau rapport (#1310)

Un visiteur qui refaisait une simulation avec la même adresse voyait « envoyé » mais ne recevait rien.

- **Cause.** La clé de déduplication du rapport ne tenait qu'à l'adresse, et elle n'est jamais purgée : un seul rapport par adresse, à vie. L'adresse y figurait deux fois, dans une colonne de 255 caractères : au-delà d'environ 115 caractères, elle ne recevait aucun rapport.
- **Rapport.** La clé porte l'identifiant du contact, le jour et l'empreinte du contenu. Une simulation différente, ou la même un autre jour, envoie un rapport ; un double envoi le même jour n'en envoie qu'un.
- **Relances J+3 et J+7.** Toujours une seule séquence par adresse, mais rédigée le jour de l'envoi par `SendSimulatorNurturingEmail` : la relance J+7 donne les montants de la dernière simulation, dans la dernière langue choisie. Un contact supprimé entre-temps n'est plus relancé. Les relances déjà en file partent avec leur ancien contenu.
- **Tests.** Simulations répétées, différentes ou identiques, adresse longue, montants de la relance J+7, contact supprimé.
