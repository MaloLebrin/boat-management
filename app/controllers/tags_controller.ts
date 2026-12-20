import TagPolicy from '#policies/tag_policy'
import TagService from '#services/tag_service'
import { toTagRow } from '#transformers/tag_transformer'
import { tagValidator } from '#validators/tag'
import { TAGS_PER_ORGANIZATION_LIMIT } from '#shared/constants/tags'
import type { SettingsTagsProps } from '#shared/types/tag'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/** Catalogue de tags de l'organisation, Réglages → Tags (#1157). */
@inject()
export default class TagsController {
  constructor(private tagService: TagService) {}

  async index({ auth, bouncer, inertia }: HttpContext) {
    const user = auth.getUserOrFail()
    await bouncer.with(TagPolicy).authorize('view')

    const tags = await this.tagService.list(user.organizationId!)
    const props: SettingsTagsProps = {
      tags: tags.map((tag) => toTagRow(tag)),
      limit: TAGS_PER_ORGANIZATION_LIMIT,
    }
    return inertia.render('settings/tags', props)
  }

  async store({ auth, bouncer, request, response, session, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    await bouncer.with(TagPolicy).authorize('manage')
    const payload = await request.validateUsing(tagValidator)

    await this.tagService.create(user.organizationId!, payload)
    session.flash('success', i18n.t('flash.tags.created'))
    return response.redirect().back()
  }

  async update({ auth, bouncer, request, params, response, session, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    await bouncer.with(TagPolicy).authorize('manage')
    const payload = await request.validateUsing(tagValidator)

    await this.tagService.update(user.organizationId!, Number(params.id), payload)
    session.flash('success', i18n.t('flash.tags.updated'))
    return response.redirect().back()
  }

  async destroy({ auth, bouncer, params, response, session, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    await bouncer.with(TagPolicy).authorize('delete')

    await this.tagService.delete(user.organizationId!, Number(params.id))
    session.flash('success', i18n.t('flash.tags.deleted'))
    return response.redirect().back()
  }
}
