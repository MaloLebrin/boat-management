import { testPolicyMatrix } from '#tests/support/policy_matrix'
import TagPolicy from '#policies/tag_policy'

/**
 * Catalogue de tags (#1157) : le member voit, crée, renomme et recolore ;
 * supprimer un tag — retiré de tous les objets — reste à l'admin.
 */
testPolicyMatrix('TagPolicy (unit)', () => new TagPolicy(), [
  {
    name: 'view',
    capability: 'tags.view',
    allowedRoles: ['admin', 'member'],
    deniedRoles: ['mechanic', 'boat_owner'],
  },
  {
    name: 'manage',
    capability: 'tags.manage',
    allowedRoles: ['admin', 'member'],
    deniedRoles: ['mechanic', 'boat_owner'],
  },
  {
    name: 'delete',
    capability: 'tags.delete',
    allowedRoles: ['admin'],
    deniedRoles: ['member', 'mechanic', 'boat_owner'],
  },
])
