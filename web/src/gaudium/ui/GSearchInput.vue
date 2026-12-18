<template>
  <label class="g-search">
    <svg class="g-search__icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
    <input
      type="search"
      class="g-search__input"
      :value="modelValue"
      :aria-label="label"
      :placeholder="placeholder ?? label"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      @keydown.esc="clear"
    />
  </label>
</template>

<script lang="ts" setup>
const { modelValue } = defineProps<{
  modelValue: string;
  label: string;
  placeholder?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

// Esc empties a filled search; on an empty one it is left to the page (closing a dialog, say).
function clear(event: KeyboardEvent) {
  if (modelValue === '') return;
  event.stopPropagation();
  emit('update:modelValue', '');
}
</script>

<style scoped>
.g-search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 280px;
  max-width: 100%;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--g-border);
  border-radius: 9px;
  background: var(--g-surface);
  color: var(--g-text-3);
}

.g-search:focus-within {
  border-color: var(--g-accent);
  box-shadow: 0 0 0 3px var(--g-accent-soft);
}

.g-search__icon {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
  stroke-linecap: round;
}

.g-search__input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--g-text);
  font-size: 13px;
}
</style>
