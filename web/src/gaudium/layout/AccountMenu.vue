<template>
  <DropdownMenu v-if="user" :label="$t('gaudium.layout.account.menu')" trigger-class="g-account__trigger">
    <template #trigger>
      <img v-if="user.avatar_url" class="g-account__avatar" :src="user.avatar_url" alt="" />
      <span v-else class="g-account__avatar g-account__avatar--initials" aria-hidden="true">{{ initials }}</span>
    </template>

    <div class="g-account__head">
      <img v-if="user.avatar_url" class="g-account__avatar g-account__avatar--lg" :src="user.avatar_url" alt="" />
      <div class="g-account__who">
        <b>{{ user.login }}</b>
        <span v-if="user.admin">{{ $t('gaudium.layout.account.admin_role') }}</span>
      </div>
    </div>
    <router-link v-slot="{ href, navigate }" :to="{ name: 'user' }" custom>
      <a :href="href" role="menuitem" @click="navigate">{{ $t('gaudium.layout.account.account') }}</a>
    </router-link>
    <router-link v-slot="{ href, navigate }" :to="{ name: 'user-cli-and-api' }" custom>
      <a :href="href" role="menuitem" @click="navigate">{{ $t('gaudium.layout.account.cli') }}</a>
    </router-link>
    <router-link v-if="user.admin" v-slot="{ href, navigate }" :to="{ name: 'admin-settings' }" custom>
      <a :href="href" role="menuitem" @click="navigate">{{ $t('gaudium.layout.account.admin') }}</a>
    </router-link>
    <a :href="DOCS_URL" role="menuitem" target="_blank" rel="noopener">{{ $t('gaudium.layout.account.docs') }}</a>
    <a v-if="enableSwagger" :href="apiUrl" role="menuitem" target="_blank" rel="noopener">{{
      $t('gaudium.layout.account.api')
    }}</a>
    <hr role="separator" />
    <a :href="logoutUrl" role="menuitem">{{ $t('gaudium.layout.account.logout') }}</a>
    <p v-if="version" class="g-account__version" :title="version">
      {{ $t('gaudium.layout.account.version', { version: versionShort }) }}
    </p>
  </DropdownMenu>
</template>

<script lang="ts" setup>
import { computed } from 'vue';

import useAuthentication from '~/compositions/useAuthentication';
import useConfig from '~/compositions/useConfig';

import DropdownMenu from './DropdownMenu.vue';

// What the upstream navbar and the account settings header offer: the account settings (the
// avatar button), the docs and API links, the admin entry, the version and signing out.
const DOCS_URL = 'https://woodpecker-ci.org/';

const { user } = useAuthentication();
const { rootPath, enableSwagger, version } = useConfig();
// The version as the upstream navbar shows it. Not through useVersion: its update check asks
// woodpecker-ci.org, and in a fork the "update available" warning never goes away.
const versionShort = version?.startsWith('next') ? 'next' : version;

const apiUrl = `${rootPath}/swagger/index.html`;
// Same address as the upstream sign-out button (UserWrapper.vue); the port is in location.host.
const logoutUrl = `${window.location.protocol}//${window.location.host}${rootPath}/logout`;

const initials = computed(() => (user?.login ?? '').slice(0, 2).toUpperCase());
</script>

<style scoped>
:deep(.g-account__trigger) {
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  background: transparent;
}

.g-account__avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
}

.g-account__avatar--initials {
  display: grid;
  place-items: center;
  background: var(--g-accent-soft);
  color: var(--g-accent-text);
  font-size: 11px;
  font-weight: 600;
}

.g-account__avatar--lg {
  width: 36px;
  height: 36px;
}

.g-account__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
  padding: 8px 10px 10px;
  border-bottom: 1px solid var(--g-border);
}

.g-account__who {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.g-account__who b {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
}

.g-account__who span,
.g-account__version {
  color: var(--g-text-3);
  font-size: 12px;
}

.g-account__version {
  margin: 4px 10px 2px;
}
</style>
