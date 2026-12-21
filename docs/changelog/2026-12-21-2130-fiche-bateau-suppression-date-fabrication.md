# 2026-12-21 — Fiche bateau : suppression de « Date de fabrication », doublon de « Année de construction » (#1176)

Le formulaire coque demandait à la fois une **date de fabrication** (`boats.manufactured_at`) et une **année de construction** (`boats.year_built`) : la même information, saisie deux fois. La date était enregistrée mais lue nulle part (ni fiche, ni IA, ni PDF, ni simulateur) ; l'année est celle qu'utilise tout le produit.

- **Formulaire.** Le champ « Date de fabrication » disparaît du formulaire coque (création et édition). Seule « Année de construction » reste.
- **Données.** La migration `1911500000000_drop_manufactured_at_from_boats` reporte l'année de `manufactured_at` dans `year_built` quand celui-ci est vide (année comprise entre 1800 et 2200, bornes du validateur), puis supprime la colonne. Une année déjà saisie n'est jamais écrasée. `down()` recrée la colonne, vide.
- **Back.** `manufacturedAt` retiré du modèle `Boat`, des validateurs de création/édition, de `BoatHullService`, de `toEditForm` et des types `BoatHullPayload` / `BoatEditPayload`. Un `manufacturedAt` encore envoyé est ignoré par la validation.
- **Hors périmètre.** Moteurs, voiles et gréement gardent leur propre date de fabrication. La clé i18n `boats.hullFields.manufacturedAt` est conservée : le formulaire des voiles la réutilise.
- **Tests.** `tests/integration/db/drop_boat_manufactured_at.spec.ts` (colonne absente, report d'année : vide → rempli, valeur existante conservée, date absurde ignorée) ; `boat_transformer.spec.ts` vérifie que `toEditForm` ne sert plus la date.
