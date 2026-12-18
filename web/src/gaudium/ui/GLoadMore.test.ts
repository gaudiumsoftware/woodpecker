import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GLoadMore from './GLoadMore.vue';
import { testI18n } from './test-i18n';

// jsdom has no IntersectionObserver: this one lets a test scroll the end of the list into view.
class FakeObserver {
  static last: FakeObserver | undefined;
  constructor(public callback: IntersectionObserverCallback) {
    FakeObserver.last = this;
  }

  observe() {}
  unobserve() {}
  disconnect() {}
  reach() {
    this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

function mountMore(props: { hasMore: boolean; loading?: boolean; auto?: boolean; label?: string }) {
  return mount(GLoadMore, { props, global: { plugins: [testI18n] } });
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  FakeObserver.last = undefined;
  vi.stubGlobal('IntersectionObserver', FakeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('gLoadMore', () => {
  it('asks for the next page from the button', async () => {
    const wrapper = mountMore({ hasMore: true });

    expect(wrapper.find('button').text()).toBe('Load more');
    await wrapper.find('button').trigger('click');

    expect(wrapper.emitted('more')).toHaveLength(1);
  });

  it('asks for the next page when the end of the list scrolls into view', async () => {
    const wrapper = mountMore({ hasMore: true });
    await flushPromises();

    FakeObserver.last?.reach();

    expect(wrapper.emitted('more')).toHaveLength(1);
  });

  it('does not load by scrolling when `auto` is off', async () => {
    const wrapper = mountMore({ hasMore: true, auto: false });
    await flushPromises();

    expect(wrapper.find('.g-more__sentinel').exists()).toBe(false);
    FakeObserver.last?.reach();
    expect(wrapper.emitted('more')).toBeUndefined();
  });

  it('shows a spinner instead of the button while loading', () => {
    const wrapper = mountMore({ hasMore: true, loading: true });

    expect(wrapper.find('[role="status"]').text()).toBe('Loading…');
    expect(wrapper.find('button').exists()).toBe(false);
  });

  it('renders nothing on the last page', () => {
    const wrapper = mountMore({ hasMore: false, label: 'More' });

    expect(wrapper.html()).toBe('<!--v-if-->');
  });
});
