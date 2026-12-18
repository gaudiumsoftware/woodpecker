<template>
  <textarea
    v-if="lines > 1"
    :id="control.id.value"
    class="g-input"
    :class="{ 'g-input--mono': mono }"
    :value="modelValue"
    :rows="lines"
    :placeholder="placeholder"
    :disabled="disabled"
    :readonly="readonly"
    :aria-describedby="control.describedBy.value"
    :aria-invalid="control.invalid.value ? 'true' : undefined"
    @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
  />
  <input
    v-else
    :id="control.id.value"
    class="g-input"
    :class="{ 'g-input--mono': mono }"
    :type="type"
    :value="modelValue"
    :placeholder="placeholder"
    :disabled="disabled"
    :readonly="readonly"
    :aria-describedby="control.describedBy.value"
    :aria-invalid="control.invalid.value ? 'true' : undefined"
    @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
  />
</template>

<script lang="ts" setup>
import { useFieldControl } from './field-context';

const {
  id = undefined,
  type = 'text',
  lines = 1,
} = defineProps<{
  modelValue: string;
  id?: string;
  type?: 'text' | 'password' | 'email' | 'url';
  lines?: number;
  placeholder?: string;
  disabled?: boolean;
  readonly?: boolean;
  mono?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const control = useFieldControl(() => id);
</script>

<style scoped src="./input.css"></style>
