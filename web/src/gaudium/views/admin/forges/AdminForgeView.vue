<template>
  <div class="g-admin">
    <PageHeader :title="$t('forges')" :description="$t('forges_desc')">
      <template #actions>
        <GButton icon="back" :text="$t('show_forges')" :to="{ name: 'admin-settings-forges' }" data-action="back" />
      </template>
    </PageHeader>

    <GCard flush>
      <div class="g-forge-page">
        <ForgeForm v-if="forge" v-model:forge="forge" :is-saving="isSaving" @submit="save" />
        <p v-else-if="loading" class="g-admin__muted" role="status">{{ $t('gaudium.admin.forges.loading') }}</p>
      </div>
    </GCard>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useNotifications from '~/compositions/useNotifications';
import type { Forge } from '~/lib/api/types';

import ForgeForm from '../../../features/forges/ForgeForm.vue';
import PageHeader from '../../../layout/PageHeader.vue';
import GButton from '../../../ui/GButton.vue';
import GCard from '../../../ui/GCard.vue';

// One forge (upstream AdminForge.vue): its form, loaded from the server; saving shows the toast
// and loads it again, staying on the page.
const apiClient = useApiClient();
const notifications = useNotifications();
const { t } = useI18n();
const route = useRoute();

const forgeId = computed(() => Number.parseInt(String(route.params.forgeId), 10));
const forge = ref<Partial<Forge>>();
const loading = ref(false);

async function load() {
  loading.value = true;
  forge.value = await apiClient.getForge(forgeId.value);
  loading.value = false;
}

onMounted(load);
watch(forgeId, load);

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  if (!forge.value) throw new Error("Unexpected: Can't get forge");
  await apiClient.updateForge(forge.value);
  notifications.notify({ title: t('forge_saved'), type: 'success' });
  await load();
});
</script>

<style src="../admin.css" scoped></style>

<style scoped>
.g-forge-page {
  padding: 20px;
}
</style>
