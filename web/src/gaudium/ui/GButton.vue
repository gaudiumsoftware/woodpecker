<template>
  <component
    :is="to !== undefined ? RouterLink : href !== undefined ? 'a' : 'button'"
    v-bind="target"
    class="g-btn"
    :class="[`g-btn--${variant}`, `g-btn--${size}`]"
    :disabled="isButton ? disabled || loading : undefined"
    :aria-disabled="!isButton && disabled ? 'true' : undefined"
    :aria-busy="loading ? 'true' : undefined"
  >
    <Icon v-if="loading" name="spinner" class="g-btn__icon" />
    <Icon v-else-if="icon" :name="icon" class="g-btn__icon" />
    <slot>{{ text }}</slot>
  </component>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { RouteLocationRaw } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import type { IconNames } from '~/components/atomic/Icon.vue';

const {
  variant = 'secondary',
  size = 'md',
  type = 'button',
  to = undefined,
  href = undefined,
  disabled = false,
  loading = false,
} = defineProps<{
  text?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'md' | 'sm';
  icon?: IconNames;
  type?: 'button' | 'submit';
  to?: RouteLocationRaw;
  href?: string;
  disabled?: boolean;
  loading?: boolean;
}>();

const isButton = computed(() => to === undefined && href === undefined);
const target = computed(() => {
  if (to !== undefined) return { to };
  if (href !== undefined) return { href };
  return { type };
});
</script>

<style scoped>
.g-btn {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 14px;
  border: 1px solid var(--g-border);
  border-radius: 9px;
  background: var(--g-surface);
  color: var(--g-text);
  font-weight: 500;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color 0.15s,
    border-color 0.15s;
}

.g-btn:hover {
  background: var(--g-hover);
  text-decoration: none;
}

.g-btn:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-btn--sm {
  height: 30px;
  padding: 0 10px;
  font-size: 13px;
}

.g-btn--primary {
  border-color: var(--g-primary);
  background: var(--g-primary);
  color: var(--g-on-primary);
}

.g-btn--primary:hover {
  border-color: var(--g-primary-hover);
  background: var(--g-primary-hover);
}

.g-btn--danger {
  border-color: var(--g-danger);
  background: var(--g-danger);
  color: var(--g-on-danger);
}

.g-btn--danger:hover {
  border-color: var(--g-danger-hover);
  background: var(--g-danger-hover);
}

.g-btn--ghost {
  border-color: transparent;
  background: transparent;
  padding: 0 8px;
  color: var(--g-text-2);
}

.g-btn:disabled,
.g-btn[aria-disabled='true'] {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}

.g-btn[aria-busy='true'] {
  opacity: 0.8;
  cursor: progress;
}

.g-btn__icon {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
}
</style>
