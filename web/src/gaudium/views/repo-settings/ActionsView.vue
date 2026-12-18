<template>
  <div class="g-rs">
    <PageHeader
      :title="$t('repo.settings.actions.actions')"
      :description="$t('gaudium.repo_settings.actions.description')"
    />

    <GCard flush>
      <div class="g-rs__row">
        <div class="g-rs__row-text">
          <b class="g-rs__row-title">{{ $t('repo.settings.actions.repair.repair') }}</b>
          <p class="g-rs__row-desc">{{ $t('gaudium.repo_settings.actions.repair') }}</p>
        </div>
        <GButton
          icon="heal"
          :loading="isRepairing"
          :text="$t('repo.settings.actions.repair.repair')"
          data-action="repair"
          @click="repair"
        />
      </div>
      <div v-if="repo.active" class="g-rs__row">
        <div class="g-rs__row-text">
          <b class="g-rs__row-title">{{ $t('repo.settings.actions.disable.disable') }}</b>
          <p class="g-rs__row-desc">{{ $t('gaudium.repo_settings.actions.disable') }}</p>
        </div>
        <GButton
          icon="turn-off"
          :text="$t('repo.settings.actions.disable.disable')"
          data-action="disable"
          @click="confirming = 'disable'"
        />
      </div>
      <div v-else class="g-rs__row">
        <div class="g-rs__row-text">
          <b class="g-rs__row-title">{{ $t('repo.settings.actions.enable.enable') }}</b>
          <p class="g-rs__row-desc">{{ $t('gaudium.repo_settings.actions.enable') }}</p>
        </div>
        <GButton
          icon="turn-off"
          :loading="isEnabling"
          :text="$t('repo.settings.actions.enable.enable')"
          data-action="enable"
          @click="enable"
        />
      </div>
    </GCard>

    <GCard flush class="g-rs__danger" :title="$t('gaudium.repo_settings.actions.danger_zone')">
      <div class="g-rs__row">
        <div class="g-rs__row-text">
          <b class="g-rs__row-title">{{ $t('repo.settings.actions.delete.delete') }}</b>
          <p class="g-rs__row-desc">{{ $t('gaudium.repo_settings.actions.delete') }}</p>
        </div>
        <GButton
          variant="danger"
          icon="trash"
          :text="$t('repo.settings.actions.delete.delete')"
          data-action="delete"
          @click="openDelete"
        />
      </div>
    </GCard>

    <GConfirmDialog
      :open="confirming === 'disable'"
      :title="$t('gaudium.repo_settings.actions.disable_title', { name: repo.full_name })"
      :message="$t('gaudium.repo_settings.actions.disable_effect')"
      :confirm-text="$t('repo.settings.actions.disable.disable')"
      :danger="false"
      :loading="isDisabling"
      @update:open="confirming = undefined"
      @confirm="disable"
    />

    <GConfirmDialog
      :open="confirming === 'delete'"
      :title="$t('gaudium.repo_settings.actions.delete_title', { name: repo.full_name })"
      :message="$t('repo.settings.actions.delete.confirm')"
      :confirm-text="$t('repo.settings.actions.delete.delete')"
      :confirm-disabled="typedName !== repo.full_name"
      :loading="isDeleting"
      @update:open="confirming = undefined"
      @confirm="remove"
    >
      <GField :label="$t('gaudium.repo_settings.actions.type_name', { name: repo.full_name })">
        <GTextInput v-model="typedName" mono autocomplete="off" data-field="confirm-name" />
      </GField>
    </GConfirmDialog>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import { requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import { useWPTitle } from '~/compositions/useWPTitle';
import { useRepoStore } from '~/store/repos';

import PageHeader from '../../layout/PageHeader.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GConfirmDialog from '../../ui/GConfirmDialog.vue';
import GField from '../../ui/form/GField.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// The repository actions (upstream Actions.vue), with the same calls, toasts and redirects:
// repair and enable run at once; disable asks first (upstream does not); delete asks with the
// upstream text and the repository name typed. After enabling, the repository is reloaded so the
// button turns into "Disable".
const repo = requiredInject('repo');
const apiClient = useApiClient();
const notifications = useNotifications();
const repoStore = useRepoStore();
const router = useRouter();
const { t } = useI18n();

const confirming = ref<'disable' | 'delete'>();
const typedName = ref('');

function openDelete() {
  typedName.value = '';
  confirming.value = 'delete';
}

const { doSubmit: repair, isLoading: isRepairing } = useAsyncAction(async () => {
  await apiClient.repairRepo(repo.value.id);
  notifications.notify({ title: t('repo.settings.actions.repair.success'), type: 'success' });
});

const { doSubmit: enable, isLoading: isEnabling } = useAsyncAction(async () => {
  await apiClient.activateRepo(repo.value.forge_remote_id);
  notifications.notify({ title: t('repo.settings.actions.enable.success'), type: 'success' });
  await repoStore.loadRepo(repo.value.id);
});

const { doSubmit: disable, isLoading: isDisabling } = useAsyncAction(async () => {
  await apiClient.deleteRepo(repo.value.id, false);
  notifications.notify({ title: t('repo.settings.actions.disable.success'), type: 'success' });
  confirming.value = undefined;
  await router.replace({ name: 'repos' });
});

const { doSubmit: remove, isLoading: isDeleting } = useAsyncAction(async () => {
  if (typedName.value !== repo.value.full_name) return;
  await apiClient.deleteRepo(repo.value.id);
  notifications.notify({ title: t('repo.settings.actions.delete.success'), type: 'success' });
  confirming.value = undefined;
  await router.replace({ name: 'repos' });
});

useWPTitle(computed(() => [t('repo.settings.actions.actions'), repo.value.full_name]));
</script>

<style src="./repo-settings.css" scoped></style>
