<template>
  <RepoInsightsPanel :insights="insights">
    <GCard :title="$t('gaudium.repo.tabs.pipelines')" :description="$t('gaudium.repo.list.newest_first')" flush>
      <PipelineList
        :pipelines="pipelines"
        :repo-id="repo.id"
        :loading="loading"
        :has-more="hasMore"
        @load-more="loadMore"
      />
    </GCard>
  </RepoInsightsPanel>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import PipelineList from '../../components/repo/PipelineList.vue';
import RepoInsightsPanel from '../../components/repo/RepoInsightsPanel.vue';
import { useRepoInsights } from '../../composables/useGaudiumData';
import { useRepoPipelinePages } from '../../composables/useRepoPipelinePages';
import GCard from '../../ui/GCard.vue';

// The Pipelines tab (upstream RepoPipelines): the health metrics and the failing steps, in one
// request, beside the pipeline list. The list follows the upstream pipeline store, which the event
// stream keeps live; the metrics reload on the status changes it brings.
const repo = requiredInject('repo');
const pipelines = requiredInject('pipelines');
const { loading, hasMore, loadMore } = useRepoPipelinePages(repo);
const { insights } = useRepoInsights(() => repo.value.id);

const { t } = useI18n();
useWPTitle(computed(() => [t('repo.activity'), repo.value.full_name]));
</script>
