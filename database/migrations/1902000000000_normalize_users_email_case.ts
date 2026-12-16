import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Adresses de compte en minuscules (#1114).
 *
 * Depuis le 2026-06-14, `User.normalizeEmail` passe l'adresse en minuscules à
 * l'enregistrement. Les comptes créés avant peuvent l'avoir gardée en casse
 * mixte, et la connexion compare à l'identique : `Marie@x.fr` ne se connectait
 * pas avec `marie@x.fr`.
 *
 * 1. **Doublons de casse** (`Marie@x.fr` et `marie@x.fr`) : la migration
 *    **échoue** et les liste. Deux comptes distincts ne se fusionnent pas
 *    automatiquement — à trancher à la main avant de relancer.
 * 2. Passage en minuscules des adresses de `users` et des jetons en cours
 *    (réinitialisation, vérification), recherchés par adresse.
 * 3. Contrainte `users_email_lowercase` : plus aucune écriture, même hors du
 *    modèle, ne peut réintroduire une majuscule. L'index unique existant sur
 *    `email` devient ainsi insensible à la casse, et les recherches par `=`
 *    s'en servent.
 *
 * `down()` retire la contrainte ; la casse d'origine, elle, n'est pas
 * restaurable — et n'a pas à l'être.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.defer(async (db) => {
      const { rows } = await db.rawQuery(
        `select lower(email) as email, array_agg(id order by id) as ids
         from users
         group by lower(email)
         having count(*) > 1`
      )
      const duplicates = rows as Array<{ email: string; ids: number[] }>
      if (duplicates.length > 0) {
        const list = duplicates.map((row) => `${row.email} → users ${row.ids.join(', ')}`)
        throw new Error(
          `Adresses en double à la casse près, à résoudre à la main (#1114) :\n${list.join('\n')}`
        )
      }

      await db.rawQuery(`update users set email = lower(email) where email <> lower(email)`)
      await db.rawQuery(
        `update password_reset_tokens set email = lower(email) where email <> lower(email)`
      )
      await db.rawQuery(
        `update email_verification_tokens set email = lower(email) where email <> lower(email)`
      )

      // Dans le même `defer` : la contrainte ne se pose qu'une fois les
      // adresses normalisées.
      await db.rawQuery(
        `alter table users add constraint users_email_lowercase check (email = lower(email))`
      )
    })
  }

  async down() {
    this.schema.raw(`alter table users drop constraint if exists users_email_lowercase`)
  }
}
