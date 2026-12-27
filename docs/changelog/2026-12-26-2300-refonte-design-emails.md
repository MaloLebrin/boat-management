# Refonte du design et des textes des e-mails

**Date** : 26 décembre 2026
**Issue** : #1315

## Contexte

Chaque gabarit répétait ses styles, avec un bleu et des gris absents de l'application. Des textes français n'avaient pas d'accents et certains boutons n'étaient qu'en anglais.

## Ce qui change

- **Design.** Bandeau marine, filet et bouton corail, fond crème : la palette de l'application, lue dans un seul fichier (`app/services/email/email_theme.ts`). Mise en page vérifiée à 375 px.
- **Structure.** Un titre, une phrase utile, les données, un bouton. Aperçu de boîte de réception (preheader) sur tous les e-mails.
- **E-mails bilingues.** Ils le restent : le français, puis l'anglais, accents corrigés, objets raccourcis, boutons dans les deux langues. Textes déplacés dans `emails.json`. Le nom du plan est traduit et les types de documents ne s'affichent plus sous leur identifiant technique.
- **E-mails du site** (simulateur, contact) : passage au tutoiement, comme le reste du site.
- **Marque blanche.** Le bouton prend la couleur de l'organisation, comme le bandeau. Le texte passe en foncé sur une couleur claire.
- **Rapport mensuel.** Les heures moteur s'affichent sous le nom du bateau : le tableau tient sur mobile.
- **Aperçus.** `/dev/mails` couvre tous les e-mails, `?brand=1` montre la marque blanche.

- **Mots très longs.** Une adresse ou une référence sans espace est coupée au lieu d'élargir l'e-mail sur mobile ; les mots courants restent entiers.
- **Couleur de marque très claire.** Le bouton reçoit un contour pour rester visible sur la carte.
- **Module désactivé.** Son nom est traduit dans chaque langue (« Location » / « Charter »).
- **Version texte des rappels.** Les dates y figurent en français et en anglais.

## Ce qui ne change pas

Destinataires, déclencheurs, fréquence et clés de déduplication.

## Tests

`tests/unit/hygiene/email_design.spec.ts` (couleurs, contrastes, fragments), `tests/functional/dev/mail_previews.spec.ts` (chaque aperçu, avec et sans marque), photographies de `email_queue_payloads` régénérées.
