<template>
  <aside v-if="isOpen" ref="panel" class="g-feed" :aria-label="$t('gaudium.layout.feed.title')" @keydown.esc="close">
    <div class="g-feed__head">
      <h2 class="g-feed__title">{{ $t('gaudium.layout.feed.title') }}</h2>
      <span class="g-feed__sub">{{ $t('gaudium.layout.feed.running_first') }}</span>
      <GIconButton icon="close" :label="$t('gaudium.ui.close')" @click="close" />
    </div>
    <ul v-if="sortedPipelines.length > 0" class="g-feed__list">
      <FeedPanelItem v-for="pipeline in sortedPipelines" :key="pipeline.id" :pipeline="pipeline" />
    </ul>
    <GEmptyState v-else icon="list" :title="$t('repo.pipeline.no_pipelines')" />
  </aside>
</template>

<script lang="ts" setup>
import { onClickOutside } from '@vueuse/core';
import { useTemplateRef } from 'vue';

import usePipelineFeed from '~/compositions/usePipelineFeed';

import GEmptyState from '../ui/GEmptyState.vue';
import GIconButton from '../ui/GIconButton.vue';
import FeedPanelItem from './FeedPanelItem.vue';

// The upstream feed (PipelineFeedSidebar): same list, same open state (remembered across
// reloads), same click-outside rule. The pipeline store keeps it live from the event stream.
const { close, isOpen, sortedPipelines } = usePipelineFeed();

const panel = useTemplateRef<HTMLElement>('panel');
onClickOutside(panel, close, { ignore: ['.g-running'] });
</script>

<style scoped>
.g-feed {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 41;
  display: flex;
  flex-direction: column;
  width: min(400px, 100vw);
  border-left: 1px solid var(--g-border);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-lg);
  color: var(--g-text);
}

.g-feed__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 12px 14px 18px;
  border-bottom: 1px solid var(--g-border);
}

.g-feed__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.g-feed__sub {
  flex: 1;
  color: var(--g-text-3);
  font-size: 12px;
}

.g-feed__list {
  flex: 1;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

@media (prefers-reduced-motion: no-preference) {
  .g-feed {
    animation: g-feed-in 0.22s var(--g-ease);
  }
}

@keyframes g-feed-in {
  from {
    transform: translateX(100%);
  }
}
</style>
