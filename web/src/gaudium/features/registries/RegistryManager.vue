<template>
  <div class="g-mgr">
    <PageHeader :title="title ?? $t('registries.registries')" :description="description" :docs-url="DOCS_URL">
      <template #actions>
        <GButton variant="primary" icon="plus" :text="$t('registries.add')" data-action="add" @click="openNew" />
      </template>
    </PageHeader>

    <GNote v-if="warning" :text="warning" />

    <GCard flush>
      <GEmptyState
        v-if="registries.length === 0 && !loading && !hasMore"
        icon="docker"
        :title="$t('registries.none')"
        :description="$t('gaudium.registries.empty')"
      >
        <template #action>
          <GButton
            variant="primary"
            icon="plus"
            :text="$t('registries.add')"
            data-action="add-first"
            @click="openNew"
          />
        </template>
      </GEmptyState>
      <GTable
        v-else
        :columns="columns"
        :rows="registries"
        :row-key="(row) => `${row.level}:${row.address}`"
        :loading="loading"
        :has-more="hasMore && !formOpen"
        @load-more="nextPage"
      >
        <template #cell-address="{ row }">
          <div class="g-mgr__name">
            <Icon name="docker" class="g-mgr__name-icon" />
            <span class="g-mgr__mono">{{ row.address }}</span>
            <GBadge
              v-if="!row.edit"
              :text="row.level === 'global' ? $t('global_level_registry') : $t('org_level_registry')"
              data-badge="inherited"
            />
            <GBadge v-else-if="row.readonly" :text="$t('gaudium.registries.server_tag')" data-badge="readonly" />
          </div>
        </template>
        <template #cell-username="{ row }">
          <span class="g-mgr__mono g-mgr__muted">{{ row.username }}</span>
        </template>
        <template #cell-actions="{ row }">
          <span v-if="row.edit" class="g-mgr__actions">
            <GIconButton
              v-if="row.readonly"
              icon="chevron-right"
              :label="$t('registries.view')"
              data-action="view"
              @click="openEdit(row)"
            />
            <template v-else>
              <GIconButton icon="edit" :label="$t('registries.edit')" data-action="edit" @click="openEdit(row)" />
              <GIconButton
                icon="trash"
                danger
                :label="$t('registries.delete')"
                data-action="delete"
                @click="pendingDelete = row"
              />
            </template>
          </span>
          <router-link v-else-if="sourceOf(row)" :to="sourceOf(row)!" class="g-mgr__link" data-action="source">
            {{ $t('gaudium.registries.view_source') }}
          </router-link>
        </template>
      </GTable>
    </GCard>

    <GDialog :open="formOpen" :title="formTitle" size="md" @update:open="closeForm">
      <RegistryForm v-if="selected" :id="formId" v-model="selected" @save="save" />
      <template #footer>
        <GButton v-if="readOnly" :text="$t('gaudium.ui.close')" data-action="cancel" @click="closeForm" />
        <template v-else>
          <GButton :text="$t('cancel')" data-action="cancel" @click="closeForm" />
          <GButton
            type="submit"
            variant="primary"
            :form="formId"
            :loading="isSaving"
            :text="editing ? $t('registries.save') : $t('registries.add')"
            data-action="submit"
          />
        </template>
      </template>
    </GDialog>

    <GConfirmDialog
      :open="pendingDelete !== undefined"
      :title="$t('gaudium.registries.delete_title', { address: pendingDelete?.address })"
      :message="$t('registries.delete_confirm')"
      :confirm-text="$t('registries.delete')"
      :loading="isDeleting"
      @update:open="pendingDelete = undefined"
      @confirm="remove"
    >
      <p class="g-mgr__muted">{{ $t('gaudium.registries.delete_effect') }}</p>
    </GConfirmDialog>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import useAuthentication from '~/compositions/useAuthentication';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useNotifications from '~/compositions/useNotifications';
import { usePagination } from '~/compositions/usePaginate';
import type { Registry } from '~/lib/api/types';

