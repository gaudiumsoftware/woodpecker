<template>
  <div class="g-field">
    <div class="g-field__head">
      <label class="g-field__label" :for="fieldId">{{ label }}</label>
      <DocsLink v-if="docsUrl" :topic="label" :url="docsUrl" class="g-field__docs" />
      <slot name="label-actions" />
    </div>
    <p v-if="help" :id="helpId" class="g-field__help">{{ help }}</p>
    <slot :id="fieldId" />
    <p v-if="error" :id="errorId" class="g-field__error">{{ error }}</p>
  </div>
</template>

<script lang="ts" setup>
import { computed, provide, useId } from 'vue';

import DocsLink from '~/components/atomic/DocsLink.vue';

import { FIELD_CONTEXT } from './field-context';

const {
  id = undefined,
  help = undefined,
  error = undefined,
} = defineProps<{
  label: string;
  help?: string;
  error?: string;
  docsUrl?: string;
  id?: string;
}>();

const generated = useId();
const fieldId = id ?? generated;
const helpId = `${fieldId}-help`;
const errorId = `${fieldId}-error`;

provide(FIELD_CONTEXT, {
  id: fieldId,
  describedBy: computed(() => [help ? helpId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined),
  invalid: computed(() => Boolean(error)),
});
</script>

<style scoped>
.g-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.g-field__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.g-field__label {
  color: var(--g-text);
  font-weight: 500;
}

.g-field__help {
  margin: 0;
  color: var(--g-text-3);
  font-size: 13px;
  line-height: 19px;
}

.g-field__error {
  margin: 0;
  color: var(--g-bad-text);
  font-size: 13px;
  line-height: 19px;
}
</style>
