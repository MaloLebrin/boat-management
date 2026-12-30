import app from '@adonisjs/core/services/app'
import AiProviderRegistry from '#services/ai/ai_provider_registry'
import { CloudinaryService, type CloudinaryUploadResult } from '#services/cloudinary_service'
import StripeService from '#services/stripe_service'
import SubscriptionService from '#services/subscription_service'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  AiModelMessage,
  AiModelReply,
  AiProvider,
  AiProviderAdapter,
  AiProviderRequest,
  AiToolCall,
  AiToolDefinition,
} from '#shared/types/ai'
import type Stripe from 'stripe'

/**
 * Fakes partagés des services externes (Cloudinary, IA) pour les suites Japa.
 *
 * Avant ce module, chaque spec redéclarait son propre `app.container.swap(...)`
 * (17 copies pour Cloudinary, 8 pour l'IA) avec des shapes légèrement
 * différents. Ici : un seul fake par service, qui capture tout ce que les
 * specs ont besoin d'asserter, et un `restore*()` explicite.
 *
 * Usage type :
 *
 * ```ts
 * group.each.teardown(() => restoreCloudinary())
 * test('…', async ({ client, assert }) => {
 *   const cloud = swapFakeCloudinary()
 *   …
 *   assert.lengthOf(cloud.uploaded, 1)
 * })
 * ```
 */

// ── Cloudinary ──────────────────────────────────────────────────────────────

export interface FakeCloudinaryOptions {
  /** Préfixe des `publicId` générés (`fake-upload` par défaut). */
  prefix?: string
  /**
   * Rang (à partir de 1) de l'upload qui doit échouer, tous types confondus —
   * simule une panne Cloudinary au milieu d'un lot.
   */
  failUploadAt?: number
  /**
   * Octets renvoyés par `downloadAsBuffer`. Par défaut un PDF minimal — la
   * branche `format === 'pdf' → resourceType 'raw'` des contrôleurs de
   * téléchargement. Le faux ne fournit **pas** de `Content-Type` : les routes
   * le déduisent de `media.format` (#784). Passer un buffer qui n'est pas un
   * PDF (du HTML, par exemple) prouve que l'en-tête ne suit pas le contenu.
   */
  download?: Buffer
  /**
   * `publicId` dont la suppression doit échouer — simule une panne Cloudinary
   * pendant un nettoyage (#859). L'appel n'est pas enregistré.
   */
  failDeleteFor?: string[]
  /** Fait échouer `deleteFolder` (panne Cloudinary, #1236). L'appel n'est pas enregistré. */
  failDeleteFolder?: boolean
  /**
   * Réponse de `fetchThumbnail` (vignette d'une photo pour un PDF, #889). Par
   * défaut `null` : la photo est omise, comme quand Cloudinary ne répond pas.
   */
  thumbnail?: Buffer | null
}

export interface FakeCloudinary {
  /** `publicId` de chaque upload réussi, dans l'ordre. */
  uploaded: string[]
  /** Dossier Cloudinary ciblé par chaque upload réussi, dans l'ordre. */
  uploadedFolders: string[]
  /** `publicId` passés à `deleteFile`, dans l'ordre. */
  deletedPublicIds: string[]
  /** Appels à `deleteFile` avec leur `resourceType` (`image` par défaut). */
  deletedFiles: Array<{ publicId: string; resourceType: 'image' | 'raw' }>
  /** Dossiers passés à `deleteFolder`, dans l'ordre. */
  deletedFolders: string[]
  /**
   * Appels à `downloadAsBuffer`, dans l'ordre. Sans ça, un test de
   * téléchargement ne peut prouver ni **quel** média a été servi, ni que le
   * `resourceType` dérivé du format est le bon — deux choses qu'un simple
   * `assertStatus(200)` laisse passer (#692).
   */
  downloaded: Array<{ publicId: string; resourceType: 'image' | 'raw'; format: string }>
  /** Tampons passés à `uploadBuffer` (PDF produits par l'app, #889), dans l'ordre. */
  uploadedBuffers: Array<{ filename: string; folder: string; buffer: Buffer }>
  restore(): void
}

