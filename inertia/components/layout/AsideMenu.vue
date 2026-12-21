<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { usePage } from '@inertiajs/vue3'
import { computed } from 'vue'
import AssistantEntryButton from '~/components/assistant/AssistantEntryButton.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import AdminBackToAppLink from '~/components/layout/AdminBackToAppLink.vue'
import AdminSidebarNav from '~/components/layout/AdminSidebarNav.vue'
import Logo from '~/components/Logo.vue'
import NavItem from '~/components/layout/NavItem.vue'
import NavScrollArea from '~/components/layout/NavScrollArea.vue'
import NotificationBell from '~/components/layout/NotificationBell.vue'
import PlatformAdminNavItem from '~/components/layout/PlatformAdminNavItem.vue'
import { useAdminNav } from '~/composables/use_admin_nav'
import { useNavSections } from '~/composables/use_nav_sections'
import { usePwaInstall } from '~/composables/use_pwa_install'
import { useT } from '~/composables/use_t'
import { isNavPathActive } from '~/utils/nav_active'

type AuthUser = {
  id: number
  email: string
  fullName: string | null
  initials: string
}

const props = defineProps<{
  user?: AuthUser
  currentRoute?: string
}>()

const page = usePage()
const { t } = useT()
const { navSections, settingsItem } = useNavSections()
const { canInstall, promptInstall } = usePwaInstall()
const { isAdminArea } = useAdminNav()

const currentPath = computed(() => props.currentRoute ?? page.url)

function isActive(path: string): boolean {
  return isNavPathActive(currentPath.value, path)
}
</script>

<template>
  <aside class="hidden lg:flex flex-col w-64 h-full bg-navy-900 text-white">
    <!-- Logo -->
    <div class="flex items-center justify-between gap-2 px-5 py-6 border-b border-navy-700">
      <Logo />
      <NotificationBell align="left" tone="onDark" />
    </div>

    <!-- Navigation -->
    <!-- Back-office (#1170) : ses rubriques remplacent la navigation métier -->
    <NavScrollArea>
      <AdminSidebarNav v-if="isAdminArea" />
      <div v-for="section in navSections" v-else :key="section.label" class="mb-6">
        <p class="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-navy-300">
          {{ section.label }}
        </p>
        <ul class="space-y-1">
          <li v-for="item in section.items" :key="item.path">
            <NavItem
              :name="item.name"
              :path="item.path"
              :route="item.route"
              :icon="item.icon"
              :is-active="isActive(item.path)"
            />
          </li>
        </ul>
      </div>
    </NavScrollArea>

    <!-- Settings (pinned) + User info + Logout -->
    <div class="mt-auto shrink-0 border-t border-navy-700 px-4 py-4">
      <div v-if="isAdminArea" class="mb-3">
        <AdminBackToAppLink />
      </div>
      <div v-else class="mb-3">
        <AssistantEntryButton class="mb-2" />
        <PlatformAdminNavItem class="mb-1" />
        <NavItem
          :name="settingsItem.name"
          :path="settingsItem.path"
          :route="settingsItem.route"
          :icon="settingsItem.icon"
          :is-active="isActive(settingsItem.path)"
        />
      </div>
      <div class="flex items-center gap-3 mb-3">
        <div
          class="flex items-center justify-center w-10 h-10 rounded-full bg-navy-500 text-white font-semibold text-sm"
        >
          {{ user?.initials ?? '?' }}
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium text-white truncate">
            {{ user?.fullName ?? t('nav.unknownUser') }}
          </p>
          <p class="text-xs text-navy-200 truncate">
            {{ user?.email ?? '' }}
          </p>
        </div>
      </div>
      <BaseButton
        v-if="canInstall"
        type="button"
        class="flex items-center gap-2 w-full px-3 py-2 mb-1 rounded-lg text-sm font-medium text-navy-100 hover:bg-navy-700 hover:text-white transition-colors"
        @click="promptInstall"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
          />
        </svg>
        <span>{{ t('common.pwa.install') }}</span>
      </BaseButton>
      <Form route="session.destroy">
        <button
          type="submit"
          class="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium text-navy-100 hover:bg-navy-700 hover:text-white transition-colors"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
            />
          </svg>
          <span>{{ t('nav.logout') }}</span>
        </button>
      </Form>
    </div>
  </aside>
</template>
