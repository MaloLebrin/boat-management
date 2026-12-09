# Guide utilisateur — Importer sa flotte (bateaux et clients)

Ce guide explique comment charger en une fois vos **bateaux** et vos
**clients** dans FleetAi à partir d'un classeur Excel (`.xlsx`) ou d'un
fichier CSV, au lieu de les créer un par un. C'est le moyen le plus rapide de
démarrer quand votre flotte vit aujourd'hui dans un tableur.

> Ce guide existe aussi **dans l'application** : **Réglages › Import /
> Export › Aide › « Guide complet de préparation du fichier »**, ou
> directement `/settings/import/guide`.

## À qui s'adresse l'import

| Type de données | Plans                                                      | Rôle                                 |
| --------------- | ---------------------------------------------------------- | ------------------------------------ |
| **Bateaux**     | Tous les plans (Starter, Pro, Entreprise)                  | **Administrateur** de l'organisation |
| **Clients**     | Plan **Entreprise**, ou module **CRM & facturation** actif | **Administrateur** de l'organisation |

Un membre, un mécanicien ou un propriétaire de bateau n'a pas accès à l'import.

Les bateaux et les clients importés rejoignent **toute l'organisation** : il
n'y a pas de bateau à choisir dans le formulaire. Une fois importés, ils se
modifient et se suppriment comme s'ils avaient été créés à la main.

## En deux minutes

1. Allez dans **Réglages › Import / Export**.
2. Choisissez le type **« Bateaux (flotte) »** ou **« Clients (CRM) »**.
3. Cliquez sur **« Télécharger le modèle (.xlsx) »**, remplissez-le (une ligne
   par bateau ou par client) et enregistrez-le.
4. Sélectionnez votre fichier et cliquez sur **« Prévisualiser »**.
5. Vérifiez l'aperçu : chaque ligne est marquée **OK**, **Erreur** ou
   **Déjà présente**.
6. Cliquez sur **« Importer N lignes »**. Seules les lignes **OK** sont
   enregistrées.

Rien n'est écrit avant la confirmation : vous pouvez annuler à tout moment
depuis l'aperçu.

> **Conseil d'ordre** : importez d'abord les **bateaux**, puis les
> **clients**. Les deux imports sont indépendants (un client n'est pas
> rattaché à un bateau par le fichier), mais une flotte en place rend la suite
> de la prise en main plus naturelle.

## Préparer le fichier — règles communes

- **Partez du modèle** : ses en-têtes sont toujours reconnues, dans votre
  langue.
- **La première feuille** du classeur est lue, les autres sont ignorées.
- **La ligne 1 contient les en-têtes**, une colonne par information.
- **Chaque ligne suivante est un bateau (ou un client).** Les lignes
  entièrement vides sont ignorées.
- Les en-têtes sont reconnues **sans tenir compte de la casse ni des
  accents** (`Année`, `ANNEE` et `annee` sont équivalents), en français comme
  en anglais. L'ordre des colonnes est libre.
- Les colonnes qui ne correspondent à rien (couleur, emplacement, remarques
  internes…) sont **ignorées** : inutile de les supprimer de votre tableur.
- Une cellule optionnelle peut rester **vide**.

## Bateaux

### Colonnes

