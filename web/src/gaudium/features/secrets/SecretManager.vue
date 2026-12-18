<template>
  <div class="g-mgr">
    <PageHeader :title="title ?? $t('secrets.secrets')" :description="description" :docs-url="DOCS_URL">
      <template #actions>
        <GButton variant="primary" icon="plus" :text="$t('secrets.add')" data-action="add" @click="openNew" />
      </template>
    </PageHeader>

    <GNote v-if="warning" :text="warning" />
    <GNote v-if="exposed.length > 0" data-note="pull-requests">
      {{ $t('gaudium.secrets.pr_exposed', { names: exposed.join(', ') }) }}
    </GNote>

    <GCard flush>
      <GEmptyState
        v-if="secrets.length === 0 && !loading && !hasMore"
        icon="secret"
        :title="$t('secrets.none')"
        :description="$t('gaudium.secrets.empty')"
      >
        <template #action>
          <GButton variant="primary" icon="plus" :text="$t('secrets.add')" data-action="add-first" @click="openNew" />
        </template>
      </GEmptyState>
      <GTable
        v-else
        :columns="columns"
        :rows="secrets"
        :row-key="(row) => `${row.level}:${row.name}`"
        :loading="loading"
        :has-more="hasMore && !formOpen"
        @load-more="nextPage"
      >
        <template #cell-name="{ row }">
          <div class="g-mgr__name">
            <Icon name="secret" class="g-mgr__name-icon" />
            <span class="g-mgr__mono" :title="row.note || undefined">{{ row.name }}</span>
            <GBadge
              v-if="!row.edit"
              :text="row.level === 'global' ? $t('global_level_secret') : $t('org_level_secret')"
              data-badge="inherited"
            />
          </div>
          <div v-if="row.note" class="g-mgr__sub">{{ row.note }}</div>
        </template>
        <template #cell-events="{ row }">
          <div class="g-mgr__chips">
            <span
              v-for="event in row.events"
              :key="event"
              class="g-mgr__chip"
              :class="{ 'g-mgr__chip--warn': event === PULL_REQUEST }"
              :title="event === PULL_REQUEST ? $t('gaudium.secrets.pr_chip') : undefined"
              v-text="event"
            />
          </div>
        </template>
        <template #cell-images="{ row }">
          <span v-if="row.images?.length" class="g-mgr__images">
            <span v-for="image in row.images" :key="image">{{ image }}</span>
          </span>
          <span v-else class="g-mgr__muted">{{ $t('gaudium.secrets.all_steps') }}</span>
        </template>
        <template #cell-actions="{ row }">
          <span v-if="row.edit" class="g-mgr__actions">
            <GIconButton icon="edit" :label="$t('secrets.edit')" data-action="edit" @click="openEdit(row)" />
            <GIconButton
              icon="trash"
              danger
              :label="$t('secrets.delete')"
              data-action="delete"
              @click="pendingDelete = row"
            />
          </span>
          <router-link v-else-if="sourceOf(row)" :to="sourceOf(row)!" class="g-mgr__link" data-action="source">
            {{ $t('gaudium.secrets.view_source') }}
          </router-link>
        </template>
      </GTable>
    </GCard>

    <GDialog
      :open="formOpen"
      :title="editing ? $t('gaudium.secrets.edit_title', { name: selected?.name }) : $t('secrets.add')"
      size="md"
      @update:open="closeForm"
    >
      <SecretForm v-if="selected" :id="formId" v-model="selected" @save="save" />
      <template #footer>
        <GButton :text="$t('cancel')" data-action="cancel" @click="closeForm" />
        <GButton
          type="submit"
          variant="primary"
          :form="formId"
          :loading="isSaving"
          :text="editing ? $t('secrets.save') : $t('secrets.add')"
          data-action="submit"
        />
      </template>
    </GDialog>

    <GConfirmDialog
      :open="pendingDelete !== undefined"
      :title="$t('gaudium.secrets.delete_title', { name: pendingDelete?.name })"
      :message="$t('secrets.delete_confirm')"
      :confirm-text="$t('secrets.delete')"
      :loading="isDeleting"
      @update:open="pendingDelete = undefined"
      @confirm="remove"
    >
      <p class="g-mgr__muted">{{ $t('gaudium.secrets.delete_effect', { name: pendingDelete?.name }) }}</p>
    </GConfirmDialog>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useAuthentication from '~/compositions/useAuthentication';
