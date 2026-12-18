<template>
  <section class="g-refs-head" :aria-labelledby="headingId">
    <router-link :to="{ name: 'repo-pull-requests' }" class="g-refs-head__back">
      <Icon name="back" class="g-refs__go" />{{ $t('repo.pull_requests') }}
    </router-link>
    <h2 :id="headingId" class="g-refs-head__title">
      {{ $t('repo.pipeline.pipelines_for_pr', { index: pullRequest }) }}
    </h2>
  </section>
  <GCard flush>
    <PipelineList
      :pipelines="pipelines"
      :repo-id="repo.id"
      :loading="loading"
      :has-more="hasMore"
      :auto-load="false"
      @load-more="loadMore"
    />
  </GCard>
</template>

<script lang="ts" setup>
import { computed, toRef, useId } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import PipelineList from '../../components/repo/PipelineList.vue';
import { useRepoPipelinePages } from '../../composables/useRepoPipelinePages';
import { pullRequestPipelines } from '../../lib/refs';
import GCard from '../../ui/GCard.vue';
import './refs.css';

// The pipelines of one pull request (upstream RepoPullRequest): the repository pipelines already
// loaded, filtered here. "Load more" brings older pages of the repository, which the upstream
// page lacks.
const props = defineProps<{
  pullRequest: string;
}>();

const pullRequest = toRef(props, 'pullRequest');
const repo = requiredInject('repo');
if (!repo.value.pr_enabled || !repo.value.allow_pr) {
  throw new Error('Unexpected: pull requests are disabled for repo');
}
const allPipelines = requiredInject('pipelines');
const pipelines = computed(() => pullRequestPipelines(allPipelines.value, pullRequest.value));
const { loading, hasMore, loadMore } = useRepoPipelinePages(repo);
const headingId = useId();

const { t } = useI18n();
useWPTitle(computed(() => [t('repo.activity'), pullRequest.value, repo.value.full_name]));
</script>
