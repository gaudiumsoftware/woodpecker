<template>
  <button
    type="button"
    class="g-running"
    :class="{ 'g-running--on': count > 0 }"
    :aria-expanded="isOpen"
    :aria-label="title"
    :title="title"
    @click="toggle"
  >
    <svg v-if="count > 0" class="g-running__spin" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" class="g-running__track" />
      <path d="M8 1.5a6.5 6.5 0 0 1 6.5 6.5" class="g-running__arc" />
    </svg>
    <span v-else class="g-running__dot" aria-hidden="true" />
    <span class="g-running__count">{{ count }}</span>
    <span class="g-running__text">{{ $t('gaudium.layout.feed.running') }}</span>
  </button>
</template>

<script lang="ts" setup>
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';

import usePipelineFeed from '~/compositions/usePipelineFeed';

// The same data as the upstream ActivePipelines button: the feed of the user, kept live by the
// event stream through the pipeline store.
const pipelineFeed = usePipelineFeed();
const { toggle, isOpen } = pipelineFeed;
const { t } = useI18n();

const count = computed(() => pipelineFeed.activePipelines.value.length);
const title = computed(() =>
  count.value > 0 ? `${t('gaudium.layout.feed.title')} (${count.value})` : t('gaudium.layout.feed.title'),
);

onMounted(async () => {
  await pipelineFeed.load();
});
</script>

<style scoped>
.g-running {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--g-border);
  border-radius: 999px;
  background: var(--g-surface);
  color: var(--g-text-2);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}

.g-running:hover {
  background: var(--g-hover);
  color: var(--g-text);
}

.g-running:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-running--on {
  border-color: var(--g-accent-line);
  color: var(--g-accent-text);
}

.g-running__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--g-idle);
}

.g-running__spin {
  width: 13px;
  height: 13px;
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
}

.g-running__track {
  stroke: var(--g-run-track);
}

.g-running__arc {
  stroke: var(--g-run);
}

.g-running__count {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

@media (prefers-reduced-motion: no-preference) {
  .g-running__spin {
    animation: g-running-spin 1s linear infinite;
  }
}

@keyframes g-running-spin {
  to {
    transform: rotate(1turn);
  }
}

@media (max-width: 719.98px) {
  .g-running {
    padding: 0 10px;
  }

  .g-running__text {
    display: none;
  }
}
</style>
