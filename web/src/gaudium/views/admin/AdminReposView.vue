<template>
  <div class="g-admin">
    <PageHeader :title="$t('admin.settings.repos.repos')" :description="$t('admin.settings.repos.desc')">
      <template #actions>
        <GButton
          icon="heal"
          :text="$t('admin.settings.repos.repair.repair')"
          :loading="isRepairing"
          data-action="repair"
          @click="confirmRepair = true"
        />
      </template>
    </PageHeader>

    <GCard flush>
      <template #header>
        <div class="g-admin__toolbar">
          <GSearchInput
            v-model="query"
            :label="$t('gaudium.admin.repos.search')"
            :placeholder="$t('gaudium.admin.repos.search')"
          />
        </div>
      </template>
      <GTable
        :columns="columns"
        :rows="shown"
        :row-key="(repo) => repo.id"
        :loading="loading"
        :has-more="hasMore"
        @load-more="nextPage"
      >
        <template #cell-name="{ row }">
          <div class="g-admin__name">
            <router-link
              :to="{ name: 'repo', params: { repoId: row.id } }"
              class="g-admin__mono g-admin__plain g-admin__nowrap"
            >
              {{ row.full_name }}
            </router-link>
            <GBadge
              v-if="!row.active"
              class="g-admin__wide"
              :text="$t('admin.settings.repos.disabled')"
              data-badge="disabled"
            />
          </div>
        </template>
        <template #cell-last="{ row }">
          <span v-if="lastOf(row)" class="g-admin__last">
            <PipelineStatusIcon :status="lastOf(row)!.status" class="g-admin__status" />
            {{ `#${lastOf(row)!.number} · ${timeAgo(lastOf(row)!.created * 1000)}` }}
          </span>
          <span v-else class="g-admin__muted">{{ $t('gaudium.ui.none') }}</span>
        </template>
        <template #cell-recent="{ row }">
          <GStatusStrip v-if="stripOf(row)" :items="stripOf(row)!" :length="10" :label="$t('gaudium.home.last_10')" />
        </template>
        <template #cell-actions="{ row }">
          <span class="g-admin__actions">
            <GIconButton
              icon="chevron-right"
              :label="$t('admin.settings.repos.view')"
              :to="{ name: 'repo', params: { repoId: row.id } }"
              data-action="view"
            />
            <GIconButton
              icon="settings-outline"
              :label="$t('admin.settings.repos.settings')"
              :to="{ name: 'repo-settings', params: { repoId: row.id } }"
              data-action="settings"
            />
          </span>
        </template>
        <template #empty>
          <span class="g-admin__muted">
            {{ query ? $t('gaudium.admin.repos.no_match', { query }) : $t('admin.settings.repos.none') }}
          </span>
        </template>
      </GTable>
    </GCard>

    <GConfirmDialog
      :open="confirmRepair"
      :title="$t('gaudium.admin.repos.repair_title')"
      :message="$t('gaudium.admin.repos.repair_message')"
      :confirm-text="$t('admin.settings.repos.repair.repair')"
      :danger="false"
      :loading="isRepairing"
      @update:open="confirmRepair = $event"
      @confirm="repair"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import { useDate } from '~/compositions/useDate';
import useNotifications from '~/compositions/useNotifications';
import { usePagination } from '~/compositions/usePaginate';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { Repo } from '~/lib/api/types';

import { useRepoStatuses } from '../../composables/useGaudiumData';
import { useStatusText } from '../../composables/useStatusText';
import type { RecentPipeline } from '../../lib/gaudium-api';
import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GConfirmDialog from '../../ui/GConfirmDialog.vue';
import GIconButton from '../../ui/GIconButton.vue';
import GSearchInput from '../../ui/GSearchInput.vue';
import GStatusStrip from '../../ui/GStatusStrip.vue';
import GTable from '../../ui/GTable.vue';
import type { StripItem } from '../../ui/tone';
import type { TableColumn } from '../../ui/types';

// Every repository on the server (upstream AdminRepos.vue): name, the "Disabled" badge, links to
// the repository and its settings, and "Repair all", which the prototype asks to confirm. The
// list pages like upstream (50 at a time). The filter works on the loaded pages and, while it has
// text, loads the remaining ones so that nothing is missed. The last pipeline and the strip of
// the last 10 come from the one aggregate request of the home screen, which covers the
// repositories the admin can see; the others show "—".
const apiClient = useApiClient();
const notifications = useNotifications();
const { t } = useI18n();
const { timeAgo } = useDate();
const statusText = useStatusText();
const { statuses } = useRepoStatuses();

const query = ref('');
const confirmRepair = ref(false);

const {
  data: repos,
  loading,
  hasMore,
  nextPage,
} = usePagination(async (page: number) => apiClient.getAllRepos({ page }), undefined, { scrollElement: null });

const shown = computed<Repo[]>(() => {
  const text = query.value.trim().toLowerCase();
  return text === '' ? repos.value : repos.value.filter((repo) => repo.full_name.toLowerCase().includes(text));
});

watch([query, loading, hasMore], () => {
  if (query.value.trim() !== '' && hasMore.value && !loading.value) nextPage();
});

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('gaudium.admin.repos.columns.name') },
  { key: 'last', label: t('gaudium.admin.repos.columns.last') },
  { key: 'recent', label: t('gaudium.admin.repos.columns.recent') },
  { key: 'actions', label: '', align: 'right', width: '88px' },
]);

function recentOf(repo: Repo): RecentPipeline[] | undefined {
  const pipelines = statuses.value?.get(repo.id)?.pipelines;
  return pipelines && pipelines.length > 0 ? pipelines : undefined;
}

function lastOf(repo: Repo): RecentPipeline | undefined {
  return recentOf(repo)?.[0];
}

function stripOf(repo: Repo): StripItem[] | undefined {
  return recentOf(repo)
    ?.map((pipeline) => ({ status: pipeline.status, title: `#${pipeline.number} · ${statusText(pipeline.status)}` }))
    .reverse();
}

const { doSubmit: repair, isLoading: isRepairing } = useAsyncAction(async () => {
  try {
    await apiClient.repairAllRepos();
    notifications.notify({ title: t('admin.settings.repos.repair.success'), type: 'success' });
  } finally {
    confirmRepair.value = false;
  }
});

useWPTitle(computed(() => [t('admin.settings.repos.repos'), t('admin.settings.settings')]));
</script>

<style src="./admin.css" scoped></style>
