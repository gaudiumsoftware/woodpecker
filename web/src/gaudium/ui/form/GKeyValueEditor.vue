<template>
  <div class="g-kv">
    <div v-for="(item, index) in displayItems" :key="index" class="g-kv__row">
      <input
        :id="`${baseId}-key-${index}`"
        class="g-input g-input--mono"
        :value="item.key"
        :placeholder="keyPlaceholder"
        :aria-label="keyLabel ?? $t('gaudium.ui.key')"
        :aria-invalid="problem(index) ? 'true' : undefined"
        :aria-describedby="problem(index) ? `${baseId}-error-${index}` : undefined"
        @input="updateItem(index, 'key', ($event.target as HTMLInputElement).value)"
      />
      <input
        :id="`${baseId}-value-${index}`"
        class="g-input g-input--mono"
        :value="item.value"
        :placeholder="valuePlaceholder"
        :aria-label="valueLabel ?? $t('gaudium.ui.value')"
        @input="updateItem(index, 'value', ($event.target as HTMLInputElement).value)"
      />
      <GIconButton
        v-if="index !== displayItems.length - 1"
        icon="close"
        danger
        :label="deleteTitle ?? $t('delete')"
        @click="deleteItem(index)"
      />
      <span v-else class="g-kv__spacer" />
      <p v-if="problem(index)" :id="`${baseId}-error-${index}`" class="g-kv__error">
        {{ problem(index) === 'duplicate' ? $t('gaudium.ui.duplicate_key') : $t('gaudium.ui.empty_key') }}
      </p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, useId } from 'vue';

import GIconButton from '../GIconButton.vue';

// Same rules as the upstream KeyValueEditor: a last empty row is always there for the next
// entry; an empty key (other than in that row) or a repeated key makes the editor invalid and is
// left out of the emitted object.
const props = defineProps<{
  modelValue: Record<string, string>;
  id?: string;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  keyLabel?: string;
  valueLabel?: string;
  deleteTitle?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, string>];
  'update:isValid': [value: boolean];
}>();

const generatedId = useId();
const baseId = props.id ?? generatedId;

const items = ref(Object.entries(props.modelValue).map(([key, value]) => ({ key, value })));

const displayItems = computed(() => {
  if (items.value.length === 0 || items.value.at(-1)?.key !== '') {
    return [...items.value, { key: '', value: '' }];
  }
  return items.value;
});

function isDuplicateKey(key: string, index: number): boolean {
  return items.value.some((item, i) => item.key === key && i !== index && key !== '');
}

function problem(index: number): 'duplicate' | 'empty' | undefined {
  const item = displayItems.value[index];
  if (isDuplicateKey(item.key, index)) return 'duplicate';
  if (item.key === '' && index !== displayItems.value.length - 1) return 'empty';
  return undefined;
}

function publish() {
  emit(
    'update:modelValue',
    Object.fromEntries(
      items.value.filter((item, i) => item.key !== '' && !isDuplicateKey(item.key, i)).map((i) => [i.key, i.value]),
    ),
  );
  emit(
    'update:isValid',
    items.value.every((item, i) => !isDuplicateKey(item.key, i) && (item.key !== '' || i === items.value.length - 1)),
  );
}

function updateItem(index: number, field: 'key' | 'value', value: string) {
  const next = items.value.map((item) => ({ ...item }));
  if (index === next.length) next.push({ key: '', value: '' });
  next[index][field] = value;
  items.value = next;
  publish();
}

function deleteItem(index: number) {
  items.value = items.value.filter((_, i) => i !== index);
  publish();
}
</script>

<style scoped src="./input.css"></style>

<style scoped>
.g-kv {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.g-kv__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.g-kv__row .g-input {
  flex: 1;
  min-width: 0;
}

.g-kv__spacer {
  flex: 0 0 32px;
}

.g-kv__error {
  flex-basis: 100%;
  margin: 0;
  color: var(--g-bad-text);
  font-size: 13px;
}
</style>
