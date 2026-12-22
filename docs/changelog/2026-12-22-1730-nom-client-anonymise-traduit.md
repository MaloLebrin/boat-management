# 2026-12-22 — Client anonymisé : nom de remplacement dans la langue de l'admin (#1192)

L'anonymisation RGPD écrivait « Client anonymisé » en français sur la fiche et sur les réservations liées, même quand l'admin utilise l'application en anglais.

- **Cause.** `ClientService.anonymize` écrivait des chaînes en dur, reprises ensuite par les listes, les PDF, les exports et les devis nés d'une réservation.
- **Correctif.** Le service reçoit l'`i18n` de la requête et écrit `clients.gdpr.placeholderFirstName` / `placeholderLastName` : « Client anonymisé » ou « Anonymized client », dans la langue de l'admin qui anonymise. Le même nom va sur les réservations.
- **Pourquoi à l'écriture.** Une organisation n'a pas de locale propre, et le nom est recopié ou lu brut à une quarantaine d'endroits (instantanés de factures, FEC, CSV, iCal, API publique, recherche et tri SQL). Un marqueur traduit à l'affichage ressortirait tel quel au premier lecteur oublié.
- **RGPD inchangé.** Mêmes données effacées, documents supprimés, fiche gelée, opération idempotente.
- **Clients déjà anonymisés.** Ils gardent « Client anonymisé », y compris dans une organisation anglophone : aucune reprise de données, la langue voulue n'étant enregistrée nulle part.
- **Aide de l'assistant.** La fiche `clients-gdpr` précise ce que l'anonymisation ne modifie pas : les devis et factures existants et les états des lieux signés conservent le nom du client.
- **Tests.** `tests/functional/clients/client_anonymize.spec.ts` : fiche, réservation et devis, en anglais et en français ; repli sur la langue de la requête quand l'admin n'en a pas enregistré.