import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GConfirmDialog from '../../ui/GConfirmDialog.vue';
import GDialog from '../../ui/GDialog.vue';
import GEmptyState from '../../ui/GEmptyState.vue';
import GIconButton from '../../ui/GIconButton.vue';
import GNote from '../../ui/GNote.vue';
import GTable from '../../ui/GTable.vue';
import type { TableColumn } from '../../ui/types';
import { mergeLevels } from '../levels';
import type { Level, Scope, WithLevel } from '../levels';
import { REGISTRY_LEVELS, registryApi } from './registry-api';
import RegistryForm from './RegistryForm.vue';

// The registry credentials of a repository, organization, user or the server (upstream
// RegistryList and RegistryEdit with their four hosts): a table, the form in a dialog (view only
// for the registries of the server configuration), a confirmation before deleting, and the same
// calls and toasts. Inherited levels show read-only, as upstream.
const props = defineProps<{
  scope: Scope;
  repoId?: number;
  orgId?: number;
  description: string;
  title?: string;
  warning?: string;
}>();

const emit = defineEmits<{
  changed: [];
}>();

type Row = WithLevel<Registry>;

const DOCS_URL = 'https://woodpecker-ci.org/docs/usage/registries';

const { t } = useI18n();
const notifications = useNotifications();
const api = registryApi(useApiClient(), props);
const levels = REGISTRY_LEVELS[props.scope];
const formId = useId();
const { user } = useAuthentication();

const selected = ref<Partial<Registry>>();
const formOpen = computed(() => selected.value !== undefined);
const editing = computed(() => Boolean(selected.value?.id));
const readOnly = computed(() => Boolean(selected.value?.readonly));
const pendingDelete = ref<Row>();

const { data, loading, hasMore, nextPage, resetPage } = usePagination(
  async (page: number, level: Level) => api.list(level, page),
  () => !formOpen.value,
  { each: levels, scrollElement: null },
);

const registries = computed<Row[]>(() => mergeLevels(data.value, (r) => r.address, props.scope, levels.length > 1));

// Where an inherited registry can be edited; the global ones only for server admins.
function sourceOf(row: Row): RouteLocationRaw | undefined {
  if (row.level === 'org') return { name: 'org-settings-registries', params: { orgId: row.org_id } };
  if (row.level === 'global' && user?.admin) return { name: 'admin-settings-registries' };
  return undefined;
}

const columns = computed<TableColumn[]>(() => [
  { key: 'address', label: t('gaudium.registries.columns.address') },
  { key: 'username', label: t('gaudium.registries.columns.username') },
  { key: 'actions', label: '', align: 'right', width: '104px' },
]);

const formTitle = computed(() => {
  if (!editing.value) return t('registries.add');
  if (readOnly.value) return t('gaudium.registries.view_title', { address: selected.value?.address });
  return t('gaudium.registries.edit_title', { address: selected.value?.address });
});

function openNew() {
  selected.value = { address: '', username: '', password: '' };
}

function openEdit(row: Row) {
  const { level: _level, edit: _edit, ...registry } = row;
  selected.value = { ...registry };
}

function closeForm() {
  selected.value = undefined;
}

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  if (!selected.value || readOnly.value) return;
  const wasEditing = editing.value;
  if (wasEditing) {
    await api.update(selected.value);
  } else {
    await api.create(selected.value);
  }
  notifications.notify({ title: wasEditing ? t('registries.saved') : t('registries.created'), type: 'success' });
  selected.value = undefined;
  emit('changed');
  await resetPage();
});

const { doSubmit: remove, isLoading: isDeleting } = useAsyncAction(async () => {
  if (!pendingDelete.value) return;
  await api.remove(pendingDelete.value.address);
  notifications.notify({ title: t('registries.deleted'), type: 'success' });
  pendingDelete.value = undefined;
  emit('changed');
  await resetPage();
});
</script>

<style src="../manager.css" scoped></style>
