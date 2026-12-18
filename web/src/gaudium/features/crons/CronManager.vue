<template>
  <div class="g-mgr">
    <PageHeader
      :title="$t('repo.settings.crons.crons')"
      :description="$t('repo.settings.crons.desc')"
      :docs-url="DOCS_URL"
    >
      <template #actions>
        <GButton
          variant="primary"
          icon="plus"
          :text="$t('repo.settings.crons.add')"
          data-action="add"
          @click="openNew"
        />
      </template>
    </PageHeader>

    <GCard flush>
      <GEmptyState
        v-if="crons.length === 0 && !loading && !hasMore"
        icon="cron"
        :title="$t('repo.settings.crons.none')"
        :description="$t('gaudium.crons.empty')"
      >
        <template #action>
          <GButton
            variant="primary"
            icon="plus"
            :text="$t('repo.settings.crons.add')"
            data-action="add-first"
            @click="openNew"
          />
        </template>
      </GEmptyState>
      <GTable
        v-else
        :columns="columns"
        :rows="crons"
        :row-key="(row) => row.id"
        :loading="loading"
        :has-more="hasMore && !formOpen"
        @load-more="nextPage"
      >
        <template #cell-name="{ row }">
          <div class="g-mgr__name" :class="{ 'g-mgr__row--off': !row.enabled }">
            <Icon name="cron" class="g-mgr__name-icon" />
            <span class="g-mgr__strong">{{ row.name }}</span>
            <GBadge v-if="!row.enabled" :text="$t('disabled')" data-badge="disabled" />
          </div>
        </template>
        <template #cell-schedule="{ row }">
          <span class="g-mgr__mono">{{ row.schedule }}</span>
          <span class="g-mgr__sub g-mgr__muted"> {{ row.timezone }}</span>
        </template>
        <template #cell-branch="{ row }">
          <span v-if="row.branch" class="g-mgr__mono">{{ row.branch }}</span>
          <span v-else class="g-mgr__muted">{{
            $t('gaudium.crons.default_branch', { branch: repo.default_branch })
          }}</span>
        </template>
        <template #cell-next="{ row }">
          <span
            v-if="row.enabled && row.next_exec > 0"
            :title="$t('repo.settings.crons.your_timezone')"
            data-field="next"
          >
            {{
              $t('repo.settings.crons.next_exec_local', { local: date.toLocaleString(new Date(row.next_exec * 1000)) })
            }}
          </span>
          <span v-else-if="row.enabled" class="g-mgr__muted" data-field="next">{{
            $t('repo.settings.crons.not_executed_yet')
          }}</span>
          <span v-else class="g-mgr__muted" data-field="next">{{ $t('disabled') }}</span>
        </template>
        <template #cell-actions="{ row }">
          <span class="g-mgr__actions">
            <GIconButton
              icon="play-outline"
              :label="$t('repo.settings.crons.run')"
              :disabled="isRunning"
              data-action="run"
              @click="run(row)"
            />
            <GIconButton
              icon="edit"
              :label="$t('repo.settings.crons.edit')"
              data-action="edit"
              @click="openEdit(row)"
            />
            <GIconButton
              icon="trash"
              danger
              :label="$t('repo.settings.crons.delete')"
              data-action="delete"
              @click="pendingDelete = row"
            />
          </span>
        </template>
      </GTable>
    </GCard>

    <GDialog
      :open="formOpen"
      :title="editing ? $t('gaudium.crons.edit_title', { name: selected?.name }) : $t('repo.settings.crons.add')"
      size="md"
      @update:open="closeForm"
    >
      <CronForm
        v-if="selected"
        :id="formId"
        v-model="selected"
        :error="formError"
        @save="save"
        @update:valid="variablesValid = $event"
      />
      <template #footer>
        <GButton :text="$t('cancel')" data-action="cancel" @click="closeForm" />
        <GButton
          type="submit"
          variant="primary"
          :form="formId"
          :loading="isSaving"
          :disabled="!variablesValid"
          :text="editing ? $t('repo.settings.crons.save') : $t('repo.settings.crons.add')"
          data-action="submit"
        />
      </template>
    </GDialog>

    <GConfirmDialog
      :open="pendingDelete !== undefined"
      :title="$t('gaudium.crons.delete_title', { name: pendingDelete?.name })"
      :message="$t('gaudium.crons.delete_effect')"
      :confirm-text="$t('repo.settings.crons.delete')"
      :loading="isDeleting"
      @update:open="pendingDelete = undefined"
      @confirm="remove"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import { useDate } from '~/compositions/useDate';
