<template>
  <RouterLink
    v-if="to !== undefined"
    :to="to"
    class="g-ibtn"
    :class="{ 'g-ibtn--danger': danger, 'g-ibtn--bordered': bordered }"
    :aria-label="label"
    :title="label"
  >
    <Icon :name="icon" class="g-ibtn__icon" />
  </RouterLink>
  <button
    v-else
    type="button"
    class="g-ibtn"
    :class="{ 'g-ibtn--danger': danger, 'g-ibtn--bordered': bordered }"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
  >
    <Icon :name="icon" class="g-ibtn__icon" />
  </button>
</template>

<script lang="ts" setup>
import { RouterLink } from 'vue-router';
import type { RouteLocationRaw } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import type { IconNames } from '~/components/atomic/Icon.vue';

// `label` is required: an icon alone says nothing to a screen reader.
defineProps<{
  icon: IconNames;
  label: string;
  danger?: boolean;
  bordered?: boolean;
  disabled?: boolean;
  // A link to a route instead of a button (go to a repository, open its settings).
  to?: RouteLocationRaw;
}>();
</script>

<style scoped>
.g-ibtn {
  display: inline-grid;
  flex: 0 0 auto;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--g-text-3);
  cursor: pointer;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.g-ibtn:hover {
  background: var(--g-hover);
  color: var(--g-text);
}

.g-ibtn:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-ibtn--bordered {
  width: 36px;
  height: 36px;
  border: 1px solid var(--g-border);
  border-radius: 9px;
  background: var(--g-surface);
  color: var(--g-text-2);
}

.g-ibtn--danger:hover {
  background: var(--g-bad-soft);
  color: var(--g-bad-text);
}

.g-ibtn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.g-ibtn__icon {
  width: 18px;
  height: 18px;
}
</style>
