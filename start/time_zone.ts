/*
|--------------------------------------------------------------------------
| Fuseau du process
|--------------------------------------------------------------------------
|
| Impose l'heure de Paris au process, quelle que soit la variable `TZ` du
| serveur (#1356). `Date`, `Intl`, Luxon et le pilote `pg` lisent tous ce
| fuseau : rien d'autre n'est à configurer.
|
| Premier import de chaque point d'entrée (`bin/server.ts`, `bin/console.ts`,
| `bin/test.ts`), avant tout calcul de date au chargement d'un module. Un `TZ`
| écrit dans `.env` n'y change rien : Adonis n'écrase pas une variable déjà
| présente dans `process.env`.
|
*/

import { APP_TIME_ZONE } from '#shared/constants/time_zone'

process.env.TZ = APP_TIME_ZONE
