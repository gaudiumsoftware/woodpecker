<template>
  <div class="g-admin">
    <PageHeader :title="$t('admin.settings.users.users')" :description="$t('admin.settings.users.desc')">
      <template #actions>
        <GButton
          variant="primary"
          icon="plus"
          :text="$t('admin.settings.users.add')"
          data-action="add"
          @click="openNew"
        />
      </template>
    </PageHeader>

    <GCard flush>
      <GTable
        :columns="columns"
        :rows="users"
        :row-key="(user) => user.id"
        :loading="loading"
        :has-more="hasMore && !formOpen"
        @load-more="nextPage"
      >
        <template #cell-login="{ row }">
          <div class="g-admin__name">
            <img v-if="row.avatar_url" :src="row.avatar_url" alt="" class="g-admin__avatar" />
            <span class="g-admin__strong">{{ row.login }}</span>
            <GBadge
              v-if="row.admin_revoked"
              tone="warn"
              class="g-admin__wide"
              :text="$t('admin.settings.users.admin.admin_revoked')"
              :title="$t('admin.settings.users.admin.admin_revoked_desc')"
              data-badge="admin"
            />
            <GBadge
              v-else-if="row.admin_env"
              tone="accent"
              class="g-admin__wide"
              :text="$t('admin.settings.users.admin.admin_env')"
              :title="$t('admin.settings.users.admin.admin_env_desc')"
              data-badge="admin"
            />
            <GBadge
              v-else-if="row.admin"
              tone="accent"
              class="g-admin__wide"
              :text="$t('admin.settings.users.admin.admin')"
              data-badge="admin"
            />
          </div>
        </template>
        <template #cell-forge="{ row }">
          <span v-if="forges.has(row.forge_id)" class="g-admin__muted" data-cell="forge">
            {{ forges.get(row.forge_id) }}
          </span>
        </template>
        <template #cell-actions="{ row }">
          <span class="g-admin__actions">
            <GIconButton
              icon="edit"
              :label="$t('admin.settings.users.edit_user')"
              data-action="edit"
              @click="openEdit(row)"
            />
            <GIconButton
              icon="trash"
              danger
              :label="$t('admin.settings.users.delete_user')"
              data-action="delete"
              @click="pendingDelete = row"
            />
          </span>
        </template>
        <template #empty>
          <span class="g-admin__muted">{{ $t('admin.settings.users.none') }}</span>
        </template>
      </GTable>
    </GCard>

    <GDialog
      :open="formOpen"
      :title="
        editing ? $t('gaudium.admin.users.edit_title', { login: selected?.login }) : $t('admin.settings.users.add')
      "
      size="md"
      @update:open="closeForm"
    >
      <AdminUserForm v-if="selected" :id="formId" v-model="selected" :forges="forges" @save="save" />
      <template #footer>
        <GButton :text="$t('admin.settings.users.cancel')" data-action="cancel" @click="closeForm" />
        <GButton
          type="submit"
          variant="primary"
          :form="formId"
          :loading="isSaving"
          :text="editing ? $t('admin.settings.users.save') : $t('admin.settings.users.add')"
          data-action="submit"
        />
      </template>
    </GDialog>

    <GConfirmDialog
      :open="pendingDelete !== undefined"
      :title="$t('gaudium.admin.users.delete_title', { login: pendingDelete?.login })"
      :message="$t('admin.settings.users.delete_confirm')"
      :confirm-text="$t('admin.settings.users.delete_user')"
      :loading="isDeleting"
      @update:open="pendingDelete = undefined"
      @confirm="remove"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, inject, onMounted, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';

import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useNotifications from '~/compositions/useNotifications';
import { usePagination } from '~/compositions/usePaginate';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { User } from '~/lib/api/types';
import { forgeDisplayName } from '~/lib/forgeDisplayName';

import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GConfirmDialog from '../../ui/GConfirmDialog.vue';
import GDialog from '../../ui/GDialog.vue';
import GIconButton from '../../ui/GIconButton.vue';
import GTable from '../../ui/GTable.vue';
import type { TableColumn } from '../../ui/types';
import { RELOAD_ADMIN_COUNTS } from './admin-counts';
import AdminUserForm from './AdminUserForm.vue';

// The users of the server (upstream AdminUsers.vue): login, avatar, forge and admin badge, the
// form in a dialog (adding and editing, admin flag included) and a confirmation before deleting,
// with the same calls and toasts. The list pages like upstream and stops while the form is open.
const apiClient = useApiClient();
const notifications = useNotifications();
const reloadCounts = inject(RELOAD_ADMIN_COUNTS, undefined);
const { t } = useI18n();
const formId = useId();

const forges = ref(new Map<number, string>());
const selected = ref<Partial<User>>();
const formOpen = computed(() => selected.value !== undefined);
const editing = computed(() => Boolean(selected.value?.id));
const pendingDelete = ref<User>();

onMounted(async () => {
  const list = await apiClient.getForges({ page: 1 });
  if (list) forges.value = new Map(list.map((forge) => [forge.id, forgeDisplayName(forge)]));
});

const {
  data: users,
  loading,
  hasMore,
  nextPage,
  resetPage,
} = usePagination(
  async (page: number) => apiClient.getUsers({ page }),
  () => !formOpen.value,
  {
    scrollElement: null,
  },
);

const columns = computed<TableColumn[]>(() => [
  { key: 'login', label: t('gaudium.admin.users.columns.user') },
  { key: 'forge', label: t('admin.settings.users.forge') },
  { key: 'actions', label: '', align: 'right', width: '88px' },
]);

function openNew() {
  selected.value = { login: '' };
}

function openEdit(user: User) {
  selected.value = { ...user };
}

function closeForm() {
  selected.value = undefined;
}

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  if (!selected.value) return;
  if (editing.value) {
    await apiClient.updateUser(selected.value);
    notifications.notify({ title: t('admin.settings.users.saved'), type: 'success' });
  } else {
    await apiClient.createUser(selected.value);
    notifications.notify({ title: t('admin.settings.users.created'), type: 'success' });
    reloadCounts?.();
  }
  selected.value = undefined;
  await resetPage();
});

const { doSubmit: remove, isLoading: isDeleting } = useAsyncAction(async () => {
  if (!pendingDelete.value) return;
  await apiClient.deleteUser(pendingDelete.value);
  notifications.notify({ title: t('admin.settings.users.deleted'), type: 'success' });
  pendingDelete.value = undefined;
  reloadCounts?.();
  await resetPage();
});

useWPTitle(computed(() => [t('admin.settings.users.users'), t('admin.settings.settings')]));
</script>

<style src="./admin.css" scoped></style>
