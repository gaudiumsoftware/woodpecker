<template>
  <div class="g-phd">
    <div class="g-phd__text">
      <h1 class="g-phd__title">
        {{ title }}
        <a
          v-if="docsUrl"
          :href="docsUrl"
          target="_blank"
          rel="noopener"
          class="g-phd__docs"
          :aria-label="$t('gaudium.layout.page.docs', { topic: title })"
          :title="$t('gaudium.layout.page.docs', { topic: title })"
        >
          <Icon name="question" class="g-phd__docs-icon" />
        </a>
      </h1>
      <p v-if="description" class="g-phd__desc">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="g-phd__actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import Icon from '~/components/atomic/Icon.vue';

// The title row of a page (the upstream Settings panel header): title with the docs link,
// description, and the actions at the right.
defineProps<{
  title: string;
  description?: string;
  docsUrl?: string;
}>();
</script>

<style scoped>
.g-phd {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 20px;
}

.g-phd__text {
  flex: 1;
  min-width: min(100%, 240px);
}

.g-phd__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--g-text);
  font-size: 24px;
  font-weight: 600;
  line-height: 32px;
  letter-spacing: -0.02em;
}

.g-phd__docs {
  display: inline-grid;
  place-items: center;
  border-radius: 6px;
  color: var(--g-text-3);
}

.g-phd__docs:hover {
  color: var(--g-text);
}

.g-phd__docs:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-phd__docs-icon {
  width: 18px;
  height: 18px;
}

.g-phd__desc {
  margin: 4px 0 0;
  color: var(--g-text-2);
}

.g-phd__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
</style>
