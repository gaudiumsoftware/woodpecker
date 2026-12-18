<template>
  <SideNavLayout v-if="user?.admin" :title="$t('gaudium.layout.crumbs.admin')" :subtitle="subtitle" :items="items">
    <router-view />
  </SideNavLayout>
</template>

<script lang="ts" setup>
import { computed, onMounted, provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import useApiClient from '~/compositions/useApiClient';
import useAuthentication from '~/compositions/useAuthentication';
import useConfig from '~/compositions/useConfig';
import useNotifications from '~/compositions/useNotifications';
import { usePaginate } from '~/compositions/usePaginate';

import SideNavLayout from '../../layout/SideNavLayout.vue';
import type { NavItem } from '../../layout/types';
import { SECTION_LABELS } from '../../layout/useBreadcrumbs';
import { RELOAD_ADMIN_COUNTS, SET_ADMIN_QUEUE_COUNT } from './admin-counts';

// The admin area (upstream AdminSettingsWrapper.vue): a side menu with the nine sections and the
// section beside it. Only server admins get in; anyone else gets the upstream error toast and goes
// home. As in the prototype, the menu counts repositories, users and agents (every page, one
// request per 50) and the tasks in the queue (one request); the sections ask for a recount after
// a change.
const apiClient = useApiClient();
const notifications = useNotifications();
const router = useRouter();
const { user } = useAuthentication();
const { version } = useConfig();
const { t } = useI18n();

const subtitle = computed(() => [window.location.host, version].filter(Boolean).join(' · '));

const repoCount = ref<number>();
const userCount = ref<number>();
const agentCount = ref<number>();
const queueCount = ref<number>();

async function countAll(load: (page: number) => Promise<unknown[] | null>): Promise<number | undefined> {
  try {
    return (await usePaginate(async (page) => (await load(page)) ?? [])).length;
  } catch {
    // The global handler already reported it; the menu just goes without the number.
    return undefined;
  }
}

async function countQueue(): Promise<number | undefined> {
  try {
    const info = await apiClient.getQueueInfo();
    return (info.running?.length ?? 0) + (info.pending?.length ?? 0) + (info.waiting_on_deps?.length ?? 0);
  } catch {
    return undefined;
  }
}

async function loadCounts() {
  [repoCount.value, userCount.value, agentCount.value, queueCount.value] = await Promise.all([
    countAll(async (page) => apiClient.getAllRepos({ page })),
    countAll(async (page) => apiClient.getUsers({ page })),
    countAll(async (page) => apiClient.getAgents({ page })),
    countQueue(),
  ]);
}

provide(RELOAD_ADMIN_COUNTS, () => {
  void loadCounts();
});

provide(SET_ADMIN_QUEUE_COUNT, (count) => {
  queueCount.value = count;
});

onMounted(async () => {
  if (!user?.admin) {
    notifications.notify({ type: 'error', title: t('admin.settings.not_allowed') });
    await router.replace({ name: 'home' });
    return;
  }
  await loadCounts();
});

const label = (name: string) => SECTION_LABELS[name](t);

const items = computed<NavItem[]>(() => [
  { label: label('admin-settings'), to: { name: 'admin-settings' }, icon: 'info' },
  { label: label('admin-settings-secrets'), to: { name: 'admin-settings-secrets' }, icon: 'secret' },
  { label: label('admin-settings-registries'), to: { name: 'admin-settings-registries' }, icon: 'docker' },
  { label: label('admin-settings-repos'), to: { name: 'admin-settings-repos' }, icon: 'repo', count: repoCount.value },
  { label: label('admin-settings-users'), to: { name: 'admin-settings-users' }, icon: 'user', count: userCount.value },
  { label: label('admin-settings-orgs'), to: { name: 'admin-settings-orgs' }, icon: 'org' },
  {
    label: label('admin-settings-agents'),
    to: { name: 'admin-settings-agents' },
    icon: 'agent',
    count: agentCount.value,
  },
  {
    label: label('admin-settings-queue'),
    to: { name: 'admin-settings-queue' },
    icon: 'tray-full',
    count: queueCount.value,
  },
  {
    label: label('admin-settings-forges'),
    to: { name: 'admin-settings-forges' },
    icon: 'forge',
    activeNames: ['admin-settings-forge', 'admin-settings-forge-create'],
  },
]);
</script>
