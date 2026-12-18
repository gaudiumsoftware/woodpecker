<template>
  <label class="g-switch" :class="{ 'g-switch--disabled': disabled }">
    <input
      :id="inputId"
      type="checkbox"
      role="switch"
      class="g-switch__input"
      :checked="modelValue"
      :aria-checked="modelValue ? 'true' : 'false'"
      :disabled="disabled"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span class="g-switch__track" aria-hidden="true"><span class="g-switch__knob" /></span>
    <span class="g-switch__label">{{ label }}</span>
  </label>
</template>

<script lang="ts" setup>
import { useId } from 'vue';

const { id = undefined } = defineProps<{
  modelValue: boolean;
  label: string;
  disabled?: boolean;
  id?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

// Own id, not the one of a surrounding GField: a field may hold several checkboxes.
const generatedId = useId();
const inputId = id ?? generatedId;
</script>

<style scoped>
.g-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}

.g-switch--disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.g-switch__input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.g-switch__track {
  position: relative;
  flex: 0 0 auto;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  background: var(--g-border-2);
  transition: background-color 0.15s;
}

.g-switch__knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--g-surface);
  box-shadow: var(--g-shadow-sm);
  transition: transform 0.15s var(--g-ease);
}

.g-switch__input:checked + .g-switch__track {
  background: var(--g-primary);
}

.g-switch__input:checked + .g-switch__track .g-switch__knob {
  transform: translateX(14px);
}

.g-switch__input:focus-visible + .g-switch__track {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-switch__label {
  color: var(--g-text);
  font-weight: 500;
}

@media (prefers-reduced-motion: reduce) {
  .g-switch__track,
  .g-switch__knob {
    transition: none;
  }
}
</style>
