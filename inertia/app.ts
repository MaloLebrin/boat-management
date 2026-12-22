import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { TuyauProvider } from '@adonisjs/inertia/vue'
import { createInertiaApp, router } from '@inertiajs/vue3'
import { h, type DefineComponent } from 'vue'
import 'vue-sonner/style.css'
import { client } from '~/client'
import Layout from '~/layouts/default.vue'
import { mountPage } from '~/utils/hydration'
import { inertiaProgressOptions } from '~/utils/inertia_progress'
import { installOfflineNavigationFallback } from '~/utils/offline_navigation'
import { pageTitle } from '~/utils/page_title'
import { pickVueAppFactory } from '~/utils/vue_app_factory'
import './css/app.css'

createInertiaApp({
  title: pageTitle,
  resolve: (name) => {
    return resolvePageComponent(
      `./pages/${name}.vue`,
      import.meta.glob<DefineComponent>('./pages/**/*.vue'),
      Layout
    )
  },
  setup({ el, App, props, plugin }) {
    const createVueApp = pickVueAppFactory(el)
    const app = createVueApp({
      render: () => h(TuyauProvider, { client }, { default: () => h(App, props) }),
    }).use(plugin)
    mountPage(el, () => app.mount(el))
  },
  // CSS de la barre bundlé dans `css/app.css` (CSP, #837) — voir `utils/inertia_progress.ts`.
  progress: inertiaProgressOptions,
})

// Hors-ligne, un clic vers une page en cache bascule en navigation pleine page (#968).
installOfflineNavigationFallback(router)
