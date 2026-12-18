<template>
  <div class="g-org">
    <PageHeader
      :title="org.name"
      :description="loaded && repos.length > 0 ? $t('gaudium.org.description', { count: repos.length }) : undefined"
    >
      <template #actions>
        <GButton
          v-if="orgPermissions.admin"
          icon="settings"
          :text="$t('settings')"
          :to="org.is_user ? { name: 'user' } : { name: 'org-settings-secrets', params: { orgId: org.id } }"
          data-action="settings"
        />
        <GButton
          v-if="user"
          :text="$t('repo.add')"
          variant="primary"
          icon="plus"
          :to="{ name: 'repo-add' }"
          data-action="add"
        />
      </template>
    </PageHeader>

    <GEmptyState v-if="loaded && repos.length === 0" icon="repo" :title="$t('repo.user_none')" />

    <GCard v-else flush>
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
          <PipelineStatusIcon v-if="row.last" :status="row.last.status" class="g-org__status" />
          <span v-else class="g-org__muted">{{ $t('gaudium.ui.none') }}</span>
        </template>
        <template #cell-repo="{ row }">
          <span class="g-org__repo">
            <span class="g-org__name">{{ row.repo.name }}</span>
            <span class="g-org__owner">{{ row.repo.owner }}</span>
          </span>
        </template>
        <template #cell-last="{ row }">
          <span v-if="row.last" class="g-org__mono">{{ `#${row.last.number} · ${eventText(row.last.event)}` }}</span>
          <span v-else class="g-org__muted">{{ $t('repo.pipeline.no_pipelines') }}</span>
        </template>
        <template #cell-strip="{ row }">
          <GStatusStrip v-if="row.strip" :items="row.strip" :length="10" :label="$t('gaudium.home.last_10')" />
        </template>
        <template #cell-median="{ row }">
          <span class="g-org__mono">{{ row.median }}</span>
        </template>
        <template #cell-age="{ row }">
          <span class="g-org__muted">{{ row.age }}</span>
        </template>
        <template #empty>
          <span class="g-org__muted">{{ $t('no_search_results') }}</span>
        </template>
      </GTable>
    </GCard>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import useAuthentication from '~/compositions/useAuthentication';
import { useDate } from '~/compositions/useDate';
import { requiredInject } from '~/compositions/useInjectProvide';
import useRepos from '~/compositions/useRepos';
import { useRepoSearch } from '~/compositions/useRepoSearch';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { Pipeline, Repo } from '~/lib/api/types';
import { useRepoStore } from '~/store/repos';

import { useRepoStatuses } from '../../composables/useGaudiumData';
import { useStatusText } from '../../composables/useStatusText';
import { formatDuration } from '../../lib/duration';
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

// The repositories of an organization (upstream views/org/OrgRepos.vue) in the table of the home:
// the user's repositories from the repository store, those of this organization only, sorted by
// the last pipeline, with the same search. The settings entry shows only to organization admins
// and leads to the account settings when the organization is the user's own namespace.
const org = requiredInject('org');
const orgPermissions = requiredInject('org-permissions');

const { t } = useI18n();
const router = useRouter();
const repoStore = useRepoStore();
const { user } = useAuthentication();
const { sortReposByLastActivity, repoWithLastPipeline } = useRepos();
const { timeAgo } = useDate();
const eventText = useEventText();
const statusText = useStatusText();
const { statuses } = useRepoStatuses();

const loaded = ref(false);

onMounted(async () => {
  await repoStore.loadRepos(); // as upstream: every repository, then filtered by organization
  loaded.value = true;
});

const repos = computed(() =>
  [...repoStore.repos.values()].filter((repo) => repo.org_id === org.value.id).map(repoWithLastPipeline),
);

function lastPipeline(repo: Repo): Pipeline | undefined {
  return repo.last_pipeline ?? (statuses.value?.get(repo.id)?.pipelines[0] as Pipeline | undefined);
}

const FILTERS: Record<string, (status: Pipeline['status'] | undefined) => boolean> = {
  all: () => true,
  failing: (status) => status === 'failure' || status === 'error',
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
        median: formatDuration(recent?.median_success_duration) ?? t('gaudium.ui.none'),
        age: last?.created ? timeAgo(last.created * 1000) : t('gaudium.ui.none'),
      };
    }),
);

async function openRepo(repoId: number) {
  await router.push({ name: 'repo', params: { repoId } });
}

useWPTitle(computed(() => [t('repositories.title'), org.value.name]));
</script>

<style scoped>
.g-org {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 28px 28px 48px;
}

.g-org__status,
.g-org__status :deep(svg) {
  width: 18px;
  height: 18px;
}

.g-org__repo {
  display: flex;
  flex-direction: column;
}

.g-org__name {
  color: var(--g-text);
  font-weight: 500;
}

.g-org__owner {
  color: var(--g-text-3);
  font-size: 12px;
}

.g-org__mono {
  color: var(--g-text-2);
  font-family: var(--font-mono);
  font-size: 12px;
  white-space: nowrap;
}

.g-org__muted {
  color: var(--g-text-3);
  font-size: 13px;
  white-space: nowrap;
}

@media (width <= 640px) {
  .g-org {
    padding: 20px 16px 40px;
  }
}
</style>
