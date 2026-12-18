<template>
  <div class="g-admin">
    <PageHeader :title="$t('forges')" :description="$t('forges_desc')">
      <template #actions>
        <GButton icon="back" :text="$t('show_forges')" :to="{ name: 'admin-settings-forges' }" data-action="back" />
      </template>
    </PageHeader>

    <GCard flush>
      <div class="g-forge-page">
        <ForgeForm v-model:forge="forge" is-new :is-saving="isSaving" @submit="save" />
      </div>
    </GCard>
  </div>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useNotifications from '~/compositions/useNotifications';
import type { Forge } from '~/lib/api/types';

import ForgeForm from '../../../features/forges/ForgeForm.vue';
import PageHeader from '../../../layout/PageHeader.vue';
import GButton from '../../../ui/GButton.vue';
import GCard from '../../../ui/GCard.vue';

// A new forge (upstream AdminForgeCreate.vue): the empty form; adding shows the toast and opens
// the new forge's page.
const apiClient = useApiClient();
const notifications = useNotifications();
const { t } = useI18n();
const router = useRouter();

const forge = ref<Partial<Forge>>({});

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  const created = await apiClient.createForge(forge.value);
  notifications.notify({ title: t('forge_created'), type: 'success' });
  await router.push({ name: 'admin-settings-forge', params: { forgeId: created.id } });
});
</script>

<style src="../admin.css" scoped></style>

<style scoped>
.g-forge-page {
  padding: 20px;
}
</style>
