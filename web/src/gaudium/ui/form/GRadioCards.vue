<template>
  <div
    ref="group"
    class="g-radios"
    role="radiogroup"
    :aria-label="label"
    :aria-disabled="disabled ? 'true' : undefined"
  >
    <label
      v-for="(option, index) in options"
      :key="option.value"
      class="g-radios__card"
      :class="{ 'g-radios__card--on': option.value === modelValue, 'g-radios__card--disabled': disabled }"
    >
      <input
        type="radio"
        class="g-radios__input"
        :name="name"
        :value="option.value"
        :checked="option.value === modelValue"
        :disabled="disabled"
        :aria-describedby="option.description ? `${name}-${index}-desc` : undefined"
        @change="emit('update:modelValue', option.value)"
        @keydown="onKeydown($event, index)"
      />
      <span>
        <span class="g-radios__label">{{ option.text }}</span>
        <span v-if="option.description" :id="`${name}-${index}-desc`" class="g-radios__desc">{{
          option.description
        }}</span>
      </span>
    </label>
  </div>
</template>

<script lang="ts" setup>
import { nextTick, useId, useTemplateRef } from 'vue';

import type { RadioOption } from '~/components/form/form.types';

const { options } = defineProps<{
  modelValue: string;
  options: RadioOption[];
  label: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const name = useId();
const group = useTemplateRef<HTMLElement>('group');

// Arrow keys pick the previous/next card, wrapping at the ends, as in a native radio group.
async function onKeydown(event: KeyboardEvent, index: number) {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  if (step === undefined) return;
  event.preventDefault();
  const next = (index + step + options.length) % options.length;
  emit('update:modelValue', options[next].value);
  await nextTick();
  group.value?.querySelectorAll<HTMLInputElement>('input')[next]?.focus();
}
</script>

<style scoped>
.g-radios {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.g-radios__card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--g-border);
  border-radius: 10px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background-color 0.15s;
}

.g-radios__card:hover {
  background: var(--g-hover);
}

.g-radios__card--on {
  border-color: var(--g-accent);
  background: var(--g-accent-soft);
}

.g-radios__card--disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.g-radios__card:focus-within {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-radios__input {
  margin: 3px 0 0;
  accent-color: var(--g-accent);
}

.g-radios__label {
  display: block;
  color: var(--g-text);
  font-weight: 500;
}

.g-radios__desc {
  display: block;
  color: var(--g-text-3);
  font-size: 13px;
  line-height: 19px;
}
</style>