import useNotifications from '~/compositions/useNotifications';
import { usePagination } from '~/compositions/usePaginate';
import type { Cron, Repo } from '~/lib/api/types';

import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GConfirmDialog from '../../ui/GConfirmDialog.vue';
import GDialog from '../../ui/GDialog.vue';
import GEmptyState from '../../ui/GEmptyState.vue';
import GIconButton from '../../ui/GIconButton.vue';
import GTable from '../../ui/GTable.vue';
import type { TableColumn } from '../../ui/types';
import CronForm from './CronForm.vue';

// The crons of a repository (upstream Crons.vue): a table with run now, edit and delete, the form
// in a dialog, and the same calls and toasts. Deleting asks first (upstream deletes at once). A
// schedule the server refuses keeps the form open with the server's message.
const props = defineProps<{
  repo: Repo;
}>();

const emit = defineEmits<{
  changed: [];
}>();

const DOCS_URL = 'https://woodpecker-ci.org/docs/usage/cron';

const { t } = useI18n();
const notifications = useNotifications();
const apiClient = useApiClient();
const router = useRouter();
const date = useDate();
const formId = useId();

const selected = ref<Partial<Cron>>();
const formOpen = computed(() => selected.value !== undefined);
const editing = computed(() => Boolean(selected.value?.id));
const variablesValid = ref(true);
const formError = ref<string>();
const pendingDelete = ref<Cron>();

const {
  data: crons,
  loading,
  hasMore,
  nextPage,
  resetPage,
} = usePagination(
  async (page: number) => apiClient.getCronList(props.repo.id, { page }),
  () => !formOpen.value,
  {
    scrollElement: null,
  },
);

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('gaudium.crons.columns.name') },
  { key: 'schedule', label: t('gaudium.crons.columns.schedule') },
  { key: 'branch', label: t('gaudium.crons.columns.branch') },
  { key: 'next', label: t('gaudium.crons.columns.next') },
  { key: 'actions', label: '', align: 'right', width: '136px' },
]);

function openForm(cron: Partial<Cron>) {
  formError.value = undefined;
  variablesValid.value = true;
  selected.value = cron;
}

function openNew() {
  openForm({ timezone: 'UTC', enabled: true });
}

function openEdit(cron: Cron) {
  openForm({ ...cron, variables: { ...cron.variables } });
}

function closeForm() {
  selected.value = undefined;
}

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  if (!selected.value) return;
  formError.value = undefined;
  const wasEditing = editing.value;
  try {
    if (wasEditing) {
      await apiClient.updateCron(props.repo.id, selected.value);
    } else {
      await apiClient.createCron(props.repo.id, selected.value);
    }
  } catch (error) {
    // The global handler toasts it too; here it stays next to the schedule being fixed.
    formError.value = error instanceof Error ? error.message : String(error);
    return;
  }
  notifications.notify({
    title: wasEditing ? t('repo.settings.crons.saved') : t('repo.settings.crons.created'),
    type: 'success',
  });
  selected.value = undefined;
  emit('changed');
  await resetPage();
});

const { doSubmit: remove, isLoading: isDeleting } = useAsyncAction(async () => {
  if (!pendingDelete.value) return;
  await apiClient.deleteCron(props.repo.id, pendingDelete.value.id);
  notifications.notify({ title: t('repo.settings.crons.deleted'), type: 'success' });
  pendingDelete.value = undefined;
  emit('changed');
  await resetPage();
});

// Runs the cron now and opens the pipeline it created.
const { doSubmit: run, isLoading: isRunning } = useAsyncAction(async (cron: Cron) => {
  const pipeline = await apiClient.runCron(props.repo.id, cron.id);
  await router.push({ name: 'repo-pipeline', params: { repoId: props.repo.id, pipelineId: pipeline.number } });
});
</script>

<style src="../manager.css" scoped></style>
