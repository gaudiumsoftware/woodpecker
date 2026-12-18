<template>
  <select
    :id="control.id.value"
    class="g-input g-select"
    :value="modelValue"
    :disabled="disabled"
    :aria-describedby="control.describedBy.value"
    :aria-invalid="control.invalid.value ? 'true' : undefined"
    @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
  >
    <option v-if="placeholder" value="" disabled hidden>{{ placeholder }}</option>
    <option v-for="option in options" :key="option.value" :value="option.value">{{ option.text }}</option>
  </select>
</template>

<script lang="ts" setup>
import type { SelectOption } from '~/components/form/form.types';

import { useFieldControl } from './field-context';

const { id = undefined } = defineProps<{
  modelValue: string;
  options: SelectOption[];
  id?: string;
  placeholder?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const control = useFieldControl(() => id);
</script>

<style scoped src="./input.css"></style>

<style scoped>
.g-select {
  appearance: none;
  padding-right: 30px;
  background-image:
    linear-gradient(45deg, transparent 50%, var(--g-text-3) 50%),
    linear-gradient(135deg, var(--g-text-3) 50%, transparent 50%);
  background-position:
    calc(100% - 16px) 16px,
    calc(100% - 11px) 16px;
  background-size: 5px 5px;
  background-repeat: no-repeat;
}
</style>
