<template>
  <SecretManager scope="org" :org-id="org.id" :description="$t('org.settings.secrets.desc')" />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import SecretManager from '../../features/secrets/SecretManager.vue';

// The organization secrets (upstream OrgSecrets.vue): only the organization's own.
const org = requiredInject('org');
const { t } = useI18n();

useWPTitle(computed(() => [t('secrets.secrets'), org.value.name]));
</script>
