<template>
  <form class="g-rs" @submit.prevent="save">
    <PageHeader :title="$t('extensions')" :description="$t('extensions_description')" :docs-url="DOCS_URL" />

    <GCard>
      <div class="g-rs__stack g-rs__stack--tight">
        <div>
          <span class="g-rs__row-title">{{ $t('extensions_signatures_public_key') }}</span>
          <p class="g-rs__help">{{ $t('extensions_signatures_public_key_description') }}</p>
        </div>
        <GCodeBlock
          :code="publicKey ?? ''"
          :label="$t('extensions_signatures_public_key')"
          language="text"
          :numbered="false"
          data-field="public_key"
        />
      </div>
    </GCard>

    <GCard>
      <div class="g-rs__stack g-rs__stack--tight">
        <GField :label="$t('config_extension_endpoint')" docs-url="docs/usage/extensions/configuration-extension">
          <GTextInput
            v-model="extensions.config_extension_endpoint"
            mono
            :placeholder="$t('extension_endpoint_placeholder')"
            data-field="config_extension_endpoint"
          />
        </GField>
        <GCheckbox
          v-model="extensions.config_extension_exclusive"
          :label="$t('config_extension_exclusive')"
          :description="$t('config_extension_exclusive_desc')"
          data-field="config_extension_exclusive"
        />
        <GCheckbox
          v-model="extensions.config_extension_netrc"
          :label="$t('extension_netrc')"
          :description="$t('extension_netrc_desc')"
          data-field="config_extension_netrc"
        />
      </div>
    </GCard>

    <GCard>
      <div class="g-rs__stack g-rs__stack--tight">
        <GField :label="$t('registry_extension_endpoint')" docs-url="docs/usage/extensions/registry-extension">
          <GTextInput
            v-model="extensions.registry_extension_endpoint"
            mono
            :placeholder="$t('extension_endpoint_placeholder')"
            data-field="registry_extension_endpoint"
          />
        </GField>
        <GCheckbox
          v-model="extensions.registry_extension_netrc"
          :label="$t('extension_netrc')"
          :description="$t('extension_netrc_desc')"
          data-field="registry_extension_netrc"
        />
      </div>
    </GCard>

    <GCard>
      <div class="g-rs__stack g-rs__stack--tight">
        <GField :label="$t('secret_extension_endpoint')" docs-url="docs/usage/extensions/secret-extension">
          <GTextInput
            v-model="extensions.secret_extension_endpoint"
            mono
            :placeholder="$t('extension_endpoint_placeholder')"
            data-field="secret_extension_endpoint"
          />
        </GField>
        <GCheckbox
          v-model="extensions.secret_extension_netrc"
          :label="$t('extension_netrc')"
          :description="$t('extension_netrc_desc')"
          data-field="secret_extension_netrc"
        />
      </div>
    </GCard>

    <div class="g-rs__end">
      <GButton type="submit" variant="primary" :loading="isSaving" :text="$t('save')" data-action="save" />
    </div>
  </form>
</template>

<script lang="ts" setup>
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import { requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import type { ExtensionSettings } from '~/lib/api/types';

import PageHeader from '../../layout/PageHeader.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GCodeBlock from '../../ui/GCodeBlock.vue';
import GCheckbox from '../../ui/form/GCheckbox.vue';
import GField from '../../ui/form/GField.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// The extensions of a repository (upstream Extensions.vue): the server's public key for
// signatures, and the config, registry and secret endpoints with their options, saved in one
// PATCH of the seven fields. Like upstream, the repository is not reloaded and no tab title is set.
const DOCS_URL = 'https://woodpecker-ci.org/docs/usage/extensions';

const repo = requiredInject('repo');
const apiClient = useApiClient();
const notifications = useNotifications();
const { t } = useI18n();

const publicKey = ref<string>();
onMounted(async () => {
  publicKey.value = await apiClient.getSignaturePublicKey();
});

const extensions = ref<ExtensionSettings>({
  config_extension_endpoint: repo.value.config_extension_endpoint,
  config_extension_exclusive: repo.value.config_extension_exclusive,
  config_extension_netrc: repo.value.config_extension_netrc,
  registry_extension_endpoint: repo.value.registry_extension_endpoint,
  registry_extension_netrc: repo.value.registry_extension_netrc,
  secret_extension_endpoint: repo.value.secret_extension_endpoint,
  secret_extension_netrc: repo.value.secret_extension_netrc,
});

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  await apiClient.updateRepo(repo.value.id, extensions.value);
  notifications.notify({ title: t('extensions_configuration_saved'), type: 'success' });
});
</script>

<style src="./repo-settings.css" scoped></style>
