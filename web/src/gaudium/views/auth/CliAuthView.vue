<template>
  <div class="g-cli">
    <section class="g-cli__card" aria-labelledby="g-cli-title">
      <span class="g-cli__mark" aria-hidden="true"><Icon name="console" class="g-cli__icon" /></span>

      <template v-if="state === 'confirm'">
        <h1 id="g-cli-title" class="g-cli__title">{{ $t('gaudium.cli.title') }}</h1>
        <p class="g-cli__text">{{ $t('gaudium.cli.description', { user: user?.login ?? '' }) }}</p>
        <template v-if="address">
          <p class="g-cli__label">{{ $t('gaudium.cli.address') }}</p>
          <code class="g-cli__address">{{ address }}</code>
        </template>
        <p v-else class="g-cli__invalid" role="alert">{{ $t('gaudium.cli.invalid') }}</p>
        <div class="g-cli__actions">
          <GButton :text="$t('gaudium.cli.deny')" :disabled="!address || busy" @click="abortLogin" />
          <GButton
            :text="$t('gaudium.cli.confirm')"
            variant="primary"
            :disabled="!address"
            :loading="busy"
            @click="sendToken(false)"
          />
        </div>
      </template>
      <template v-else>
        <h1 id="g-cli-title" class="g-cli__title" role="status">{{ stateTitle }}</h1>
        <p class="g-cli__text">{{ $t('return_to_cli') }}</p>
      </template>
    </section>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import useAuthentication from '~/compositions/useAuthentication';
import { useWPTitle } from '~/compositions/useWPTitle';

import GButton from '../../ui/GButton.vue';

// Authorize the CLI (upstream views/cli/Auth.vue): the CLI listens on a loopback port and waits for
// the user token, which is sent only there.
const apiClient = useApiClient();
const route = useRoute();
const { t } = useI18n();
const { user } = useAuthentication();
const state = ref<'confirm' | 'success' | 'failed' | 'denied'>('confirm');
const busy = ref(false);

// The CLI only listens on loopback; the token must never go anywhere else.
const loopbackIPs = ['127.0.0.1', '::1'];

const address = computed(() => {
  const port = route.query.port;
  if (typeof port !== 'string' || !/^\d{1,5}$/.test(port)) return undefined;
  // Older CLIs only send the port.
  const ip = typeof route.query.ip === 'string' ? route.query.ip : 'localhost';
  if (ip !== 'localhost' && !loopbackIPs.includes(ip)) return undefined;
  const host = ip.includes(':') ? `[${ip}]` : ip;
  return `http://${host}:${port}`;
});

const stateTitle = computed(
  () =>
    ({
      success: t('cli_login_success'),
      failed: t('cli_login_failed'),
      denied: t('cli_login_denied'),
      confirm: '',
    })[state.value],
);

async function sendToken(abort: boolean) {
  if (!address.value) return;
  busy.value = true;
  try {
    const token = abort ? '' : await apiClient.getToken();
    const resp = await fetch(`${address.value}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });

    if (abort) {
      state.value = 'denied';
      window.close();
      return;
    }

    const data = (await resp.json()) as { ok: string };
    if (data.ok === 'true') {
      state.value = 'success';
    } else {
      state.value = 'failed';
      // eslint-disable-next-line no-alert
      alert(t('cli_login_failed'));
    }
  } catch {
    // The upstream screen stays on the question when the CLI cannot be reached; here it says so.
    state.value = 'failed';
  } finally {
    busy.value = false;
  }
}

async function abortLogin() {
  await sendToken(true);
}

useWPTitle(computed(() => [t('login_to_cli')]));
</script>

<style scoped>
.g-cli {
  display: grid;
  place-items: center;
  flex: 1;
  padding: 48px 16px;
  background-image: radial-gradient(var(--g-grid) 1px, transparent 1px);
  background-size: 16px 16px;
}

.g-cli__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: min(100%, 420px);
  padding: 32px 28px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow);
  text-align: center;
}

.g-cli__mark {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  margin-bottom: 4px;
  border-radius: 16px;
  background: var(--g-surface-2);
  color: var(--g-text);
}

.g-cli__icon {
  width: 32px;
  height: 32px;
}

.g-cli__title {
  margin: 0;
  color: var(--g-text);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.g-cli__text {
  margin: 0;
  color: var(--g-text-2);
  font-size: 14px;
}

.g-cli__label {
  margin: 4px 0 0;
  color: var(--g-text-3);
  font-size: 12px;
}

.g-cli__address {
  width: 100%;
  padding: 12px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius);
  background: var(--g-surface-2);
  color: var(--g-text);
  font-family: var(--font-mono);
  font-size: 13px;
  overflow-wrap: anywhere;
}

.g-cli__invalid {
  margin: 0;
  color: var(--g-bad-text);
  font-size: 14px;
}

.g-cli__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
}
</style>
