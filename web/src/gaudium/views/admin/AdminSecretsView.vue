<template>
  <SecretManager
    scope="global"
    :description="$t('admin.settings.secrets.desc')"
    :warning="$t('admin.settings.secrets.warning')"
  />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { useWPTitle } from '~/compositions/useWPTitle';

import SecretManager from '../../features/secrets/SecretManager.vue';

// The global secrets (upstream AdminSecrets.vue), with the warning that every user can use them.
const { t } = useI18n();

useWPTitle(computed(() => [t('secrets.secrets'), t('admin.settings.settings')]));
</script>
