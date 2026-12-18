<template>
  <div class="g-home">
    <PageHeader
      :title="$t('repositories.title')"
      :description="loaded && repos.length > 0 ? $t('gaudium.home.description', { count: repos.length }) : undefined"
    >
      <template #actions>
        <GButton :text="$t('gaudium.home.refresh')" :loading="isRefreshing" @click="refreshRepositories" />
        <GButton :text="$t('repo.add')" variant="primary" icon="plus" :to="{ name: 'repo-add' }" />
      </template>
    </PageHeader>

    <GEmptyState
      v-if="loaded && repos.length === 0"
      icon="repo"
      :title="$t('gaudium.home.empty.title')"
      :description="$t('gaudium.home.empty.description')"
    >
      <template #action>
        <GButton :text="$t('repo.add')" variant="primary" icon="plus" :to="{ name: 'repo-add' }" />
      </template>
    </GEmptyState>

    <template v-else>
      <section v-if="lastVisited.length > 0" class="g-home__section" aria-labelledby="g-home-recent">
        <h2 id="g-home-recent" class="g-home__title">{{ $t('gaudium.home.recent') }}</h2>
        <div class="g-home__cards">
          <RepoCard v-for="repo in lastVisited" :key="repo.id" :repo="repo" :recent="statuses?.get(repo.id)" />
        </div>
      </section>

      <section class="g-home__section" aria-labelledby="g-home-all">
        <h2 id="g-home-all" class="g-home__title">
          {{ $t('gaudium.home.all') }}
          <span class="g-home__subtitle">{{ `· ${$t('gaudium.home.all_desc')}` }}</span>
        </h2>
        <GCard flush>
          <template #header>
            <GSegmented v-model="filter" :options="filterOptions" :label="$t('gaudium.home.filter.label')" />
          </template>
          <template #actions>
            <GSearchInput v-model="search" :label="$t('gaudium.home.search')" />
          </template>

          <GTable
            :columns="columns"
            :rows="rows"
            :row-key="(row) => row.repo.id"
            :loading="!loaded"
            clickable
            @row-click="(row) => openRepo(row.repo.id)"
          >
            <template #cell-status="{ row }">
              <PipelineStatusIcon v-if="row.last" :status="row.last.status" class="g-home__status" />
              <span v-else class="g-home__muted">{{ $t('gaudium.ui.none') }}</span>
            </template>
            <template #cell-repo="{ row }">
              <span class="g-home__repo">
                <span class="g-home__name">{{ row.repo.name }}</span>
                <span class="g-home__owner">{{ row.repo.owner }}</span>
              </span>
            </template>
            <template #cell-last="{ row }">
              <span v-if="row.last" class="g-home__mono">{{
                `#${row.last.number} · ${eventText(row.last.event)}`
              }}</span>
              <span v-else class="g-home__muted">{{ $t('repo.pipeline.no_pipelines') }}</span>
            </template>
            <template #cell-strip="{ row }">
              <GStatusStrip v-if="row.strip" :items="row.strip" :length="10" :label="$t('gaudium.home.last_10')" />
            </template>
            <template #cell-median="{ row }">
              <span class="g-home__mono">{{ row.median }}</span>
            </template>
            <template #cell-age="{ row }">
              <span class="g-home__muted">{{ row.age }}</span>
            </template>
            <template #empty>
              <span class="g-home__muted">{{ $t('no_search_results') }}</span>
            </template>
          </GTable>
        </GCard>
      </section>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import { useDate } from '~/compositions/useDate';
import useRepos from '~/compositions/useRepos';
import { useRepoSearch } from '~/compositions/useRepoSearch';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { Pipeline, Repo } from '~/lib/api/types';
import { usePipelineStore } from '~/store/pipelines';
import { useRepoStore } from '~/store/repos';

import { useRepoStatuses } from '../../composables/useGaudiumData';
import { useStatusText } from '../../composables/useStatusText';
import PageHeader from '../../layout/PageHeader.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GEmptyState from '../../ui/GEmptyState.vue';
import GSearchInput from '../../ui/GSearchInput.vue';
import GSegmented from '../../ui/GSegmented.vue';
import GStatusStrip from '../../ui/GStatusStrip.vue';
import GTable from '../../ui/GTable.vue';
import type { StripItem } from '../../ui/tone';
import type { SegmentOption, TableColumn } from '../../ui/types';
import { useEventText } from '../../ui/useEventText';
import RepoCard from './RepoCard.vue';

// The home (upstream views/Repos.vue): recently visited repositories as cards and every active
// repository of the user in a table sorted by the last pipeline. The last 10 statuses and the
// medians of all of them come from one request (useRepoStatuses).
const { t } = useI18n();
const router = useRouter();
const apiClient = useApiClient();
const repoStore = useRepoStore();
const pipelineStore = usePipelineStore();
const { sortReposByLastAccess, sortReposByLastActivity, repoWithLastPipeline } = useRepos();
const { timeAgo } = useDate();
const eventText = useEventText();
const statusText = useStatusText();
const { statuses, reload: reloadStatuses } = useRepoStatuses();

