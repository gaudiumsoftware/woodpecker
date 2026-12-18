<template>
  <GCard flush>
    <ul v-if="rows.length > 0" class="g-refs">
      <li v-for="row in rows" :key="row.pullRequest.index">
        <router-link
          :to="{ name: 'repo-pull-request', params: { pullRequest: row.pullRequest.index } }"
          class="g-refs__row"
        >
          <span class="g-refs__status">
            <PipelineStatusIcon v-if="row.last" :status="row.last.status" />
          </span>
          <span class="g-refs__name">
            <b class="g-refs__number" data-field="index">{{ `#${row.pullRequest.index}` }}</b>
            <b data-field="title">{{ row.pullRequest.title }}</b>
          </span>
          <span class="g-refs__last" data-field="last">{{ row.lastText }}</span>
          <Icon name="chevron-right" class="g-refs__go" />
        </router-link>
      </li>
    </ul>
    <GEmptyState
      v-else-if="!loading"
      icon="pull-request"
      :title="$t('empty_list', { entity: $t('repo.pull_requests') })"
    />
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
import type { PullRequest } from '~/lib/api/types';

import { pullRequestPipelines } from '../../lib/refs';
import GCard from '../../ui/GCard.vue';
import GEmptyState from '../../ui/GEmptyState.vue';
import GLoadMore from '../../ui/GLoadMore.vue';
import './refs.css';

// The open pull requests of the repository (upstream RepoPullRequests), paged as the upstream
// list. Each one links to its pipelines and shows its last pipeline among the ones already loaded.
const apiClient = useApiClient();
const repo = requiredInject('repo');
const pipelines = requiredInject('pipelines');
if (!repo.value.pr_enabled || !repo.value.allow_pr) {
  throw new Error('Unexpected: pull requests are disabled for repo');
}
const { t } = useI18n();
const { timeAgo } = useDate();

async function loadPullRequests(page: number): Promise<PullRequest[]> {
  return apiClient.getRepoPullRequests(repo.value.id, { page });
}

const {
  resetPage,
  nextPage,
  data: pullRequests,
  loading,
  hasMore,
} = usePagination(loadPullRequests, () => true, { scrollElement: null });

watch(repo, resetPage);

const rows = computed(() =>
  pullRequests.value.map((pullRequest) => {
    const last = pullRequestPipelines(pipelines.value, pullRequest.index).at(0);
    return {
      pullRequest,
      last,
      lastText: last ? `#${last.number} · ${timeAgo(last.created * 1000)}` : t('gaudium.ui.none'),
    };
  }),
);

useWPTitle(computed(() => [t('repo.pull_requests'), repo.value.full_name]));
</script>