| Colonne             | Obligatoire | En-têtes reconnues                                                               | Contenu attendu                                         |
| ------------------- | ----------- | -------------------------------------------------------------------------------- | ------------------------------------------------------- |
| **Nom**             | Oui         | `nom`, `nom du bateau`, `bateau`, `navire`, `name`, `boat`, `boat name`          | 2 à 120 caractères                                      |
| **Marque**          | Non         | `marque`, `constructeur`, `chantier`, `manufacturer`, `brand`, `builder`, `make` | Texte, 120 caractères max                               |
| **Modèle**          | Non         | `modèle`, `type de bateau`, `model`                                              | Texte, 120 caractères max (ex. `Oceanis 40.1`)          |
| **Année**           | Non         | `année`, `année de construction`, `millésime`, `year`, `year built`              | Année sur 4 chiffres, entre 1800 et 2200                |
| **Longueur**        | Non         | `longueur`, `longueur (m)`, `length`, `length (m)`, `loa`                        | **En mètres** : `12,1`, `12.1` ou `12,1 m`. Maximum 500 |
| **Immatriculation** | Non         | `immatriculation`, `immat`, `registration`, `registration number`                | Texte, 64 caractères max (ex. `SM 123456`)              |
| **Numéro de coque** | Non         | `HIN`, `CIN`, `numéro de coque`, `hull id`                                       | Texte, 64 caractères max                                |
| **Port d'attache**  | Non         | `port d'attache`, `port`, `home port`                                            | Texte, 120 caractères max                               |

**La marque est rapprochée du catalogue FleetAi** : `BENETEAU`, `beneteau`
ou `Bénéteau` deviennent tous `Bénéteau`. Une marque absente du catalogue est
gardée telle que vous l'avez écrite.

### Exemple

| Nom      | Marque   | Modèle       | Année | Longueur | Immatriculation | HIN             | Port d'attache     |
| -------- | -------- | ------------ | ----- | -------- | --------------- | --------------- | ------------------ |
| Albatros | Bénéteau | Oceanis 40.1 | 2019  | 12,1     | SM 123456       | FR-BEN12345C919 | La Trinité-sur-Mer |
| Mistral  | JEANNEAU | Sun Odyssey  | 2015  | 11,5 m   |                 |                 | Lorient            |
| Zodiac 1 |          |              |       |          |                 |                 |                    |

### Ce qui bloque une ligne ou un import

- **Doublons** : un bateau qui porte **déjà ce nom** (majuscules ignorées) ou
  **cette immatriculation** dans votre organisation est marqué **« Déjà
  présent »** et ignoré. Les bateaux **vendus** et ceux **dans la corbeille**
  comptent aussi : restaurez-les depuis la corbeille plutôt que de les
  réimporter. Deux lignes identiques dans le fichier : seule la première est
  gardée.
- **Plafond de bateaux du plan** : si le fichier contient plus de bateaux que
  votre plan n'en autorise encore, l'aperçu vous l'indique avec un lien vers
  la facturation. Retirez des lignes ou changez de plan avant de confirmer.
- **Moteurs, équipements, équipage** : ils ne sont pas importés par ce
  fichier. Ajoutez-les ensuite depuis la fiche de chaque bateau.

## Clients

### Colonnes

| Colonne               | Obligatoire | En-têtes reconnues                                                | Contenu attendu                                |
| --------------------- | ----------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| **Prénom**            | Oui         | `prénom`, `first name`, `firstname`, `given name`                 | 100 caractères max                             |
| **Nom**               | Oui         | `nom`, `nom de famille`, `last name`, `lastname`, `surname`       | 100 caractères max                             |
| **E-mail**            | Non         | `e-mail`, `email`, `mail`, `courriel`, `adresse e-mail`           | Adresse valide (`prenom.nom@exemple.fr`)       |
| **Téléphone**         | Non         | `téléphone`, `tel`, `mobile`, `portable`, `phone`, `phone number` | Libre : `06 12 34 56 78`, `+33 6 12 34 56 78`… |
| **Adresse**           | Non         | `adresse`, `adresse postale`, `address`                           | Texte, 1 000 caractères max                    |
| **Notes**             | Non         | `notes`, `note`, `commentaire(s)`, `comment(s)`                   | Texte, 5 000 caractères max                    |
| **Consentement RGPD** | Non         | `consentement`, `consentement RGPD`, `RGPD`, `GDPR`, `consent`    | `oui` / `non` (voir ci-dessous)                |

> Attention : dans un fichier **clients**, la colonne `Nom` désigne le **nom
> de famille**. Dans un fichier **bateaux**, elle désigne le nom du bateau.

### Consentement RGPD

Le consentement doit être **explicite** :

- **Oui** : `oui`, `o`, `yes`, `y`, `vrai`, `true`, `1`, `x` — la date de
  l'import est enregistrée comme date du consentement.
- **Non** : `non`, `n`, `no`, `faux`, `false`, `0`, **ou cellule vide**.
- Toute autre valeur (`peut-être`, `?`) met la ligne en **Erreur** plutôt que
  de supposer un consentement.

Ne cochez « oui » que si le client a réellement donné son accord.

### Exemple

| Prénom  | Nom     | E-mail                     | Téléphone         | Adresse                                  | Notes         | Consentement RGPD |
| ------- | ------- | -------------------------- | ----------------- | ---------------------------------------- | ------------- | ----------------- |
| Camille | Martin  | camille.martin@example.com | 06 12 34 56 78    | 1 quai du Port, 56470 La Trinité-sur-Mer | Client fidèle | oui               |
| Léo     | Bernard |                            | +33 6 98 76 54 32 |                                          |               |                   |

### Doublons

Un client de votre organisation qui a **déjà cet e-mail** (majuscules
ignorées) **ou ce téléphone** est marqué **« Déjà présent »** et ignoré. Le
téléphone est comparé chiffre à chiffre : `06 12 34 56 78`,
`+33 6 12 34 56 78` et `0033612345678` sont le même numéro. Un client sans
e-mail ni téléphone n'est jamais considéré comme un doublon.

## Préparer un fichier CSV

Mêmes colonnes, mêmes règles. En plus :

- séparateur **point-virgule** (`;`) — c'est le format « CSV » d'Excel en
  français ;
- encodage **UTF-8** (avec ou sans BOM) ;
- une valeur qui contient un `;` doit être entre guillemets
  (`"Quai A; ponton 3"`).

```
Nom;Marque;Modèle;Année;Longueur;Immatriculation;HIN;Port d'attache
Albatros;Bénéteau;Oceanis 40.1;2019;12,1;SM 123456;FR-BEN12345C919;La Trinité-sur-Mer
```

## Limites

- **2 Mo** et **2 000 lignes** par fichier. Au-delà, le fichier est refusé :
  découpez-le en plusieurs fichiers.
- Au-delà de **500 lignes**, l'import confirmé se fait **en arrière-plan** :
  vous recevez une notification quand il est terminé (ou s'il a échoué).
- Une seule prévisualisation en attente par utilisateur : lancer un nouvel
  aperçu remplace le précédent.
- **L'import est tout ou rien** : si un problème survient pendant
  l'enregistrement, aucune ligne n'est écrite. Il suffit de relancer.

## Lire l'aperçu

L'aperçu affiche les 50 premières lignes et le décompte complet :
_« N lignes valides sur M — X erreurs — Y doublons ignorés »_.

| Statut            | Signification                                           | Que faire                                                                          |
| ----------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **OK**            | La ligne sera enregistrée à la confirmation.            | Rien.                                                                              |
| **Erreur**        | Une colonne est invalide ; le message précise laquelle. | Corrigez le fichier et relancez l'aperçu, ou importez tout de suite les lignes OK. |
| **Déjà présente** | Le bateau ou le client existe déjà (voir « Doublons »). | Rien : la ligne est ignorée. Réimporter le même fichier est donc sans risque.      |

## Erreurs fréquentes

| Message                                                              | Cause                                                                                             | Correction                                                                          |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| _En-têtes manquantes dans le fichier : name_                         | Aucune colonne de nom reconnue (bateaux), ou prénom/nom absents (clients).                        | Renommez l'en-tête avec une écriture des tableaux ci-dessus, ou repartez du modèle. |
| _Année attendue entre 1800 et 2200_                                  | `2019-2020`, `env. 2010`, `19`.                                                                   | Une seule année sur 4 chiffres.                                                     |
| _Longueur attendue en mètres (ex. 12,5)_                             | Longueur en pieds (`40'`), en centimètres (`1210`) ou avec du texte.                              | Convertissez en mètres (1 pied = 0,3048 m).                                         |
| _Adresse e-mail invalide_                                            | Faute de frappe, espace, deux adresses dans la cellule.                                           | Une seule adresse par cellule ; mettez l'autre dans les notes.                      |
| _Oui ou non attendu (vide vaut non)_                                 | Valeur de consentement non reconnue.                                                              | `oui`, `non` ou cellule vide.                                                       |
| _… bateaux dans le fichier, mais votre plan n'en permet plus que …_  | Plafond de bateaux du plan dépassé.                                                               | Retirez des lignes ou passez à un plan supérieur.                                   |
| _Un bateau du fichier entre désormais en conflit avec votre flotte…_ | Un bateau du même nom ou de la même immatriculation a été créé entre l'aperçu et la confirmation. | Relancez un aperçu : la ligne passera en « Déjà présente ».                         |
| _Vous avez changé d'organisation depuis l'aperçu…_                   | Vous avez basculé vers une autre organisation avant de confirmer.                                 | Relancez l'aperçu dans l'organisation voulue.                                       |
| _Le fichier n'a pas pu être lu_                                      | Classeur endommagé, ou fichier renommé en `.xlsx` sans en être un.                                | Ré-enregistrez au format « Classeur Excel (.xlsx) », ou exportez en CSV.            |
| _Votre fichier contient N lignes, la limite est de 2000_             | Fichier trop volumineux.                                                                          | Découpez-le.                                                                        |

## Bonnes pratiques

- **Nettoyez avant d'importer** : un bateau par ligne, pas de cellules
  fusionnées, pas de lignes de sous-total ou de titre au-dessus des en-têtes.
- **Gardez des noms de bateaux uniques** : le nom sert à détecter les
  doublons. Deux bateaux homonymes doivent être distingués (`Zodiac 1`,
  `Zodiac 2`).
- **Renseignez l'immatriculation quand vous l'avez** : elle évite de créer
  deux fois le même bateau sous deux noms différents.
- **Testez avec quelques lignes** : un premier import de 3 ou 4 lignes permet
  de vérifier le résultat avant d'envoyer toute la flotte.
- **Après l'import**, complétez chaque fiche bateau (moteurs, équipements de
  sécurité, documents) : ces informations ne passent pas par le fichier.

## Voir aussi

- Import des dépenses : `docs/user-guide/import-depenses-excel.md`.
- Import de l'historique de maintenance : même écran, type « Événements de
  maintenance », format détaillé dans l'aide de la page.
- Documentation technique : `docs/domain/csv-import-export.md`.
