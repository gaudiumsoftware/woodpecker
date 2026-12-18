<template>
  <div class="g-admin">
    <PageHeader :title="$t('admin.settings.orgs.orgs')" :description="$t('admin.settings.orgs.desc')" />

    <GCard flush>
      <GTable
        :columns="columns"
        :rows="orgs"
        :row-key="(org) => org.id"
        :loading="loading"
        :has-more="hasMore"
        @load-more="nextPage"
      >
        <template #cell-name="{ row }">
          <div class="g-admin__name">
            <Icon :name="row.is_user ? 'user' : 'org'" class="g-admin__name-icon" />
            <span class="g-admin__strong">{{ row.name }}</span>
            <GBadge v-if="row.is_user" :text="$t('gaudium.admin.orgs.personal')" data-badge="personal" />
          </div>
        </template>
        <template #cell-actions="{ row }">
          <span class="g-admin__actions">
            <GIconButton
              icon="chevron-right"
              :label="$t('admin.settings.orgs.view')"
              :to="{ name: 'org', params: { orgId: row.id } }"
              data-action="view"
            />
            <GIconButton
              icon="settings-outline"
              :label="$t('admin.settings.orgs.org_settings')"
              :to="{ name: 'org-settings', params: { orgId: row.id } }"
              data-action="settings"
            />
            <GIconButton
              icon="trash"
              danger
              :label="$t('admin.settings.orgs.delete_org')"
              data-action="delete"
              @click="pendingDelete = row"
            />
          </span>
        </template>
        <template #empty>
          <span class="g-admin__muted">{{ $t('admin.settings.orgs.none') }}</span>
        </template>
      </GTable>
    </GCard>

    <GConfirmDialog
      :open="pendingDelete !== undefined"
      :title="$t('gaudium.admin.orgs.delete_title', { name: pendingDelete?.name })"
      :message="$t('admin.settings.orgs.delete_confirm')"
      :confirm-text="$t('admin.settings.orgs.delete_org')"
      :loading="isDeleting"
      @update:open="pendingDelete = undefined"
      @confirm="remove"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, inject, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useNotifications from '~/compositions/useNotifications';
import { usePagination } from '~/compositions/usePaginate';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { Org } from '~/lib/api/types';

import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GCard from '../../ui/GCard.vue';
import GConfirmDialog from '../../ui/GConfirmDialog.vue';
import GIconButton from '../../ui/GIconButton.vue';
import GTable from '../../ui/GTable.vue';
import type { TableColumn } from '../../ui/types';
import { RELOAD_ADMIN_COUNTS } from './admin-counts';

// The organizations of the server (upstream AdminOrgs.vue): name, links to the organization and
// its settings, and delete after a confirmation, with the same calls and toast. A personal
// account (`is_user`) is marked, as in the prototype. The list pages like upstream.
const apiClient = useApiClient();
const notifications = useNotifications();
const reloadCounts = inject(RELOAD_ADMIN_COUNTS, undefined);
const { t } = useI18n();

const pendingDelete = ref<Org>();

const {
  data: orgs,
  loading,
  hasMore,
  nextPage,
  resetPage,
} = usePagination(async (page: number) => apiClient.getOrgs({ page }), undefined, { scrollElement: null });

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('gaudium.admin.orgs.columns.name') },
  { key: 'actions', label: '', align: 'right', width: '124px' },
]);

const { doSubmit: remove, isLoading: isDeleting } = useAsyncAction(async () => {
  if (!pendingDelete.value) return;
  await apiClient.deleteOrg(pendingDelete.value);
  notifications.notify({ title: t('admin.settings.orgs.deleted'), type: 'success' });
  pendingDelete.value = undefined;
  // Its repositories went with it.
  reloadCounts?.();
  await resetPage();
});

useWPTitle(computed(() => [t('admin.settings.orgs.orgs'), t('admin.settings.settings')]));
</script>

<style src="./admin.css" scoped></style>
