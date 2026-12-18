<template>
  <label class="g-check" :class="{ 'g-check--disabled': disabled }">
    <input
      :id="inputId"
      type="checkbox"
      class="g-check__input"
      :checked="modelValue"
      :disabled="disabled"
      :aria-describedby="description ? descriptionId : undefined"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span class="g-check__box" aria-hidden="true">
      <svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7" /></svg>
    </span>
    <span>
      <span class="g-check__label">{{ label }}</span>
      <span v-if="description" :id="descriptionId" class="g-check__desc">{{ description }}</span>
    </span>
  </label>
</template>

<script lang="ts" setup>
import { useId } from 'vue';

const { id = undefined } = defineProps<{
  modelValue: boolean;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

// Own id, not the one of a surrounding GField: a field may hold several checkboxes.
const generatedId = useId();
const inputId = id ?? generatedId;
const descriptionId = `${inputId}-desc`;
</script>

<style scoped>
.g-check {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  line-height: 20px;
  cursor: pointer;
}

.g-check--disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.g-check__input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.g-check__box {
  display: grid;
  flex: 0 0 18px;
  place-items: center;
  height: 18px;
  margin-top: 1px;
  border: 1.5px solid var(--g-border-2);
  border-radius: 5px;
  background: var(--g-surface);
  color: transparent;
  transition:
    background-color 0.12s,
    border-color 0.12s;
}

.g-check__box svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.g-check__input:checked + .g-check__box {
  border-color: var(--g-primary);
  background: var(--g-primary);
  color: var(--g-on-primary);
}

.g-check__input:focus-visible + .g-check__box {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-check__label {
  display: block;
  color: var(--g-text);
  font-weight: 500;
}

.g-check__desc {
  display: block;
  color: var(--g-text-3);
  font-size: 13px;
  line-height: 19px;
}
</style>
