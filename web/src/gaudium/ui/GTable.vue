<template>
  <div class="g-table">
    <div class="g-table__scroll">
      <table class="g-table__table">
        <thead>
          <tr>
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :class="{ 'g-table__right': column.align === 'right' }"
              :style="column.width ? { width: column.width } : undefined"
            >
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, index) in rows"
            :key="rowKey(row, index)"
            :class="{ 'g-table__row--click': clickable }"
            :tabindex="clickable ? 0 : undefined"
            @click="clickable && emit('rowClick', row)"
            @keydown.enter="clickable && emit('rowClick', row)"
          >
            <td v-for="column in columns" :key="column.key" :class="{ 'g-table__right': column.align === 'right' }">
              <slot :name="`cell-${column.key}`" :row="row">{{ cell(row, column.key) }}</slot>
            </td>
          </tr>
          <tr v-if="rows.length === 0 && !loading">
            <td :colspan="columns.length" class="g-table__empty">
              <slot name="empty" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="loading" class="g-table__more" role="status">{{ $t('gaudium.ui.loading') }}</div>
    <div v-if="hasMore" ref="sentinel" class="g-table__sentinel" aria-hidden="true" />
  </div>
</template>

<script lang="ts" setup generic="T">
import { useIntersectionObserver } from '@vueuse/core';
import { useTemplateRef } from 'vue';

import type { TableColumn } from './types';

const {
  rows,
  hasMore = false,
  loading = false,
  rowKey = (_row: T, index: number) => index,
} = defineProps<{
  columns: TableColumn[];
  rows: T[];
  rowKey?: (row: T, index: number) => string | number;
  clickable?: boolean;
  hasMore?: boolean;
  loading?: boolean;
}>();

const emit = defineEmits<{
  rowClick: [row: T];
  loadMore: [];
}>();

function cell(row: T, key: string): unknown {
  return (row as Record<string, unknown>)[key];
}

// When the end of the list scrolls into view, the screen loads the next page (like the upstream
// lists with usePagination).
const sentinel = useTemplateRef<HTMLElement>('sentinel');
useIntersectionObserver(sentinel, (entries) => {
  if (entries.some((entry) => entry.isIntersecting) && hasMore && !loading && rows.length > 0) {
    emit('loadMore');
  }
});
</script>

<style scoped>
.g-table__scroll {
  overflow-x: auto;
}

.g-table__table {
  width: 100%;
  border-collapse: collapse;
}

.g-table__table th {
  padding: 10px 16px;
  border-bottom: 1px solid var(--g-border);
  color: var(--g-text-3);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.g-table__table td {
  padding: 10px 16px;
  border-bottom: 1px solid var(--g-border);
  font-size: 13.5px;
  vertical-align: middle;
}

.g-table__table tbody tr:last-child td {
  border-bottom: 0;
}

.g-table__table tbody tr:hover td {
  background: var(--g-hover);
}

.g-table__row--click {
  cursor: pointer;
}

.g-table__row--click:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-table__table .g-table__right {
  text-align: right;
  white-space: nowrap;
}

.g-table__table tbody tr:hover td.g-table__empty {
  background: none;
}

.g-table__more {
  padding: 12px;
  color: var(--g-text-3);
  font-size: 13px;
  text-align: center;
}

.g-table__sentinel {
  height: 1px;
}
</style>
