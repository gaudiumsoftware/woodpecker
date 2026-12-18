<template>
  <SideNavLayout
    v-if="repoPermissions.admin"
    :title="$t('settings')"
    :back="{ label: repo.name, to: { name: 'repo' } }"
    :items="items"
  >
    <router-view />
  </SideNavLayout>
</template>

<script lang="ts" setup>
import { computed, onMounted, provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import useApiClient from '~/compositions/useApiClient';
import { requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import { usePaginate } from '~/compositions/usePaginate';

import SideNavLayout from '../../layout/SideNavLayout.vue';
import type { NavItem } from '../../layout/types';
import { SECTION_LABELS } from '../../layout/useBreadcrumbs';
import { RELOAD_SETTINGS_COUNTS } from './settings-counts';

// The repository settings (upstream RepoSettings.vue): a side menu with the seven sections and
// the section beside it. Only repository admins get in; anyone else gets the upstream error toast
// and goes home. The menu counts the repository's own secrets and its crons, one request each
// (more only past 50), and the sections ask for a recount after a change.
const repo = requiredInject('repo');
const repoPermissions = requiredInject('repo-permissions');
const apiClient = useApiClient();
const notifications = useNotifications();
const router = useRouter();
const { t } = useI18n();

const secretCount = ref<number>();
const cronCount = ref<number>();

async function countAll(load: (page: number) => Promise<unknown[] | null>): Promise<number | undefined> {
  try {
    return (await usePaginate(async (page) => (await load(page)) ?? [])).length;
  } catch {
    // The global handler already reported it; the menu just goes without the number.
    return undefined;
  }
}

async function loadCounts() {
  const repoId = repo.value.id;
  [secretCount.value, cronCount.value] = await Promise.all([
    countAll(async (page) => apiClient.getSecretList(repoId, { page })),
    countAll(async (page) => apiClient.getCronList(repoId, { page })),
  ]);
}

provide(RELOAD_SETTINGS_COUNTS, () => {
  void loadCounts();
});

onMounted(async () => {
  if (!repoPermissions.value.admin) {
    notifications.notify({ type: 'error', title: t('repo.settings.not_allowed') });
    await router.replace({ name: 'home' });
    return;
  }
  await loadCounts();
});

const label = (name: string) => SECTION_LABELS[name](t);

const items = computed<NavItem[]>(() => [
  { label: label('repo-settings'), to: { name: 'repo-settings' }, icon: 'settings-outline' },
  {
    label: label('repo-settings-secrets'),
    to: { name: 'repo-settings-secrets' },
    icon: 'secret',
    count: secretCount.value,
  },
  { label: label('repo-settings-registries'), to: { name: 'repo-settings-registries' }, icon: 'docker' },
  { label: label('repo-settings-crons'), to: { name: 'repo-settings-crons' }, icon: 'cron', count: cronCount.value },
  { label: label('repo-settings-badge'), to: { name: 'repo-settings-badge' }, icon: 'tag' },
  { label: label('repo-settings-extensions'), to: { name: 'repo-settings-extensions' }, icon: 'puzzle' },
  { label: label('repo-settings-actions'), to: { name: 'repo-settings-actions' }, icon: 'toolbox' },
]);
</script>