function fakeUploadResult(publicId: string, kind: 'image' | 'document'): CloudinaryUploadResult {
  if (kind === 'image') {
    return {
      publicId,
      url: `http://res.cloudinary.com/${publicId}.jpg`,
      secureUrl: `https://res.cloudinary.com/${publicId}.jpg`,
      format: 'jpg',
      resourceType: 'image',
      bytes: 1024,
      originalFilename: 'photo',
      width: 800,
      height: 600,
    }
  }
  return {
    publicId,
    url: `http://res.cloudinary.com/${publicId}.pdf`,
    secureUrl: `https://res.cloudinary.com/${publicId}.pdf`,
    format: 'pdf',
    resourceType: 'raw',
    bytes: 2048,
    originalFilename: 'doc',
  }
}

/**
 * Remplace `CloudinaryService` par un fake en mémoire. Aucun appel réseau :
 * les uploads renvoient un résultat plausible, les suppressions et les
 * téléchargements sont enregistrés, et `downloadAsBuffer` renvoie un PDF
 * minimal — ou le tampon que `options.download` lui dicte. Pas de
 * `Content-Type` : c'est `media.format` qui le décide (#784).
 */
export function swapFakeCloudinary(options: FakeCloudinaryOptions = {}): FakeCloudinary {
  const prefix = options.prefix ?? 'fake-upload'
  const state: FakeCloudinary = {
    uploaded: [],
    uploadedFolders: [],
    deletedPublicIds: [],
    deletedFiles: [],
    deletedFolders: [],
    downloaded: [],
    uploadedBuffers: [],
    restore: restoreCloudinary,
  }
  const download = options.download ?? Buffer.from('%PDF-1.4 fake')
  let attempts = 0

  const upload = (folder: string, kind: 'image' | 'document') => {
    attempts += 1
    if (options.failUploadAt === attempts) {
      throw new Error('Cloudinary upload failed')
    }
    const publicId = `${prefix}-${state.uploaded.length}`
    state.uploaded.push(publicId)
    state.uploadedFolders.push(folder)
    return fakeUploadResult(publicId, kind)
  }

  app.container.swap(
    CloudinaryService,
    () =>
      ({
        uploadImage: async (_file: unknown, folder: string) => upload(folder, 'image'),
        uploadDocument: async (_file: unknown, folder: string) => upload(folder, 'document'),
        uploadBuffer: async (buffer: Buffer, filename: string, folder: string) => {
          const result = upload(folder, 'document')
          state.uploadedBuffers.push({ filename, folder, buffer })
          return { ...result, bytes: buffer.length }
        },
        fetchThumbnail: async () => options.thumbnail ?? null,
        deleteFile: async (publicId: string, resourceType: 'image' | 'raw' = 'image') => {
          if (options.failDeleteFor?.includes(publicId)) {
            throw new Error('Cloudinary delete failed')
          }
          state.deletedPublicIds.push(publicId)
          state.deletedFiles.push({ publicId, resourceType })
        },
        deleteFolder: async (folder: string) => {
          if (options.failDeleteFolder) throw new Error('Cloudinary folder delete failed')
          state.deletedFolders.push(folder)
        },
        downloadAsBuffer: async (
          publicId: string,
          resourceType: 'image' | 'raw',
          format: string
        ) => {
          state.downloaded.push({ publicId, resourceType, format })
          return download
        },
      }) as unknown as CloudinaryService
  )

  return state
}

export function restoreCloudinary(): void {
  app.container.restore(CloudinaryService)
}

// ── IA ──────────────────────────────────────────────────────────────────────

/** Une réponse scriptée du fake — une string = réponse finale sans appel d'outil. */
export interface FakeAiTurn {
  content?: string
  toolCalls?: AiToolCall[]
  tokensUsed?: number
  /** Levée à la place d'une réponse : fournisseur en panne, délai dépassé (#853). */
  error?: Error
}

/**
 * Un appel reçu par le faux adaptateur, tel que la passerelle l'a résolu :
 * fournisseur, modèle, clé BYOK (`null` = clé de l'app), délai de la feature.
 */
