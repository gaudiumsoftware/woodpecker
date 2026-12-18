import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import type { Component } from 'vue';

import GTable from './GTable.vue';
import { testI18n } from './test-i18n';
import type { TableColumn } from './types';

// jsdom has no IntersectionObserver: this one lets a test scroll the end of the list into view.
class FakeObserver {
  static last: FakeObserver | undefined;
  constructor(public callback: IntersectionObserverCallback) {
    FakeObserver.last = this;
  }

  observe() {}
  unobserve() {}
  disconnect() {}
  reach(isIntersecting = true) {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

interface Row {
  id: number;
  name: string;
  runs: number;
}

const columns: TableColumn[] = [
  { key: 'name', label: 'Name' },
  { key: 'runs', label: 'Runs', align: 'right' },
];
const rows: Row[] = [
  { id: 1, name: 'acme/app', runs: 10 },
  { id: 2, name: 'acme/api', runs: 3 },
];

// The generic component, mounted with loosely typed props and slots like the other kit tests.
const Table = GTable as unknown as Component;

function mountTable(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) {
  return mount(Table, {
    props: { columns, rows, rowKey: (row: Row) => row.id, ...props },
    slots,
    global: { plugins: [testI18n] },
    attachTo: document.body,
  });
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  FakeObserver.last = undefined;
  vi.stubGlobal('IntersectionObserver', FakeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('gTable', () => {
  it('shows the column headers and one row per item', () => {
    const wrapper = mountTable();

    expect(wrapper.findAll('th').map((th) => th.text())).toEqual(['Name', 'Runs']);
    expect(wrapper.findAll('th')[1].classes()).toContain('g-table__right');
    expect(wrapper.findAll('tbody tr').map((tr) => tr.findAll('td').map((td) => td.text()))).toEqual([
      ['acme/app', '10'],
      ['acme/api', '3'],
    ]);
  });

  it('renders a cell through its slot', () => {
    const wrapper = mountTable({}, { 'cell-name': ({ row }: { row: Row }) => h('b', `repo ${row.name}`) });

    expect(wrapper.findAll('tbody b').map((b) => b.text())).toEqual(['repo acme/app', 'repo acme/api']);
  });

  it('emits the row when a clickable row is clicked or opened with Enter', async () => {
    const wrapper = mountTable({ clickable: true });
    const [first, second] = wrapper.findAll('tbody tr');

    await first.trigger('click');
    await second.trigger('keydown', { key: 'Enter' });

    expect(first.attributes('tabindex')).toBe('0');
    expect(wrapper.emitted('rowClick')).toEqual([[rows[0]], [rows[1]]]);
  });

  it('does not emit row clicks when rows are not clickable', async () => {
    const wrapper = mountTable();

    await wrapper.find('tbody tr').trigger('click');

    expect(wrapper.find('tbody tr').attributes('tabindex')).toBeUndefined();
    expect(wrapper.emitted('rowClick')).toBeUndefined();
  });

  it('shows the empty state when there are no rows', () => {
    const wrapper = mountTable({ rows: [] }, { empty: '<p>No repositories</p>' });

    expect(wrapper.find('td.g-table__empty').attributes('colspan')).toBe('2');
    expect(wrapper.find('td.g-table__empty').text()).toBe('No repositories');
  });

  it('shows loading instead of the empty state while the first page loads', () => {
    const wrapper = mountTable({ rows: [], loading: true }, { empty: '<p>No repositories</p>' });

    expect(wrapper.find('td.g-table__empty').exists()).toBe(false);
    expect(wrapper.find('[role="status"]').text()).toBe('Loading…');
  });

  it('asks for more when the end of the list is reached and there is more', async () => {
    const wrapper = mountTable({ hasMore: true });
    await flushPromises();

    FakeObserver.last?.reach(false);
    expect(wrapper.emitted('loadMore')).toBeUndefined();

    FakeObserver.last?.reach();
    expect(wrapper.emitted('loadMore')).toHaveLength(1);
  });

  it('does not ask for more while a page is loading', async () => {
    const wrapper = mountTable({ hasMore: true, loading: true });
    await flushPromises();

    FakeObserver.last?.reach();

    expect(wrapper.emitted('loadMore')).toBeUndefined();
  });

  it('does not watch the end of the list when there is nothing more', async () => {
    const wrapper = mountTable({ hasMore: false });
    await flushPromises();

    expect(wrapper.find('.g-table__sentinel').exists()).toBe(false);
    FakeObserver.last?.reach();
    expect(wrapper.emitted('loadMore')).toBeUndefined();
  });
});
