<template>
  <section class="g-refs-head" :aria-labelledby="headingId">
    <router-link :to="{ name: 'repo-branches' }" class="g-refs-head__back">
      <Icon name="back" class="g-refs__go" />{{ $t('repo.branches') }}
    </router-link>
    <h2 :id="headingId" class="g-refs-head__title">{{ $t('repo.pipeline.pipelines_for', { branch }) }}</h2>
    <p class="g-refs-head__desc">{{ $t('gaudium.repo.branch.description') }}</p>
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
import { branchPipelines } from '../../lib/refs';
import GCard from '../../ui/GCard.vue';
import './refs.css';

// The pipelines of one branch (upstream RepoBranch): the repository pipelines already loaded,
// filtered here, pull requests left out. "Load more" brings older pages of the repository, which
// the upstream page lacks.
const props = defineProps<{
  branch: string;
}>();

const branch = toRef(props, 'branch');
const repo = requiredInject('repo');
const allPipelines = requiredInject('pipelines');
const pipelines = computed(() => branchPipelines(allPipelines.value, branch.value));
const { loading, hasMore, loadMore } = useRepoPipelinePages(repo);
const headingId = useId();

const { t } = useI18n();
useWPTitle(computed(() => [t('repo.activity'), branch.value, repo.value.full_name]));
</script>