export interface FakeAiCall {
  messages: AiModelMessage[]
  provider: AiProvider
  model: string
  apiKey: string | null
  /** `null` quand aucun outil n'est proposé au modèle. */
  tools: AiToolDefinition[] | null
  timeoutMs: number
  temperature: number | null
  jsonOutput: boolean
}

/**
 * Remplace les quatre adaptateurs de fournisseurs par un faux `AiProviderAdapter`
 * (#1064) qui capture chaque appel et répond selon `script`.
 *
 * Le remplacement se fait **sous** la passerelle : `AiGateway` reste la
 * vraie. Un test exerce donc la résolution de clé BYOK, le quota, le délai et
 * l'émargement réels — seul l'appel réseau au fournisseur est simulé.
 *
 * `script` est une file de réponses (#642) : chaque appel consomme la
 * suivante, la dernière est répétée — ce qui simule « appel d'outil puis
 * réponse finale ». Une simple string reste le cas d'un tour sans outil.
 *
 * Retourne le tableau (vivant) des appels : `calls[0].messages[1].content`.
 */
export function swapFakeAiProvider(
  script: string | Array<string | FakeAiTurn> = '',
  tokensUsed = 42
): FakeAiCall[] {
  const turns: FakeAiTurn[] = (Array.isArray(script) ? script : [script]).map((turn) =>
    typeof turn === 'string' ? { content: turn } : turn
  )
  const calls: FakeAiCall[] = []

  const adapterFor = (name: AiProvider): AiProviderAdapter => ({
    name,
    chat: async (request: AiProviderRequest): Promise<AiModelReply> => {
      calls.push({
        messages: request.messages,
        provider: name,
        model: request.model,
        apiKey: request.apiKey,
        tools: request.tools.length > 0 ? request.tools : null,
        timeoutMs: request.timeoutMs,
        temperature: request.temperature ?? null,
        jsonOutput: request.jsonOutput ?? false,
      })
      const turn = turns[Math.min(calls.length - 1, turns.length - 1)]
      if (turn.error) throw turn.error
      return {
        content: turn.content ?? '',
        toolCalls: turn.toolCalls ?? [],
        tokensUsed: turn.tokensUsed ?? tokensUsed,
      }
    },
  })

  app.container.swap(
    AiProviderRegistry,
    () => ({ get: adapterFor }) as unknown as AiProviderRegistry
  )

  return calls
}

export function restoreFakeAiProvider(): void {
  app.container.restore(AiProviderRegistry)
}

// ── Stripe ──────────────────────────────────────────────────────────────────

/** Ce qu'un test peut asserter après coup sur les appels au faux Stripe. */
export interface FakeStripe {
  /** `subscriptionId` de chaque `retrieveSubscription`, dans l'ordre. */
  retrievedSubscriptionIds: string[]
  /** Clients dont le moyen de paiement par défaut a été lu (#1144), dans l'ordre. */
  customerPaymentMethodLookups: string[]
  restore(): void
}

/**
 * Remplace `StripeService` pour le seul appel réseau du chemin webhook :
 * `checkout.session.completed` va chercher l'abonnement complet chez Stripe
 * (`SubscriptionService.syncFromCheckoutSession`).
 *
 * `constructWebhookEvent` **reste la vraie implémentation** : la vérification
 * de signature est l'unique défense d'une route publique, un test ne doit
 * jamais la court-circuiter. Seule la lecture distante est simulée.
 *
 * `moduleForPriceId` / `addonForPriceId` sont eux aussi délégués au vrai
 * service — ils lisent `env`, pas le réseau, et la réconciliation des modules
 * en dépend.
 */
