<template>
  <InputField :label="$t('gaudium.pipeline.page')">
    <Checkbox
      v-model="classicPipelinePage"
      :label="$t('gaudium.pipeline.classic_page')"
      :description="$t('gaudium.pipeline.classic_page_desc')"
    />
  </InputField>
</template>

<script lang="ts" setup>
import Checkbox from '~/components/form/Checkbox.vue';
import InputField from '~/components/form/InputField.vue';

import { useGaudiumPrefs } from '../prefs';

// The switch lives in the browser, like the other account preferences of the web UI.
const { classicPipelinePage } = useGaudiumPrefs();
</script>
