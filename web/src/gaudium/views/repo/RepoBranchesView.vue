<template>
  <GCard flush>
    <ul v-if="rows.length > 0" class="g-refs">
      <li v-for="row in rows" :key="row.branch">
        <router-link :to="{ name: 'repo-branch', params: { branch: row.branch } }" class="g-refs__row">
          <span class="g-refs__status">
            <PipelineStatusIcon v-if="row.last" :status="row.last.status" />
          </span>
          <span class="g-refs__name">
            <b class="g-refs__mono" data-field="branch">{{ row.branch }}</b>
            <GBadge v-if="row.branch === repo.default_branch" :text="$t('default')" data-field="default" />
          </span>
          <span class="g-refs__last" data-field="last">{{ row.lastText }}</span>
          <Icon name="chevron-right" class="g-refs__go" />
        </router-link>
      </li>
    </ul>
    <GEmptyState v-else-if="!loading" icon="branch" :title="$t('empty_list', { entity: $t('repo.branches') })" />
    <GLoadMore :has-more="hasMore" :loading="loading" @more="nextPage" />
  </GCard>
</template>

<script lang="ts" setup>
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useDate } from '~/compositions/useDate';
import { requiredInject } from '~/compositions/useInjectProvide';
import { usePagination } from '~/compositions/usePaginate';
import { useWPTitle } from '~/compositions/useWPTitle';

import { branchPipelines } from '../../lib/refs';
import GBadge from '../../ui/GBadge.vue';
import GCard from '../../ui/GCard.vue';
import GEmptyState from '../../ui/GEmptyState.vue';
import GLoadMore from '../../ui/GLoadMore.vue';
import './refs.css';

// The branches of the repository (upstream RepoBranches), default branch first, paged as the
// upstream list. Each one links to its pipelines and shows its last pipeline among the ones
// already loaded for the repository.
const apiClient = useApiClient();
const repo = requiredInject('repo');
const pipelines = requiredInject('pipelines');
const { t } = useI18n();
const { timeAgo } = useDate();

async function loadBranches(page: number): Promise<string[]> {
  return apiClient.getRepoBranches(repo.value.id, { page });
}

const {
  resetPage,
  nextPage,
  data: branches,
  loading,
  hasMore,
} = usePagination(loadBranches, () => true, {
  scrollElement: null,
});

watch(repo, resetPage);

const rows = computed(() =>
  branches.value
    .toSorted((a, b) => {
      if (a === repo.value.default_branch) return -1;
      if (b === repo.value.default_branch) return 1;
      return 0;
    })
    .map((branch) => {
      const last = branchPipelines(pipelines.value, branch).at(0);
      return {
        branch,
        last,
        lastText: last ? `#${last.number} · ${timeAgo(last.created * 1000)}` : t('gaudium.ui.none'),
      };
    }),
);

useWPTitle(computed(() => [t('repo.branches'), repo.value.full_name]));
</script>
