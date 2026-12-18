<template>
  <header class="g-top">
    <router-link :to="{ name: 'home' }" class="g-top__brand" :title="brandTitle">
      <WoodpeckerLogo class="g-top__logo" aria-hidden="true" />
      <span class="g-top__name">{{ $t('gaudium.layout.top.brand') }}</span>
    </router-link>
    <Breadcrumbs />
    <div class="g-top__actions">
      <GlobalSearch />
      <RunningIndicator v-if="user" />
      <ThemeSwitch />
      <router-link
        v-if="user?.admin"
        :to="{ name: 'admin-settings' }"
        class="g-top__admin"
        :aria-label="$t('gaudium.layout.top.admin')"
        :title="$t('gaudium.layout.top.admin')"
      >
        <Icon name="settings" class="g-top__admin-icon" />
      </router-link>
      <AccountMenu v-if="user" />
      <GButton v-else variant="primary" :to="{ name: 'login' }" @click="saveRedirect">
        {{ $t('gaudium.layout.top.login') }}
      </GButton>
    </div>
  </header>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import WoodpeckerLogo from '~/assets/logo.svg?component';
import Icon from '~/components/atomic/Icon.vue';
import useAuthentication from '~/compositions/useAuthentication';
import useConfig from '~/compositions/useConfig';
import useUserConfig from '~/compositions/useUserConfig';

import GButton from '../ui/GButton.vue';
import AccountMenu from './AccountMenu.vue';
import Breadcrumbs from './Breadcrumbs.vue';
import GlobalSearch from './GlobalSearch.vue';
import RunningIndicator from './RunningIndicator.vue';
import ThemeSwitch from './ThemeSwitch.vue';

// The rules of the upstream Navbar: the feed and the account only for signed-in users, the admin
// entry only for administrators, "Sign in" (remembering the page) for guests.
const { user } = useAuthentication();
const { version } = useConfig();
const { t } = useI18n();
const route = useRoute();
const userConfig = useUserConfig();

const brandTitle = version ? `${t('gaudium.layout.top.brand')} ${version}` : t('gaudium.layout.top.brand');

function saveRedirect() {
  userConfig.setUserConfig('redirectUrl', route.fullPath);
}
</script>

<style scoped>
.g-top {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 56px;
  min-width: 0;
  padding: 0 20px;
  border-bottom: 1px solid var(--g-border);
  background: var(--g-surface);
  color: var(--g-text);
  font-size: 14px;
}

.g-top__brand {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  color: var(--g-text);
  font-weight: 600;
  letter-spacing: -0.01em;
  text-decoration: none;
}

.g-top__brand:focus-visible,
.g-top__admin:focus-visible {
  border-radius: 8px;
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-top__logo {
  width: 26px;
  height: 26px;
  /* The upstream logo is drawn in white for its green bar; here it follows the text color. */
  fill: var(--g-text);
}

.g-top__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.g-top__admin {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--g-border);
  border-radius: 9px;
  background: var(--g-surface);
  color: var(--g-text-2);
}

.g-top__admin:hover {
  background: var(--g-hover);
  color: var(--g-text);
}

.g-top__admin-icon {
  width: 18px;
  height: 18px;
}

@media (max-width: 719.98px) {
  .g-top {
    gap: 8px;
    padding: 0 12px;
  }

  .g-top__name {
    display: none;
  }

  .g-top__actions {
    gap: 6px;
  }
}
</style>
