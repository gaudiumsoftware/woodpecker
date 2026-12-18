<template>
  <ul class="g-ftree" :class="{ 'g-ftree--nested': depth > 0 }">
    <li v-for="node in nodes" :key="node.path" :data-path="node.path">
      <template v-if="node.isDirectory">
        <button
          type="button"
          class="g-ftree__row g-ftree__dir"
          :aria-expanded="!closed.has(node.path)"
          @click="toggle(node.path)"
        >
          <Icon
            name="chevron-right"
            class="g-ftree__chevron"
            :class="{ 'g-ftree__chevron--open': !closed.has(node.path) }"
          />
          <Icon :name="closed.has(node.path) ? 'folder' : 'folder-open'" class="g-ftree__icon" />
          <span class="g-ftree__name g-ftree__name--dir">{{ node.name }}</span>
          <span class="g-ftree__count" data-tree="count" :title="$t('gaudium.pipeline.files.count', node.files)">
            {{ node.files }}
          </span>
        </button>
        <ChangedFileTree v-if="!closed.has(node.path)" :nodes="node.children" :depth="depth + 1" />
      </template>
      <div v-else class="g-ftree__row g-ftree__file">
        <Icon name="file" class="g-ftree__icon" />
        <span class="g-ftree__name" :title="node.path">{{ node.name }}</span>
      </div>
    </li>
  </ul>
</template>

<script lang="ts" setup>
import { ref } from 'vue';

import Icon from '~/components/atomic/Icon.vue';

import type { FileNode } from '../../lib/file-tree';

// One level of the changed files tree: folders open by default, toggled by click or keyboard,
// with the number of files under them.
const { depth = 0 } = defineProps<{
  nodes: FileNode[];
  depth?: number;
}>();

const closed = ref(new Set<string>());

function toggle(path: string) {
  const next = new Set(closed.value);
  if (next.has(path)) next.delete(path);
  else next.add(path);
  closed.value = next;
}
</script>

<style scoped>
.g-ftree {
  margin: 0;
  padding: 0;
  list-style: none;
}

.g-ftree--nested {
  margin-left: 15px;
  padding-left: 10px;
  border-left: 1px solid var(--g-border);
}

.g-ftree__row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  padding: 4px 8px;
  border: 0;
  border-radius: var(--g-radius-sm);
  background: none;
  color: var(--g-text);
  font: inherit;
  text-align: left;
}

.g-ftree__dir {
  cursor: pointer;
}

.g-ftree__dir:hover {
  background: var(--g-hover);
}

.g-ftree__dir:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-ftree__chevron {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  color: var(--g-text-2);
  transition: transform 0.15s var(--g-ease);
}

.g-ftree__chevron--open {
  transform: rotate(90deg);
}

.g-ftree__file {
  padding-left: 30px;
}

.g-ftree__icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  color: var(--g-text-2);
}

.g-ftree__name {
  min-width: 0;
  overflow: hidden;
  font-family: var(--font-mono), monospace;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-ftree__name--dir {
  font-weight: 600;
}

.g-ftree__count {
  margin-left: auto;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--g-surface-2);
  color: var(--g-text-2);
  font-size: 12px;
  line-height: 18px;
}
</style>
