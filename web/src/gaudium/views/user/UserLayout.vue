<template>
  <SideNavLayout v-if="user" :title="$t('gaudium.layout.crumbs.account')" :items="items">
    <template #head>
      <div class="g-user__who">
        <img v-if="user.avatar_url" class="g-user__avatar" :src="user.avatar_url" alt="" />
        <span v-else class="g-user__avatar g-user__avatar--initials" aria-hidden="true">{{ initials }}</span>
        <div class="g-user__names">
          <b class="g-user__login">{{ user.login }}</b>
          <span v-if="user.admin" class="g-user__role">{{ $t('gaudium.layout.account.admin_role') }}</span>
        </div>
      </div>
    </template>

    <template #foot>
      <a :href="logoutUrl" class="g-user__out" data-action="logout">
        <Icon name="turn-off" class="g-user__out-icon" />
        <span>{{ $t('logout') }}</span>
      </a>
    </template>

    <router-view />
  </SideNavLayout>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import useAuthentication from '~/compositions/useAuthentication';
import useConfig from '~/compositions/useConfig';

import SideNavLayout from '../../layout/SideNavLayout.vue';
import type { NavItem } from '../../layout/types';
import { SECTION_LABELS } from '../../layout/useBreadcrumbs';

// The account settings (upstream UserWrapper.vue): a side menu with Account, Secrets,
// Registries, CLI and API and, when the server lets users register agents, Agents, plus signing
// out. The route requires a session (router meta), so a user is always there; the check only keeps
// the frame from drawing without one.
const { user } = useAuthentication();
const { userRegisteredAgents, rootPath } = useConfig();
const { t } = useI18n();

// Same address as the upstream sign-out button; the port is in location.host.
const logoutUrl = `${window.location.protocol}//${window.location.host}${rootPath}/logout`;

const initials = computed(() => (user?.login ?? '').slice(0, 2).toUpperCase());

const label = (name: string) => SECTION_LABELS[name](t);

const items = computed<NavItem[]>(() => [
  { label: label('user'), to: { name: 'user' }, icon: 'settings-outline' },
  { label: label('user-secrets'), to: { name: 'user-secrets' }, icon: 'secret' },
  { label: label('user-registries'), to: { name: 'user-registries' }, icon: 'docker' },
  { label: label('user-cli-and-api'), to: { name: 'user-cli-and-api' }, icon: 'console' },
  ...(userRegisteredAgents
    ? [{ label: label('user-agents'), to: { name: 'user-agents' }, icon: 'agent' } as NavItem]
    : []),
]);
</script>

<style scoped>
.g-user__who {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.g-user__avatar {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  object-fit: cover;
}

.g-user__avatar--initials {
  display: grid;
  place-items: center;
  background: var(--g-accent-soft);
  color: var(--g-text);
  font-weight: 600;
}

.g-user__names {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.g-user__login {
  overflow: hidden;
  color: var(--g-text);
  font-size: 15px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-user__role {
  color: var(--g-text-3);
  font-size: 12px;
}

.g-user__out {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  margin-top: 8px;
  padding: 0 10px;
  border-top: 1px solid var(--g-border);
  border-radius: 0 0 8px 8px;
  color: var(--g-text-2);
  font-weight: 500;
  text-decoration: none;
}

.g-user__out:hover {
  background: var(--g-hover);
  color: var(--g-text);
}

.g-user__out:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-user__out-icon {
  width: 18px;
  height: 18px;
}
</style>
