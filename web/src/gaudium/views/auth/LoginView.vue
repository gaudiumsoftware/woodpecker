<template>
  <main class="g-auth">
    <div class="g-auth__card">
      <span class="g-auth__mark" aria-hidden="true"><WoodpeckerLogo class="g-auth__logo" /></span>
      <h1 class="g-auth__title">{{ $t('gaudium.login.title') }}</h1>

      <div v-if="errorMessage" class="g-auth__error" role="alert">
        <Icon name="alert" class="g-auth__error-icon" />
        <div class="g-auth__error-text">
          <p class="g-auth__error-message">{{ errorMessage }}</p>
          <p v-if="errorDescription" class="g-auth__error-detail">{{ errorDescription }}</p>
          <a v-if="errorUri" :href="errorUri" target="_blank" rel="noopener" class="g-auth__error-link">
            {{ errorUri }}
          </a>
          <code class="g-auth__error-code">{{ errorCode }}</code>
        </div>
      </div>

      <div class="g-auth__forges">
        <button
          v-for="forge in forgesWithNameAndFavicon"
          :key="forge.id"
          type="button"
          class="g-auth__forge"
          @click="authenticate(forge.id)"
        >
          <img
            v-if="forge.favicon && !failedForgeFavicons.has(forge.id)"
            :src="forge.favicon"
            alt=""
            class="g-auth__forge-icon"
            @error="() => failedForgeFavicons.add(forge.id)"
          />
          <Icon v-else :name="forge.type === 'addon' ? 'repo' : forge.type" class="g-auth__forge-icon" />
          {{ $t('gaudium.login.with', { forge: forge.name }) }}
        </button>
      </div>

      <p class="g-auth__hint">{{ $t('gaudium.login.hint') }}</p>
    </div>
    <div class="g-auth__foot">
      <ThemeSwitch />
    </div>
  </main>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import WoodpeckerLogo from '~/assets/logo.svg?component';
import Icon from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import useAuthentication from '~/compositions/useAuthentication';
import useUserConfig from '~/compositions/useUserConfig';
import { useWPTitle } from '~/compositions/useWPTitle';
import { forgeDisplayName } from '~/lib/forgeDisplayName';
import type { Forge } from '~/lib/api/types';
import { httpUrl } from '~/lib/utils';

import ThemeSwitch from '../../layout/ThemeSwitch.vue';

// Sign in (upstream views/Login.vue), in the blank layout: one button per configured forge and
// the error the server sent back in `?error=`.
const route = useRoute();
const { authenticate } = useAuthentication();
const { t } = useI18n();
const apiClient = useApiClient();

const forges = ref<Forge[]>([]);

const authErrorMessages: Record<string, string> = {
  oauth_error: t('oauth_error'),
  internal_error: t('internal_error'),
  registration_closed: t('registration_closed'),
  access_denied: t('access_denied'),
  invalid_state: t('invalid_state'),
  org_access_denied: t('org_access_denied'),
};

const errorCode = ref<string>();
const errorMessage = ref<string>();
const errorDescription = ref<string>(route.query.error_description as string);
const errorUri = computed(() => httpUrl(route.query.error_uri as string | undefined));

// Opens the page from `?url=` (set by the repository pages) after the login, but only app-relative
// paths, so the parameter cannot send users to another site.
const returnUrl = route.query.url;
if (typeof returnUrl === 'string' && /^\/(?![/\\])/.test(returnUrl)) {
  useUserConfig().setUserConfig('redirectUrl', returnUrl);
}

onMounted(async () => {
  forges.value = (await apiClient.getForges()) ?? [];

  if (route.query.error) {
    const error = route.query.error as string;
    errorCode.value = error;
    errorMessage.value = authErrorMessages[error] ?? error;
  }
});

useWPTitle(computed(() => [t('login')]));

const failedForgeFavicons = ref(new Set<number>());

const forgesWithNameAndFavicon = computed(() =>
  forges.value.map((forge) => {
    let favicon: null | string = null;
    if ((forge.url !== undefined && forge.url !== '') || (forge.oauth_host !== undefined && forge.oauth_host !== '')) {
      favicon = `${new URL(forge.oauth_host ?? forge.url).origin}/favicon.ico`;
    }
    return { ...forge, name: forgeDisplayName(forge), favicon };
  }),
);
</script>

<style scoped>
.g-auth {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  min-height: 100vh;
  padding: 24px 16px;
  background-color: var(--g-bg);
  background-image: radial-gradient(var(--g-grid) 1px, transparent 1px);
  background-size: 16px 16px;
}

.g-auth__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: min(100%, 420px);
  padding: 32px 28px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow);
  text-align: center;
}

.g-auth__mark {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: 16px;
  background: var(--g-surface-2);
  color: var(--g-text);
}

.g-auth__logo {
  width: 48px;
  height: 48px;
  fill: var(--g-text);
}

.g-auth__title {
  margin: 0;
  color: var(--g-text);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.g-auth__error {
  display: flex;
  gap: 10px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--g-bad-line);
  border-radius: var(--g-radius);
  background: var(--g-surface);
  text-align: left;
}

.g-auth__error-icon {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  color: var(--g-bad);
}

.g-auth__error-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  color: var(--g-text);
  font-size: 14px;
}

.g-auth__error-message {
  margin: 0;
  font-weight: 600;
}

.g-auth__error-detail {
  margin: 0;
  white-space: pre-line;
}

.g-auth__error-link {
  color: var(--g-accent-text);
  overflow-wrap: anywhere;
}

.g-auth__error-code {
  color: var(--g-text-3);
  font-family: var(--font-mono);
  font-size: 12px;
}

.g-auth__forges {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.g-auth__forge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 10px 16px;
  border: 0;
  border-radius: var(--g-radius);
  background: var(--g-primary);
  color: var(--g-on-primary);
  font-weight: 500;
  cursor: pointer;
}

.g-auth__forge:hover {
  background: var(--g-primary-hover);
}

.g-auth__forge:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-auth__forge-icon {
  width: 18px;
  height: 18px;
}

.g-auth__hint {
  margin: 0;
  color: var(--g-text-3);
  font-size: 13px;
}

.g-auth__foot {
  display: flex;
  justify-content: center;
}
</style>