import useNotifications from '~/compositions/useNotifications';
import { usePagination } from '~/compositions/usePaginate';
import { WebhookEvents } from '~/lib/api/types';
import type { Secret } from '~/lib/api/types';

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
import { SECRET_LEVELS, secretApi } from './secret-api';
import SecretForm from './SecretForm.vue';

// The secrets of a repository, organization, user or the server (upstream SecretList and
// SecretEdit with the Secrets, OrgSecrets, UserSecrets and AdminSecrets hosts): a table, the form
// in a dialog, a confirmation before deleting, and the same calls and toasts as those screens. On
// the repository scope the organization and global secrets show too, read-only.
const props = defineProps<{
  scope: Scope;
  repoId?: number;
  orgId?: number;
  description: string;
  title?: string;
  // A warning above the list (global secrets reach every user).
  warning?: string;
}>();

const emit = defineEmits<{
  // A secret was created, saved or deleted.
  changed: [];
}>();

type Row = WithLevel<Secret>;

const DOCS_URL = 'https://woodpecker-ci.org/docs/usage/secrets';
const PULL_REQUEST: string = WebhookEvents.PullRequest;

const { t } = useI18n();
const notifications = useNotifications();
const { user } = useAuthentication();
const api = secretApi(useApiClient(), props);
const levels = SECRET_LEVELS[props.scope];
const formId = useId();

const selected = ref<Partial<Secret>>();
const formOpen = computed(() => selected.value !== undefined);
const editing = computed(() => Boolean(selected.value?.id));
const pendingDelete = ref<Row>();

const { data, loading, hasMore, nextPage, resetPage } = usePagination(
  async (page: number, level: Level) => api.list(level, page),
  () => !formOpen.value,
  {
    each: levels,
    scrollElement: null,
  },
);

const secrets = computed<Row[]>(() => mergeLevels(data.value, (s) => s.name, props.scope, levels.length > 1));

// Own secrets that reach pull requests, where a malicious change can read them.
const exposed = computed(() =>
  secrets.value.filter((s) => s.edit && s.events?.includes(WebhookEvents.PullRequest)).map((s) => s.name),
);

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('gaudium.secrets.columns.name') },
  { key: 'events', label: t('gaudium.secrets.columns.events') },
  { key: 'images', label: t('gaudium.secrets.columns.images') },
  { key: 'actions', label: '', align: 'right', width: '112px' },
]);

// Where an inherited secret can be edited; the global ones only for server admins.
function sourceOf(row: Row): RouteLocationRaw | undefined {
  if (row.level === 'org') return { name: 'org-settings-secrets', params: { orgId: row.org_id } };
  if (row.level === 'global' && user?.admin) return { name: 'admin-settings-secrets' };
  return undefined;
}

function openNew() {
  selected.value = { name: '', value: '', images: [], events: [WebhookEvents.Push] };
}

function openEdit(row: Row) {
  // A copy without the list's own fields, so cancelling leaves the row as it was.
  const { level: _level, edit: _edit, ...secret } = row;
  selected.value = { ...secret, images: [...(secret.images ?? [])], events: [...(secret.events ?? [])] };
}

function closeForm() {
  selected.value = undefined;
}

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  if (!selected.value) return;
  const wasEditing = editing.value;
  if (wasEditing) {
    await api.update(selected.value);
  } else {
    await api.create(selected.value);
  }
  notifications.notify({ title: wasEditing ? t('secrets.saved') : t('secrets.created'), type: 'success' });
  selected.value = undefined;
  emit('changed');
  await resetPage();
});

const { doSubmit: remove, isLoading: isDeleting } = useAsyncAction(async () => {
  if (!pendingDelete.value) return;
  await api.remove(pendingDelete.value.name);
  notifications.notify({ title: t('secrets.deleted'), type: 'success' });
  pendingDelete.value = undefined;
  emit('changed');
  await resetPage();
});
</script>

<style src="../manager.css" scoped></style>
