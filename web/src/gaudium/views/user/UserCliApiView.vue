<template>
  <div class="g-cli">
    <PageHeader
      :title="$t('user.settings.cli_and_api.cli_and_api')"
      :description="$t('user.settings.cli_and_api.desc')"
    />

    <GCard :title="$t('user.settings.cli_and_api.token')" :description="$t('gaudium.account.cli.token_help')">
      <template #actions>
        <GButton
          variant="danger"
          :text="$t('user.settings.cli_and_api.reset_token')"
          data-action="reset"
          @click="confirmReset = true"
        />
      </template>

      <div class="g-cli__token">
        <code class="g-cli__value" data-field="token">{{ shownToken }}</code>
        <GButton
          size="sm"
          :icon="revealed ? 'visibility-private' : 'visibility-internal'"
          :text="revealed ? $t('gaudium.account.cli.hide') : $t('gaudium.account.cli.show')"
          :aria-pressed="revealed ? 'true' : 'false'"
          :disabled="!token"
          data-action="reveal"
          @click="revealed = !revealed"
        />
        <GButton
          size="sm"
          :text="copied ? $t('gaudium.ui.copied') : $t('gaudium.ui.copy')"
          :disabled="!token"
          data-action="copy"
          @click="copyToken"
        />
        <span class="g-cli__live" role="status">{{ copied ? $t('gaudium.ui.copied') : '' }}</span>
      </div>
    </GCard>

    <GCodeBlock
      :code="usageWithCli"
      :title="$t('user.settings.cli_and_api.cli_usage')"
      language="text"
      :numbered="false"
      data-section="cli"
    >
      <template #actions>
        <GButton
          size="sm"
          variant="ghost"
          icon="download"
          :href="CLI_DOWNLOAD"
          target="_blank"
          rel="noopener noreferrer"
          :text="$t('user.settings.cli_and_api.download_cli')"
          data-action="download"
        />
      </template>
    </GCodeBlock>

    <GCodeBlock
      :code="usageWithCurl"
      :title="$t('user.settings.cli_and_api.api_usage')"
      language="text"
      :numbered="false"
      data-section="api"
    >
      <template #actions>
        <GButton
          v-if="enableSwagger"
          size="sm"
          variant="ghost"
          :href="`${address}/swagger/index.html`"
          target="_blank"
          rel="noopener noreferrer"
          :text="$t('user.settings.cli_and_api.swagger_ui')"
          data-action="swagger"
        />
      </template>
    </GCodeBlock>

    <GConfirmDialog
      v-model:open="confirmReset"
      :title="$t('gaudium.account.cli.reset_title')"
      :message="$t('gaudium.account.cli.reset_message')"
      :confirm-text="$t('gaudium.account.cli.reset_confirm')"
      :loading="isResetting"
      @confirm="resetToken"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useConfig from '~/compositions/useConfig';
import { useWPTitle } from '~/compositions/useWPTitle';

import PageHeader from '../../layout/PageHeader.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GCodeBlock from '../../ui/GCodeBlock.vue';
import GConfirmDialog from '../../ui/GConfirmDialog.vue';

// The personal token and how to use it (upstream UserCLIAndAPI.vue): the token, hidden until
// asked and ready to copy, the CLI setup and an API call against this server's address, and the
// links upstream meant to show (CLI download, Swagger UI). Resetting asks first, because it calls
// the same DELETE as upstream and then signs the user out, as upstream does.
const CLI_DOWNLOAD = 'https://github.com/woodpecker-ci/woodpecker/releases';

const { rootPath, enableSwagger } = useConfig();
const apiClient = useApiClient();
const { t } = useI18n();

// The port is in location.host.
const address = `${window.location.protocol}//${window.location.host}${rootPath}`;

const token = ref<string>();
const revealed = ref(false);
const copied = ref(false);
const confirmReset = ref(false);

onMounted(async () => {
  token.value = await apiClient.getToken();
});

const shownToken = computed(() => {
  if (!token.value) return '';
  return revealed.value ? token.value : '•'.repeat(Math.min(token.value.length, 32));
});

let copiedTimer: ReturnType<typeof setTimeout> | undefined;
async function copyToken() {
  if (!token.value) return;
  await navigator.clipboard.writeText(token.value);
  copied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => (copied.value = false), 2000);
}

const usageWithCli = `woodpecker-cli setup --server ${address}`;

// The real token goes into the example only while it is shown.
const usageWithCurl = computed(() =>
  [
    `export WOODPECKER_SERVER="${address}"`,
    `export WOODPECKER_TOKEN="${revealed.value && token.value ? token.value : t('gaudium.account.cli.token_placeholder')}"`,
    '',
    // eslint-disable-next-line no-template-curly-in-string
    'curl -i -H "Authorization: Bearer ${WOODPECKER_TOKEN}" "${WOODPECKER_SERVER}/api/user"',
  ].join('\n'),
);

const { doSubmit: resetToken, isLoading: isResetting } = useAsyncAction(async () => {
  await apiClient.resetToken();
  window.location.href = `${address}/logout`;
});

useWPTitle(computed(() => [t('user.settings.cli_and_api.cli_and_api'), t('user.settings.settings')]));
</script>

<style scoped>
.g-cli {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.g-cli__token {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.g-cli__value {
  flex: 1 1 260px;
  min-width: 0;
  min-height: 38px;
  padding: 9px 12px;
  overflow-wrap: anywhere;
  border: 1px solid var(--g-border);
  border-radius: 8px;
  background: var(--g-surface-2);
  color: var(--g-text);
  font:
    13px/18px var(--font-mono),
    monospace;
}

.g-cli__live {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
