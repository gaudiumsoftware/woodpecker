<template>
  <div class="g-plist">
    <div v-if="pipelines && pipelines.length > 0" class="g-plist__head" aria-hidden="true">
      <span />
      <span>{{ $t('gaudium.repo.list.number') }}</span>
      <span>{{ $t('gaudium.repo.list.commit') }}</span>
      <span>{{ $t('gaudium.repo.list.workflows') }}</span>
      <span class="g-plist__right">{{ $t('gaudium.repo.list.duration') }}</span>
      <span class="g-plist__right">{{ $t('gaudium.repo.list.age') }}</span>
    </div>
    <PipelineRow
      v-for="pipeline in pipelines"
      :key="pipeline.id"
      :pipeline="pipeline"
      :workflow-states="states.get(pipeline.number)"
    />
    <GEmptyState
      v-if="!loading && pipelines?.length === 0"
      icon="list-group"
      :title="$t('repo.pipeline.no_pipelines')"
      :description="emptyDescription"
    />
    <GLoadMore :has-more="hasMore" :loading="loading" :auto="autoLoad" @more="emit('loadMore')" />
  </div>
</template>

<script lang="ts" setup>
import type { Pipeline } from '~/lib/api/types';

import { useWorkflowStates } from '../../composables/useWorkflowStates';
import GEmptyState from '../../ui/GEmptyState.vue';
import GLoadMore from '../../ui/GLoadMore.vue';
import PipelineRow from './PipelineRow.vue';

// The pipelines of a repository, newest first (upstream PipelineList): one row per pipeline
// linking to its page, the empty state, and the next page on scroll or with "Load more". Used by
// the Pipelines tab and the lists of one branch or one pull request. The workflow states of the
// rows come in one request per loaded page.
const {
  repoId = undefined,
  pipelines,
  hasMore = false,
  loading = false,
  autoLoad = true,
} = defineProps<{
  pipelines: Pipeline[] | undefined;
  // The repository of the pipelines; without it the rows show only the workflows of the store.
  repoId?: number;
  loading?: boolean;
  hasMore?: boolean;
  // Off where the list is a filter over pages loaded for the whole repository.
  autoLoad?: boolean;
  emptyDescription?: string;
}>();

const emit = defineEmits<{
  loadMore: [];
}>();

const { states } = useWorkflowStates(
  () => repoId,
  () => pipelines,
);
</script>

<style scoped>
.g-plist__head {
  display: grid;
  grid-template-columns: 20px 56px minmax(0, 1fr) 180px 112px 96px;
  gap: 16px;
  padding: 10px 18px;
  border-bottom: 1px solid var(--g-border);
  color: var(--g-text-3);
  font-size: 12px;
}

.g-plist__right {
  text-align: right;
}

.g-plist :deep(.g-prow:last-of-type) {
  border-bottom: 0;
}

@media (max-width: 900px) {
  .g-plist__head {
    display: none;
  }
}
</style>
