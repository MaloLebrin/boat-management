<template>
  <Link href="/dashboard" class="flex min-w-0 items-center gap-3">
    <div
      class="flex items-center justify-center w-12 h-12 shrink-0 rounded-xl bg-lilac-50 shadow-md"
    >
      <img v-if="logoUrl" :src="logoUrl" :alt="appName" class="h-10 w-10 object-contain" />
      <svg
        v-else
        class="h-10 w-10"
        width="64"
        height="64"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        :aria-label="appName"
      >
        <circle cx="32" cy="32" r="28" stroke="var(--color-fg)" stroke-width="2.6" />
        <g class="compass-needle">
          <path d="M32 9 L37.5 32 L32 36.5 L26.5 32 Z" fill="var(--color-fg)" />
          <path d="M32 55 L37.5 32 L32 27.5 L26.5 32 Z" fill="var(--color-coral-500)" />
        </g>
        <circle
          cx="32"
          cy="32"
          r="2.4"
          fill="var(--color-surface)"
          stroke="var(--color-fg)"
          stroke-width="1.4"
        />
      </svg>
    </div>
    <div class="flex min-w-0 flex-col leading-tight">
      <span class="font-display text-base font-semibold text-white line-clamp-2 break-words">{{
        appName
      }}</span>
      <span v-if="!hasCustomName" class="text-xs font-medium text-navy-200"
        >Fleet intelligence</span
      >
    </div>
  </Link>
</template>

<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { useAppBrand } from '~/composables/use_app_brand'

const { appName, logoUrl, hasCustomName } = useAppBrand()
</script>

<style scoped>
.compass-needle {
  transform-box: fill-box;
  transform-origin: center;
  animation: compass-spin 8s linear infinite;
}

@media (prefers-reduced-motion: reduce) {
  .compass-needle {
    animation: none;
  }
}

@keyframes compass-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