const loaded = ref(false);

// The repository list of the user, put into the upstream stores as repoStore.loadRepos does. The
// store action would also page through every repository of the instance for an administrator,
// which the home does not show.
async function loadRepos() {
  const owned = await apiClient.getRepoList();
  owned.forEach((repo) => {
    if (repo.last_pipeline) {
      pipelineStore.setPipeline(repo.id, repo.last_pipeline);
      repo.last_pipeline_number = repo.last_pipeline.number;
    }
    repoStore.setRepo(repo);
  });
  repoStore.ownedRepoIds = owned.map((repo) => repo.id);
  loaded.value = true;
}

onMounted(loadRepos);

const { doSubmit: refreshRepositories, isLoading: isRefreshing } = useAsyncAction(async () => {
  await repoStore.refreshRepos();
  await loadRepos();
  await reloadStatuses();
});

const repos = computed(() => repoStore.ownedRepos.map((repo) => repoWithLastPipeline(repo)));

// The upstream section shows up only with more than 4 repositories and one visited.
const lastVisited = computed(() => (repos.value.length > 4 ? sortReposByLastAccess(repos.value).slice(0, 4) : []));

function lastPipeline(repo: Repo): Pipeline | undefined {
  return repo.last_pipeline ?? (statuses.value?.get(repo.id)?.pipelines[0] as Pipeline | undefined);
}

const FILTERS: Record<string, (status: Pipeline['status'] | undefined) => boolean> = {
  all: () => true,
  failing: (status) => status === 'failure' || status === 'error',
  // The same statuses the running indicator of the top bar counts.
  running: (status) => status === 'pending' || status === 'running' || status === 'started',
};

const filter = ref('all');
const filterOptions = computed<SegmentOption[]>(() =>
  [
    { value: 'all', label: t('gaudium.home.filter.all') },
    { value: 'failing', label: t('gaudium.home.filter.failing') },
    { value: 'running', label: t('gaudium.home.filter.running') },
  ].map((option) => ({
    ...option,
    count: repos.value.filter((repo) => FILTERS[option.value](lastPipeline(repo)?.status)).length,
  })),
);

const search = ref('');
const { searchedRepos } = useRepoSearch(repos, search);

const columns = computed<TableColumn[]>(() => [
  { key: 'status', label: t('gaudium.home.columns.status'), width: '44px' },
  { key: 'repo', label: t('gaudium.home.columns.repo') },
  { key: 'last', label: t('gaudium.home.columns.last') },
  { key: 'strip', label: t('gaudium.home.columns.last_10') },
  { key: 'median', label: t('gaudium.home.columns.median'), align: 'right' },
  { key: 'age', label: t('gaudium.home.columns.age'), align: 'right' },
]);

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return t('gaudium.ui.none');
  const two = (value: number) => value.toString().padStart(2, '0');
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${two(seconds % 60)}s`;
  return `${Math.floor(seconds / 3600)}h ${two(Math.floor(seconds / 60) % 60)}m`;
}

const rows = computed(() =>
  sortReposByLastActivity([...(searchedRepos.value ?? [])])
    .filter((repo) => FILTERS[filter.value](lastPipeline(repo)?.status))
    .map((repo) => {
      const recent = statuses.value?.get(repo.id);
      const last = lastPipeline(repo);
      const strip: StripItem[] | undefined = recent?.pipelines
        .map((pipeline) => ({ status: pipeline.status, title: `#${pipeline.number} · ${statusText(pipeline.status)}` }))
        .reverse();
      return {
        repo,
        last,
        strip,
        median: formatDuration(recent?.median_success_duration),
        age: last?.created ? timeAgo(last.created * 1000) : t('gaudium.ui.none'),
      };
    }),
);

async function openRepo(repoId: number) {
  await router.push({ name: 'repo', params: { repoId } });
}

useWPTitle(computed(() => [t('repositories.title')]));
</script>

<style scoped>
.g-home {
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 28px 28px 48px;
}

.g-home__section {
  margin-bottom: 28px;
}

.g-home__title {
  margin: 0 0 12px;
  color: var(--g-text);
  font-size: 15px;
  font-weight: 600;
}

.g-home__subtitle {
  color: var(--g-text-3);
  font-size: 13px;
  font-weight: 400;
}

.g-home__cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.g-home__status {
  width: 18px;
  height: 18px;
}

.g-home__status :deep(svg) {
  width: 18px;
  height: 18px;
}

.g-home__repo {
  display: flex;
  flex-direction: column;
}

.g-home__name {
  color: var(--g-text);
  font-weight: 500;
}

.g-home__owner {
  color: var(--g-text-3);
  font-size: 12px;
}

.g-home__mono {
  color: var(--g-text-2);
  font-family: var(--font-mono);
  font-size: 12px;
  white-space: nowrap;
}

.g-home__muted {
  color: var(--g-text-3);
  font-size: 13px;
  white-space: nowrap;
}

@media (width <= 1024px) {
  .g-home__cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 640px) {
  .g-home {
    padding: 20px 16px 40px;
  }

  .g-home__cards {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
