import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import GTabs from './GTabs.vue';
import type { TabItem } from './types';

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos/:repoId', name: 'repo', component: view },
    {
      path: '/repos/:repoId/branches',
      children: [
        { path: '', name: 'repo-branches', component: view },
        { path: ':branch', name: 'repo-branch', component: view },
      ],
    },
    { path: '/repos/:repoId/pull-requests', name: 'repo-pull-requests', component: view },
  ],
});

const tabs: TabItem[] = [
  { label: 'Pipelines', to: { name: 'repo', params: { repoId: 7 } } },
  { label: 'Branches', to: { name: 'repo-branches', params: { repoId: 7 } }, count: 12 },
  { label: 'Pull requests', to: { name: 'repo-pull-requests', params: { repoId: 7 } }, count: 2, countTone: 'bad' },
];

async function mountTabs(path: string) {
  await router.push(path);
  const wrapper = mount(GTabs, {
    props: { tabs, label: 'Repository sections' },
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

const current = (wrapper: Awaited<ReturnType<typeof mountTabs>>) =>
  wrapper.findAll('a').filter((a) => a.attributes('aria-current') === 'page');

enableAutoUnmount(afterEach);

beforeEach(async () => {
  await router.push('/repos/7');
});

describe('gTabs', () => {
  it('links every tab to its route, with its count', async () => {
    const wrapper = await mountTabs('/repos/7');
    const links = wrapper.findAll('a');

    expect(wrapper.find('nav').attributes('aria-label')).toBe('Repository sections');
    expect(links.map((a) => a.attributes('href'))).toEqual(['/repos/7', '/repos/7/branches', '/repos/7/pull-requests']);
    expect(links[1].find('em').text()).toBe('12');
    expect(links[2].find('em').classes()).toContain('g-tabs__count--bad');
    expect(links[0].find('em').exists()).toBe(false);
  });

  it('marks the tab of the current route as active', async () => {
    const wrapper = await mountTabs('/repos/7/pull-requests');

    expect(current(wrapper).map((a) => a.text())).toEqual(['Pull requests 2']);
  });

  it('keeps the tab active on a route nested under it', async () => {
    const wrapper = await mountTabs('/repos/7/branches/main');

    expect(current(wrapper).map((a) => a.text())).toEqual(['Branches 12']);
  });

  it('opens the tab that is clicked', async () => {
    const wrapper = await mountTabs('/repos/7');

    await wrapper.findAll('a')[1].trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('repo-branches');
  });

  it('moves to the next and previous tab with the arrow keys, wrapping at the ends', async () => {
    const wrapper = await mountTabs('/repos/7');
    const links = () => wrapper.findAll('a');

    await links()[0].trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('repo-branches');
    expect(document.activeElement).toBe(links()[1].element);

    await links()[1].trigger('keydown', { key: 'ArrowLeft' });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('repo');

    await links()[0].trigger('keydown', { key: 'ArrowLeft' });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('repo-pull-requests');
    expect(document.activeElement).toBe(links()[2].element);
  });

  it('goes to the first and last tab with Home and End, and ignores other keys', async () => {
    const wrapper = await mountTabs('/repos/7/branches');
    const links = () => wrapper.findAll('a');

    await links()[1].trigger('keydown', { key: 'End' });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('repo-pull-requests');

    await links()[2].trigger('keydown', { key: 'Home' });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('repo');

    await links()[0].trigger('keydown', { key: 'a' });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('repo');
  });
});

describe('gTabs with the first tab on the parent route', () => {
  // As in the upstream router: the first tab is the empty child of the repository route, so every
  // other tab is nested under its parent.
  const nested = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/repos/:repoId',
        component: view,
        children: [
          { path: '', name: 'repo', component: view },
          { path: 'branches', name: 'repo-branches', component: view },
        ],
      },
    ],
  });

  it('keeps an exact tab inactive on the other tabs', async () => {
    await nested.push('/repos/7/branches');
    const wrapper = mount(GTabs, {
      props: {
        tabs: [
          { label: 'Pipelines', to: { name: 'repo', params: { repoId: 7 } }, exact: true },
          { label: 'Branches', to: { name: 'repo-branches', params: { repoId: 7 } } },
        ],
        label: 'Repository sections',
      },
      global: { plugins: [nested] },
    });
    await flushPromises();

    expect(current(wrapper).map((a) => a.text())).toEqual(['Branches']);

    await nested.push('/repos/7');
    await flushPromises();
    expect(current(wrapper).map((a) => a.text())).toEqual(['Pipelines']);
  });
});