export function swapStripeService(
  options: {
    subscription?: Stripe.Subscription
    /** Réponse de `customerHasDefaultPaymentMethod` (#1144) — `false` par défaut. */
    customerHasPaymentMethod?: boolean
  } = {}
): FakeStripe {
  const real = new StripeService()
  const state: FakeStripe = {
    retrievedSubscriptionIds: [],
    customerPaymentMethodLookups: [],
    restore: restoreStripeService,
  }

  app.container.swap(
    StripeService,
    () =>
      ({
        constructWebhookEvent: (rawBody: string, signature: string) =>
          real.constructWebhookEvent(rawBody, signature),
        moduleForPriceId: (priceId: string) => real.moduleForPriceId(priceId),
        addonForPriceId: (priceId: string) => real.addonForPriceId(priceId),
        retrieveSubscription: async (subscriptionId: string) => {
          state.retrievedSubscriptionIds.push(subscriptionId)
          if (!options.subscription) {
            throw new Error('swapStripeService: aucun abonnement fourni à retrieveSubscription')
          }
          return options.subscription
        },
        customerHasDefaultPaymentMethod: async (customerId: string) => {
          state.customerPaymentMethodLookups.push(customerId)
          return options.customerHasPaymentMethod ?? false
        },
      }) as unknown as StripeService
  )

  return state
}

export function restoreStripeService(): void {
  app.container.restore(StripeService)
}

/** Ce qu'un test peut asserter après coup sur le faux Stripe Connect (#876). */
export interface FakeStripeConnect {
  createdAccounts: Array<{ organizationId: number; email: string }>
  accountLinks: Array<{ accountId: string; refreshUrl: string; returnUrl: string }>
  checkoutSessions: Array<Parameters<StripeService['createInvoiceCheckoutSession']>[0]>
  restore(): void
}

/**
 * Remplace `StripeService` pour le paiement en ligne des factures (#876) :
 * création du compte connecté, lien d'onboarding, lecture du compte et
 * session Checkout — les seuls appels réseau du chemin.
 *
 * Les vérifications de signature restent les vraies, comme dans
 * `swapStripeService`. `checkoutError` est lancée par
 * `createInvoiceCheckoutSession`, pour simuler un échec de Stripe.
 */
export function swapStripeConnectService(
  options: { chargesEnabled?: boolean; detailsSubmitted?: boolean; checkoutError?: Error } = {}
): FakeStripeConnect {
  const real = new StripeService()
  const state: FakeStripeConnect = {
    createdAccounts: [],
    accountLinks: [],
    checkoutSessions: [],
    restore: restoreStripeService,
  }

  app.container.swap(
    StripeService,
    () =>
      ({
        isConfigured: () => true,
        constructWebhookEvent: (rawBody: string, signature: string) =>
          real.constructWebhookEvent(rawBody, signature),
        constructConnectWebhookEvent: (rawBody: string, signature: string) =>
          real.constructConnectWebhookEvent(rawBody, signature),
        moduleForPriceId: (priceId: string) => real.moduleForPriceId(priceId),
        addonForPriceId: (priceId: string) => real.addonForPriceId(priceId),
        createConnectedAccount: async (org: { id: number }, email: string) => {
          state.createdAccounts.push({ organizationId: org.id, email })
          return `acct_fake_${org.id}`
        },
        createAccountLink: async (opts: FakeStripeConnect['accountLinks'][number]) => {
          state.accountLinks.push(opts)
          return `https://connect.stripe.test/setup/${opts.accountId}`
        },
        retrieveAccount: async (accountId: string) =>
          ({
            id: accountId,
            charges_enabled: options.chargesEnabled ?? true,
            details_submitted: options.detailsSubmitted ?? true,
          }) as Stripe.Account,
        createInvoiceCheckoutSession: async (
          opts: FakeStripeConnect['checkoutSessions'][number]
        ) => {
          if (options.checkoutError) throw options.checkoutError
          state.checkoutSessions.push(opts)
          const id = `cs_fake_${state.checkoutSessions.length}`
          return { id, url: `https://checkout.stripe.test/${id}` }
        },
      }) as unknown as StripeService
  )

  return state
}

/** Ce qu'un test peut asserter après coup sur le faux Stripe du checkout (#955). */
export interface FakeStripeCheckout {
  /** Codes passés à `findPromotionCode`, dans l'ordre. */
  promotionCodeLookups: string[]
  checkoutSessions: Array<Parameters<StripeService['createCheckoutSession']>[0]>
  restore(): void
}

/**
 * Remplace `StripeService` pour le checkout d'abonnement (#955) : résolution du
 * code promo, client et session Checkout — les seuls appels réseau du chemin.
 * Les mappings de prix restent les vrais (ils lisent `env`).
 *
 * - `promotionCode` : ce que `findPromotionCode` rend (`null` = code inconnu) ;
 * - `checkoutError` : lancée par `createCheckoutSession`, pour simuler un refus
 *   de Stripe à la création de la session.
 */
