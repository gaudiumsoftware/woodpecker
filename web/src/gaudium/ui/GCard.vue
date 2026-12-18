<template>
  <section class="g-card" :aria-labelledby="title ? headingId : undefined">
    <header v-if="title || $slots.header || $slots.actions" class="g-card__head">
      <slot name="header">
        <div class="g-card__titles">
          <h2 :id="headingId" class="g-card__title">{{ title }}</h2>
          <p v-if="description" class="g-card__desc">{{ description }}</p>
        </div>
      </slot>
      <div v-if="$slots.actions" class="g-card__actions">
        <slot name="actions" />
      </div>
    </header>
    <div class="g-card__body" :class="{ 'g-card__body--flush': flush }">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="g-card__foot">
      <slot name="footer" />
    </footer>
  </section>
</template>

<script lang="ts" setup>
import { useId } from 'vue';

// `flush` drops the body padding, for tables and lists that run edge to edge.
defineProps<{
  title?: string;
  description?: string;
  flush?: boolean;
}>();

const headingId = useId();
</script>

<style scoped>
.g-card {
  min-width: 0;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-sm);
}

.g-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 20px 0;
}

.g-card__titles {
  flex: 1;
  min-width: 0;
}

.g-card__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.g-card__desc {
  margin: 4px 0 0;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-card__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.g-card__body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px 20px 18px;
}

.g-card__body--flush {
  gap: 0;
  padding: 14px 0 0;
}

.g-card__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--g-border);
  border-radius: 0 0 var(--g-radius-lg) var(--g-radius-lg);
  background: var(--g-bg);
}
</style>
