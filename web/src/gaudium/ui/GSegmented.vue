<template>
  <div class="g-seg" role="group" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="g-seg__option"
      :aria-pressed="option.value === modelValue ? 'true' : 'false'"
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
      <em v-if="option.count !== undefined" class="g-seg__count">{{ option.count }}</em>
    </button>
  </div>
</template>

<script lang="ts" setup>
import type { SegmentOption } from './types';

defineProps<{
  options: SegmentOption[];
  modelValue: string;
  label: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();
</script>

<style scoped>
.g-seg {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.g-seg__option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--g-border);
  border-radius: 999px;
  background: var(--g-surface);
  color: var(--g-text-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.g-seg__option:hover {
  background: var(--g-hover);
}

.g-seg__option:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-seg__option[aria-pressed='true'] {
  border-color: var(--g-text);
  background: var(--g-text);
  color: var(--g-surface);
}

.g-seg__count {
  color: var(--g-text-3);
  font:
    500 11px var(--font-mono),
    monospace;
  font-style: normal;
}

.g-seg__option[aria-pressed='true'] .g-seg__count {
  color: var(--g-surface);
  opacity: 0.7;
}
</style>
