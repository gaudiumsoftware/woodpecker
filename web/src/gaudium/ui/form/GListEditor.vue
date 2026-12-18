<template>
  <div class="g-list">
    <div v-for="(item, index) in modelValue" :key="item" class="g-list__row">
      <input :id="`${baseId}-${index}`" class="g-input g-input--mono" :value="item" :aria-label="label" readonly />
      <GIconButton icon="trash" danger :label="`${$t('delete')}: ${item}`" @click="deleteItem(item)" />
    </div>
    <div class="g-list__row">
      <input
        :id="baseId"
        v-model="newItem"
        class="g-input g-input--mono"
        :placeholder="placeholder"
        :aria-label="label"
        @keydown.enter.prevent="addNewItem"
      />
      <GIconButton icon="plus" :label="$t('add')" @click="addNewItem" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, useId } from 'vue';

import GIconButton from '../GIconButton.vue';

// Same rules as the upstream ListEditor: entries are trimmed, and a blank or repeated entry stays
// in the input instead of being added.
const props = withDefaults(
  defineProps<{
    modelValue?: string[];
    label: string;
    id?: string;
    placeholder?: string;
  }>(),
  { modelValue: () => [], id: undefined, placeholder: undefined },
);

const emit = defineEmits<{
  'update:modelValue': [value: string[]];
}>();

const generatedId = useId();
const baseId = props.id ?? generatedId;
const newItem = ref('');

function addNewItem() {
  const item = newItem.value.trim();
  if (!item || props.modelValue.includes(item)) return;
  emit('update:modelValue', [...props.modelValue, item]);
  newItem.value = '';
}

function deleteItem(item: string) {
  emit(
    'update:modelValue',
    props.modelValue.filter((i) => i !== item),
  );
}

// Lets a form commit text the user typed but never confirmed, so saving does not drop it.
defineExpose({ commitPendingItem: addNewItem });
</script>

<style scoped src="./input.css"></style>

<style scoped>
.g-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.g-list__row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.g-list__row .g-input {
  flex: 1;
  min-width: 0;
}
</style>
