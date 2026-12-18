<template>
  <div class="g-admin">
    <PageHeader :title="$t('forges')" :description="$t('forges_desc')">
      <template #actions>
        <GButton
          variant="primary"
          icon="plus"
          :text="$t('add_forge')"
          :to="{ name: 'admin-settings-forge-create' }"
          data-action="add"
        />
      </template>
    </PageHeader>

    <GCard flush>
      <GTable
        :columns="columns"
        :rows="forges"
        :row-key="(forge) => forge.id"
        :loading="loading"
        :has-more="hasMore"
        @load-more="nextPage"
      >
        <template #cell-name="{ row }">
          <div class="g-admin__name">
            <Icon :name="forgeIcon(row.type)" class="g-admin__name-icon" />
            <span class="g-admin__strong" data-cell="name">{{ forgeDisplayName(row) }}</span>
            <GBadge :text="row.type" class="g-admin__wide" data-badge="type" />
            <GBadge v-if="row.id === 1" tone="accent" :text="$t('gaudium.admin.forges.primary')" data-badge="primary" />
          </div>
        </template>
        <template #cell-url="{ row }">
          <span class="g-admin__mono g-admin__muted" data-cell="url">{{ row.url }}</span>
        </template>
        <template #cell-actions="{ row }">
          <span class="g-admin__actions">
            <GIconButton
              icon="edit"
              :label="$t('edit_forge')"
              :to="{ name: 'admin-settings-forge', params: { forgeId: row.id } }"
              data-action="edit"
            />
            <GIconButton
              icon="trash"
              danger
              :label="$t('delete_forge')"
              data-action="delete"
              @click="pendingDelete = row"
            />
          </span>
        </template>
        <template #empty>
          <span class="g-admin__muted">{{ $t('no_forges') }}</span>
        </template>
      </GTable>
    </GCard>

    <GConfirmDialog
      :open="pendingDelete !== undefined"
      :title="$t('gaudium.admin.forges.delete_title', { name: pendingDelete ? forgeDisplayName(pendingDelete) : '' })"
      :message="$t('forge_delete_confirm')"
      :confirm-text="$t('delete_forge')"
      :loading="isDeleting"
      @update:open="pendingDelete = undefined"
      @confirm="remove"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import type { IconNames } from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useNotifications from '~/compositions/useNotifications';
import { usePagination } from '~/compositions/usePaginate';
import type { Forge, ForgeType } from '~/lib/api/types';
import { forgeDisplayName } from '~/lib/forgeDisplayName';

import PageHeader from '../../../layout/PageHeader.vue';
import GBadge from '../../../ui/GBadge.vue';
import GButton from '../../../ui/GButton.vue';
import GCard from '../../../ui/GCard.vue';
import GConfirmDialog from '../../../ui/GConfirmDialog.vue';
import GIconButton from '../../../ui/GIconButton.vue';
import GTable from '../../../ui/GTable.vue';
import type { TableColumn } from '../../../ui/types';

// The forges of the server (upstream AdminForges.vue): name, type and URL, edit, and delete after a
// confirmation, with the same calls and toasts. Like upstream, the primary forge can be deleted
// too (the server allows it); its badge says which one it is.
const apiClient = useApiClient();
const notifications = useNotifications();
const { t } = useI18n();

const pendingDelete = ref<Forge>();

const {
  data: forges,
  loading,
  hasMore,
  nextPage,
  resetPage,
} = usePagination(async (page: number) => apiClient.getForges({ page }), undefined, { scrollElement: null });

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('gaudium.admin.forges.columns.forge') },
  { key: 'url', label: t('url') },
  { key: 'actions', label: '', align: 'right', width: '88px' },
]);

const ICONS: Record<ForgeType, IconNames> = {
  github: 'github',
  gitlab: 'gitlab',
  gitea: 'gitea',
  forgejo: 'forgejo',
  bitbucket: 'bitbucket',
  'bitbucket-dc': 'bitbucket-dc',
  addon: 'forge',
};

function forgeIcon(type: ForgeType): IconNames {
  return ICONS[type] ?? 'forge';
}

const { doSubmit: remove, isLoading: isDeleting } = useAsyncAction(async () => {
  if (!pendingDelete.value) return;
  await apiClient.deleteForge(pendingDelete.value);
  notifications.notify({ title: t('forge_deleted'), type: 'success' });
  pendingDelete.value = undefined;
  await resetPage();
});
</script>

<style src="../admin.css" scoped></style>
