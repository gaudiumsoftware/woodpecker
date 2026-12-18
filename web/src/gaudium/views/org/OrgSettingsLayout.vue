<template>
  <SideNavLayout
    v-if="orgPermissions.admin"
    :title="$t('settings')"
    :back="{ label: org.name, to: { name: 'org', params: { orgId: org.id } } }"
    :items="items"
  >
    <router-view />
  </SideNavLayout>
</template>

<script lang="ts" setup>
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import useConfig from '~/compositions/useConfig';
import { requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';

import SideNavLayout from '../../layout/SideNavLayout.vue';
import type { NavItem } from '../../layout/types';
import { SECTION_LABELS } from '../../layout/useBreadcrumbs';

// The organization settings (upstream OrgSettingsWrapper.vue): a side menu with Secrets,
// Registries and, when the server lets users register agents, Agents. Only organization admins get
// in; anyone else gets the upstream error toast and goes home. Unlike upstream, the section does
// not render (nor load) before the check.
const org = requiredInject('org');
const orgPermissions = requiredInject('org-permissions');
const notifications = useNotifications();
const router = useRouter();
const { userRegisteredAgents } = useConfig();
const { t } = useI18n();

onMounted(async () => {
  if (!orgPermissions.value.admin) {
    notifications.notify({ type: 'error', title: t('org.settings.not_allowed') });
    await router.replace({ name: 'home' });
  }
});

const label = (name: string) => SECTION_LABELS[name](t);

const items = computed<NavItem[]>(() => [
  { label: label('org-settings-secrets'), to: { name: 'org-settings-secrets' }, icon: 'secret' },
  { label: label('org-settings-registries'), to: { name: 'org-settings-registries' }, icon: 'docker' },
  ...(userRegisteredAgents
    ? [{ label: label('org-settings-agents'), to: { name: 'org-settings-agents' }, icon: 'agent' } as NavItem]
    : []),
]);
</script>
