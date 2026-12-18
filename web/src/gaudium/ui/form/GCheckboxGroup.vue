<template>
  <fieldset class="g-cgroup">
    <legend class="g-cgroup__legend">
      <span class="g-cgroup__label">{{ label }}</span>
      <DocsLink v-if="docsUrl" :topic="label" :url="docsUrl" class="g-cgroup__docs" />
    </legend>
    <p v-if="help" class="g-cgroup__help">{{ help }}</p>
    <slot name="before" />
    <div class="g-cgroup__grid" :class="{ 'g-cgroup__grid--wide': wide }">
      <GCheckbox
        v-for="option in options"
        :key="option.value"
        :model-value="modelValue.includes(option.value)"
        :label="option.text"
        :description="option.description"
        :disabled="isDisabled(option)"
        :data-option="option.value"
        @update:model-value="toggle(option.value, $event)"
      />
    </div>
  </fieldset>
</template>

<script lang="ts" setup>
import DocsLink from '~/components/atomic/DocsLink.vue';
import type { CheckboxOption } from '~/components/form/form.types';

import GCheckbox from './GCheckbox.vue';

// A labelled group of checkboxes whose model is the list of checked values, in the order of the
// options (the upstream CheckboxesField). `disabled` may lock single options.
const {
  modelValue,
  options,
  disabled = undefined,
} = defineProps<{
  modelValue: string[];
  options: CheckboxOption[];
  label: string;
  help?: string;
  docsUrl?: string;
  disabled?: (option: CheckboxOption) => boolean;
  // Three columns instead of two on wide screens, for long lists.
  wide?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string[]];
}>();

function isDisabled(option: CheckboxOption): boolean {
  return disabled?.(option) ?? false;
}

function toggle(value: string, checked: boolean) {
  const next = new Set(modelValue);
  if (checked) next.add(value);
  else next.delete(value);
  emit(
    'update:modelValue',
    options.map((o) => o.value).filter((v) => next.has(v)),
  );
}
</script>

<style scoped>
.g-cgroup {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.g-cgroup__legend {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  padding: 0;
  float: left;
  width: 100%;
}

.g-cgroup__label {
  color: var(--g-text);
  font-weight: 500;
}

.g-cgroup__help {
  clear: both;
  margin: 0;
  color: var(--g-text-3);
  font-size: 13px;
  line-height: 19px;
}

.g-cgroup__grid {
  display: grid;
  clear: both;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 20px;
  padding-top: 4px;
}

@media (min-width: 900px) {
  .g-cgroup__grid--wide {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 520px) {
  .g-cgroup__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
