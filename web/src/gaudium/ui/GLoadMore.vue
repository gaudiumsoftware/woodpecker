<template>
  <div v-if="hasMore || loading" class="g-more">
    <div v-if="auto && hasMore && !loading" ref="sentinel" class="g-more__sentinel" aria-hidden="true" />
    <span v-if="loading" class="g-more__loading" role="status">
      <Icon name="spinner" class="g-more__spinner" />{{ $t('gaudium.ui.loading') }}
    </span>
    <GButton v-else :text="label ?? $t('repo.pipeline.load_more')" size="sm" @click="emit('more')" />
  </div>
</template>

<script lang="ts" setup>
import { useIntersectionObserver } from '@vueuse/core';
import { useTemplateRef } from 'vue';

import Icon from '~/components/atomic/Icon.vue';

import GButton from './GButton.vue';

// The end of a paged list: a "Load more" button, and with `auto` the next page also loads when
// the end scrolls into view (the infinite scroll of the upstream lists). A spinner while loading.
const {
  hasMore,
  loading = false,
  auto = true,
} = defineProps<{
  hasMore: boolean;
  loading?: boolean;
  auto?: boolean;
  label?: string;
}>();

const emit = defineEmits<{
  more: [];
}>();

const sentinel = useTemplateRef<HTMLElement>('sentinel');
useIntersectionObserver(sentinel, (entries) => {
  if (entries.some((entry) => entry.isIntersecting) && hasMore && !loading) {
    emit('more');
  }
});
</script>

<style scoped>
.g-more {
  position: relative;
  display: flex;
  justify-content: center;
  padding: 12px;
}

.g-more__sentinel {
  position: absolute;
  top: -200px;
  width: 1px;
  height: 1px;
}

.g-more__loading {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-more__spinner {
  width: 16px;
  height: 16px;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .g-more__spinner {
    animation: none;
  }
}
</style>