export function swapCheckoutStripeService(
  options: { promotionCode?: Stripe.PromotionCode | null; checkoutError?: Error } = {}
): FakeStripeCheckout {
  const real = new StripeService()
  const state: FakeStripeCheckout = {
    promotionCodeLookups: [],
    checkoutSessions: [],
    restore: restoreStripeService,
  }

  app.container.swap(
    StripeService,
    () =>
      ({
        isConfigured: () => true,
        priceIdFor: (tier: 'pro' | 'enterprise', interval: 'month' | 'year') =>
          real.priceIdFor(tier, interval),
        priceIdForModule: (
          module: Parameters<StripeService['priceIdForModule']>[0],
          interval: 'month' | 'year'
        ) => real.priceIdForModule(module, interval),
        getOrCreateCustomer: async () => 'cus_fake',
        findPromotionCode: async (code: string) => {
          state.promotionCodeLookups.push(code)
          return options.promotionCode ?? null
        },
        createCheckoutSession: async (opts: FakeStripeCheckout['checkoutSessions'][number]) => {
          if (options.checkoutError) throw options.checkoutError
          state.checkoutSessions.push(opts)
          return `https://checkout.stripe.test/cs_fake_${state.checkoutSessions.length}`
        },
      }) as unknown as StripeService
  )

  return state
}

/** Ce qu'un test peut asserter après coup sur les appels à la synchro. */
export interface CountingSubscriptionService {
  /** Un compteur par méthode de synchro, dans l'ordre d'appel. */
  calls: { checkoutSession: number; subscriptionEvent: number }
  restore(): void
}

/**
 * Compte les appels à `SubscriptionService` **sans** changer ce qu'il fait
 * (#703).
 *
 * Prouver qu'un rejeu de webhook n'écrit rien par l'état final est un piège :
 * la synchro passe par un `updateOrCreate` clé sur l'organisation, qui réécrit
 * les mêmes valeurs. Un état final identique ne distingue donc pas « rien n'a
 * été fait » de « la même chose a été refaite » — et c'est exactement la
 * différence qui compte, puisque la moindre écriture non idempotente ajoutée
 * au chemin de synchro serait dupliquée par le rejeu.
 *
 * Ce compteur mesure donc ce qui a **atteint** le service. Il délègue au vrai
 * service, pour que le premier passage produise un état réel sur lequel la
 * suite du test s'appuie.
 *
 * `failFirstCall` fait échouer le premier appel, afin de vérifier que la trace
 * d'idempotence est bien annulée avec la synchro — sans quoi un traitement en
 * échec marquerait l'événement comme traité et Stripe ne le rejouerait pour
 * rien.
 */
export async function swapCountingSubscriptionService(
  options: { failFirstCall?: boolean } = {}
): Promise<CountingSubscriptionService> {
  const real = await app.container.make(SubscriptionService)

  const state: CountingSubscriptionService = {
    calls: { checkoutSession: 0, subscriptionEvent: 0 },
    restore: () => app.container.restore(SubscriptionService),
  }

  let failuresLeft = options.failFirstCall ? 1 : 0
  const guard = () => {
    if (failuresLeft > 0) {
      failuresLeft -= 1
      throw new Error('swapCountingSubscriptionService: échec simulé de la synchro')
    }
  }

  app.container.swap(
    SubscriptionService,
    () =>
      ({
        syncFromCheckoutSession: async (
          session: Stripe.Checkout.Session,
          trx?: TransactionClientContract
        ) => {
          state.calls.checkoutSession += 1
          guard()
          return real.syncFromCheckoutSession(session, trx)
        },
        syncFromSubscriptionEvent: async (
          subscription: Stripe.Subscription,
          trx?: TransactionClientContract
        ) => {
          state.calls.subscriptionEvent += 1
          guard()
          return real.syncFromSubscriptionEvent(subscription, trx)
        },
      }) as unknown as SubscriptionService
  )

  return state
}
