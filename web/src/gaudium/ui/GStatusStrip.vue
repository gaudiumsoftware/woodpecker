<template>
  <span class="g-strip" :class="`g-strip--${shape}`" role="list" :aria-label="label">
    <i v-for="slot in padding" :key="`empty-${slot}`" class="g-strip__item g-strip__item--empty" aria-hidden="true" />
    <i
      v-for="(item, index) in items"
      :key="index"
      class="g-strip__item"
      :class="`g-strip__item--${statusTone(item.status)}`"
      role="listitem"
      :title="item.title"
      :aria-label="item.title"
    />
  </span>
</template>

<script lang="ts" setup>
import { computed } from 'vue';

import { statusTone } from './tone';
import type { StripItem } from './tone';

// Items are drawn left to right as given (oldest first). With fewer items than `length`, empty
// slots fill the start, so the newest one stays at the same place in every row.
const {
  items,
  length = undefined,
  shape = 'bar',
} = defineProps<{
  items: StripItem[];
  label: string;
  length?: number;
  shape?: 'bar' | 'square';
}>();

const padding = computed(() => Math.max(0, (length ?? items.length) - items.length));
</script>

<style scoped>
.g-strip {
  display: inline-flex;
  flex-wrap: nowrap;
  gap: 2px;
}

.g-strip__item {
  display: block;
  width: 6px;
  height: 16px;
  border-radius: 2px;
  background: var(--g-border-2);
}

.g-strip--square {
  gap: 3px;
}

.g-strip--square .g-strip__item {
  width: 14px;
  height: 14px;
  border-radius: 4px;
}

.g-strip__item--empty {
  background: var(--g-surface-2);
}

.g-strip__item--ok {
  background: var(--g-ok);
}

.g-strip__item--bad {
  background: var(--g-bad);
}

.g-strip__item--run {
  background: var(--g-run);
}

.g-strip__item--warn {
  background: var(--g-warn);
}

.g-strip__item--idle {
  background: var(--g-idle);
}
</style>
