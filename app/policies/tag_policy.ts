import type User from '#models/user'
import type { AuthorizerResponse } from '@adonisjs/bouncer/types'
import OrgScopedPolicy from '#utils/org_scoped_policy'

/**
 * Catalogue de tags (#1157). Le service scope chaque lecture par organisation ;
 * la policy ne juge que le rôle. Le member crée, renomme et recolore ;
 * supprimer un tag — qui le retire de tous les objets — reste à l'admin.
 */
export default class TagPolicy extends OrgScopedPolicy {
  async view(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'tags.view')
  }

  async manage(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'tags.manage')
  }

  async delete(user: User): Promise<AuthorizerResponse> {
    return this.can(user, 'tags.delete')
  }
}
