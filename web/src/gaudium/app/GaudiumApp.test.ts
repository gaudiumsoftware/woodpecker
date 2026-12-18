import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createI18n } from 'vue-i18n';
import { createMemoryHistory, createRouter } from 'vue-router';

import upstreamEn from '~/assets/locales/en.json';
import type { ApiError } from '~/lib/api/client';

import gaudiumEn from '../locales/en.json';
import GaudiumApp from './GaudiumApp.vue';

// The error handler the app installs on the API client, and the toasts it shows.
let errorHandler: ((err: ApiError) => void) | undefined;
const notify = vi.fn();
vi.mock('~/compositions/useApiClient', () => ({
  default: () => ({
    setErrorHandler: (handler: (err: ApiError) => void) => {
      errorHandler = handler;
    },
  }),
}));
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify, notifyError: vi.fn() }) }));

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: { template: '<p class="page">login page</p>' },
      meta: { layout: 'blank' },
    },
    { path: '/repos', name: 'repos', component: { template: '<p class="page">repos page</p>' } },
  ],
});

function i18nWith(locale: string) {
  return createI18n({
    legacy: false,
    locale,
    fallbackLocale: 'en',
    messages: { en: { ...upstreamEn, ...gaudiumEn }, pt: {} },
  });
}

async function mountApp(path: string, i18n = i18nWith('en')) {
  await router.push(path);
  const wrapper = mount(GaudiumApp, {
    global: {
      plugins: [router, i18n],
      stubs: {
        TopBar: { template: '<header class="top-bar" />' },
        FeedPanel: { template: '<aside class="feed" />' },
        notifications: true,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  errorHandler = undefined;
  notify.mockClear();
});

describe('gaudiumApp', () => {
  it('renders the page inside the top bar, the scroll area and the feed', async () => {
    const wrapper = await mountApp('/repos');

    expect(wrapper.find('header.top-bar').exists()).toBe(true);
    expect(wrapper.get('#scroll-component .page').text()).toBe('repos page');
    expect(wrapper.find('aside.feed').exists()).toBe(true);
    expect(wrapper.findComponent({ name: 'notifications' }).exists()).toBe(true);
  });

  it('a route with the blank layout renders without the top bar and the feed', async () => {
    const wrapper = await mountApp('/login');

    expect(wrapper.get('.page').text()).toBe('login page');
    expect(wrapper.find('header.top-bar').exists()).toBe(false);
    expect(wrapper.find('aside.feed').exists()).toBe(false);
    expect(wrapper.find('#scroll-component').exists()).toBe(false);
    expect(wrapper.findComponent({ name: 'notifications' }).exists()).toBe(true);
  });

  it('an API 404 shows the upstream "not found" toast', async () => {
    await mountApp('/repos');
    errorHandler!({ status: 404, message: 'ignored' });

    expect(notify).toHaveBeenCalledWith({ title: 'Server could not find requested object', type: 'error' });
  });

  it('another API error shows its message', async () => {
    await mountApp('/repos');
    errorHandler!({ status: 500, message: 'database is locked' });

    expect(notify).toHaveBeenCalledWith({ title: 'database is locked', type: 'error' });
  });

  it('an API error without a message shows the upstream unknown error', async () => {
    await mountApp('/repos');
    errorHandler!({ status: 500, message: '' });

    expect(notify).toHaveBeenCalledWith({ title: 'An unknown error occurred', type: 'error' });
  });

  it('the lang attribute follows the language', async () => {
    const i18n = i18nWith('en');
    await mountApp('/repos', i18n);
    expect(document.documentElement.getAttribute('lang')).toBe('en');

    i18n.global.locale.value = 'pt';
    await nextTick();
    expect(document.documentElement.getAttribute('lang')).toBe('pt');
  });
});
