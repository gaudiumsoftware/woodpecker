import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { testI18n } from '../../ui/test-i18n';
import NotFoundView from './NotFoundView.vue';

const view = { template: '<div />' };

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', redirect: { name: 'repos' } },
      { path: '/repos', name: 'repos', component: view },
      { path: '/:pathMatch(.*)*', name: 'not-found', component: view },
    ],
  });
}

async function mountAt(path: string) {
  const router = makeRouter();
  await router.push(path);
  const wrapper = mount(NotFoundView, { global: { plugins: [router, testI18n] } });
  await flushPromises();
  return { wrapper, router };
}

enableAutoUnmount(afterEach);

describe('notFoundView', () => {
  it('says the page was not found and shows the path that matched nothing', async () => {
    const { wrapper } = await mountAt('/no/such/page');

    expect(wrapper.get('h1').text()).toBe('Page not found');
    expect(wrapper.get('.g-nf__path').text()).toBe('/no/such/page');
  });

  it('links to the home, replacing the history entry like the upstream link', async () => {
    const { wrapper, router } = await mountAt('/no/such/page');
    const replace = vi.spyOn(router, 'replace');

    const home = wrapper.get('a.g-nf__home');
    expect(home.text()).toBe('Back to home');
    expect(home.attributes('href')).toBe('/');

    await home.trigger('click');
    await flushPromises();

    expect(replace).toHaveBeenCalledWith({ name: 'home' });
    expect(router.currentRoute.value.name).toBe('repos');
  });
});
