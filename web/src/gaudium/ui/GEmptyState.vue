<template>
  <div class="g-empty">
    <span v-if="icon" class="g-empty__icon" aria-hidden="true"><Icon :name="icon" /></span>
    <h3 class="g-empty__title">{{ title }}</h3>
    <p v-if="description" class="g-empty__desc">{{ description }}</p>
    <div v-if="$slots.action" class="g-empty__action">
      <slot name="action" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import Icon from '~/components/atomic/Icon.vue';
import type { IconNames } from '~/components/atomic/Icon.vue';

defineProps<{
  title: string;
  description?: string;
  icon?: IconNames;
}>();
</script>

<style scoped>
.g-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 48px 24px;
  text-align: center;
}

.g-empty__icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-bottom: 6px;
  border-radius: 14px;
  background: var(--g-surface-2);
  color: var(--g-text-3);
}

.g-empty__icon :deep(svg) {
  width: 22px;
  height: 22px;
}

.g-empty__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.g-empty__desc {
  max-width: 440px;
  margin: 0;
  color: var(--g-text-2);
}

.g-empty__action {
  margin-top: 10px;
}
</style>
