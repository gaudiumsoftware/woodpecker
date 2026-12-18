<template>
  <DropdownMenu :label="$t('gaudium.layout.theme.label')">
    <template #trigger>
      <svg class="g-theme__icon" viewBox="0 0 24 24" aria-hidden="true">
        <path v-if="theme === 'dark'" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        <template v-else>
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
          />
        </template>
      </svg>
    </template>
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="menuitemradio"
      :aria-checked="storeTheme === option.value"
      @click="storeTheme = option.value"
    >
      <svg class="g-theme__check" viewBox="0 0 24 24" aria-hidden="true">
        <path v-if="storeTheme === option.value" d="m5 12 5 5 9-10" />
      </svg>
      {{ option.label }}
    </button>
  </DropdownMenu>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { useTheme } from '~/compositions/useTheme';

import DropdownMenu from './DropdownMenu.vue';

// The upstream theme setting (light, dark or the system's), stored where the upstream stores it,
// so the choice made here and the one in the account settings are the same.
const { theme, storeTheme } = useTheme();
const { t } = useI18n();

const options = computed(() => [
  { value: 'light' as const, label: t('gaudium.layout.theme.light') },
  { value: 'dark' as const, label: t('gaudium.layout.theme.dark') },
  { value: 'auto' as const, label: t('gaudium.layout.theme.system') },
]);
</script>

<style scoped>
.g-theme__icon {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.g-theme__check {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--g-accent-text);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
