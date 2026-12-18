<template>
  <span class="g-number">
    <input
      :id="control.id.value"
      class="g-input g-input--mono"
      type="number"
      :value="modelValue"
      :min="min"
      :max="max"
      :step="step"
      :placeholder="placeholder"
      :disabled="disabled"
      :aria-describedby="control.describedBy.value"
      :aria-invalid="control.invalid.value ? 'true' : undefined"
      @input="onInput"
    />
    <span v-if="suffix" class="g-number__suffix">{{ suffix }}</span>
  </span>
</template>

<script lang="ts" setup>
import { useFieldControl } from './field-context';

const { id = undefined } = defineProps<{
  modelValue: number;
  id?: string;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  suffix?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: number];
}>();

const control = useFieldControl(() => id);

// A cleared or half-typed field ("-", "1e") is not a number yet: the model keeps its last value.
function onInput(event: Event) {
  const value = Number.parseFloat((event.target as HTMLInputElement).value);
  if (!Number.isNaN(value)) emit('update:modelValue', value);
}
</script>

<style scoped src="./input.css"></style>

<style scoped>
.g-number {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--g-text-2);
}

.g-number .g-input {
  max-width: 160px;
}
</style>
