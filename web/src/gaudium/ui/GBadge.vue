<template>
  <span class="g-badge" :class="`g-badge--${tone}`">
    <Icon v-if="icon" :name="icon" class="g-badge__icon" />
    <slot>{{ text }}</slot>
  </span>
</template>

<script lang="ts" setup>
import Icon from '~/components/atomic/Icon.vue';
import type { IconNames } from '~/components/atomic/Icon.vue';

export type BadgeTone = 'ok' | 'bad' | 'warn' | 'accent' | 'muted';

const { tone = 'muted' } = defineProps<{
  text?: string;
  tone?: BadgeTone;
  icon?: IconNames;
}>();
</script>

<style scoped>
.g-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}

.g-badge--ok {
  background: var(--g-ok-soft);
  color: var(--g-ok-text);
}

.g-badge--bad {
  background: var(--g-bad-soft);
  color: var(--g-bad-text);
}

.g-badge--warn {
  background: var(--g-warn-soft);
  color: var(--g-warn-text);
}

.g-badge--accent {
  background: var(--g-accent-soft);
  color: var(--g-accent-text);
}

.g-badge--muted {
  background: var(--g-surface-2);
  color: var(--g-text-2);
}

.g-badge__icon {
  width: 12px;
  height: 12px;
}
</style>
