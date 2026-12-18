import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { testI18n } from '../ui/test-i18n';
import PageHeader from './PageHeader.vue';
import SideNavLayout from './SideNavLayout.vue';
import type { NavItem } from './types';

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/admin',
      children: [
        { path: '', name: 'admin-settings', component: view },
        { path: 'secrets', name: 'admin-settings-secrets', component: view },
        { path: 'queue', name: 'admin-settings-queue', component: view },
        {
          path: 'forges',
          children: [
            { path: '', name: 'admin-settings-forges', component: view },
            { path: ':forgeId', name: 'admin-settings-forge', component: view },
          ],
        },
      ],
    },
    { path: '/repos', name: 'repos', component: view },
  ],
});

const items: NavItem[] = [
  { label: 'Info', to: { name: 'admin-settings' }, icon: 'info', attention: 'Agents on another version' },
  { label: 'Secrets', to: { name: 'admin-settings-secrets' }, icon: 'secret' },
  { label: 'Queue', to: { name: 'admin-settings-queue' }, count: 0 },
  { label: 'Forges', to: { name: 'admin-settings-forges' }, count: 3, activeNames: ['admin-settings-forge'] },
];

// The viewport width, as the media query sees it.
let narrow = false;

async function mountLayout(path: string) {
  await router.push(path);
  const wrapper = mount(SideNavLayout, {
    props: { title: 'Administration', subtitle: 'ci.acme.test', back: { label: 'Home', to: { name: 'repos' } }, items },
    slots: { default: () => h('p', { class: 'page' }, 'page content') },
    global: { plugins: [router, testI18n] },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountLayout>>;
const links = (wrapper: Wrapper) => wrapper.findAll('a.g-snl__item');
const current = (wrapper: Wrapper) => links(wrapper).filter((a) => a.attributes('aria-current') === 'page');

enableAutoUnmount(afterEach);

beforeEach(() => {
  narrow = false;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: narrow && query.includes('max-width: 719.98px'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sideNavLayout', () => {
  it('shows the title, the way back, every section and the page', async () => {
    const wrapper = await mountLayout('/admin/secrets');

    expect(wrapper.get('.g-snl__title').text()).toBe('Administration');
    expect(wrapper.get('.g-snl__subtitle').text()).toBe('ci.acme.test');
    expect(wrapper.get('a.g-snl__back').attributes('href')).toBe('/repos');
    expect(wrapper.get('nav').attributes('aria-label')).toBe('Administration');
    expect(links(wrapper).map((a) => a.attributes('href'))).toEqual([
      '/admin',
      '/admin/secrets',
      '/admin/queue',
      '/admin/forges',
    ]);
    expect(wrapper.get('.page').text()).toBe('page content');
  });

  it('marks the section of the current route', async () => {
    const wrapper = await mountLayout('/admin/secrets');
    expect(current(wrapper).map((a) => a.text())).toEqual(['Secrets']);
  });

  it('the first section is not current on the other sections', async () => {
    const wrapper = await mountLayout('/admin/queue');
    expect(current(wrapper).map((a) => a.find('.g-snl__label').text())).toEqual(['Queue']);
  });

  it('a section stays current on the routes it covers (a forge under Forges)', async () => {
    const wrapper = await mountLayout('/admin/forges/2');
    expect(current(wrapper).map((a) => a.find('.g-snl__label').text())).toEqual(['Forges']);
  });

  it('shows a count only when given, zero included', async () => {
    const wrapper = await mountLayout('/admin');
    const counts = links(wrapper).map((a) => (a.find('em').exists() ? a.find('em').text() : null));
    expect(counts).toEqual([null, null, '0', '3']);
  });

  it('a warning dot says its reason', async () => {
    const wrapper = await mountLayout('/admin');
    expect(links(wrapper)[0].get('.g-snl__dot').attributes('aria-label')).toBe('Agents on another version');
  });

  it('wide: the menu is always visible, without a menu button', async () => {
    const wrapper = await mountLayout('/admin');
    expect(wrapper.find('button.g-snl__toggle').exists()).toBe(false);
    expect(wrapper.get('nav').isVisible()).toBe(true);
  });

  it('below 720px the menu becomes a button that names the current section', async () => {
    narrow = true;
    const wrapper = await mountLayout('/admin/secrets');
    const toggle = wrapper.get('button.g-snl__toggle');

    expect(wrapper.get('nav').isVisible()).toBe(false);
    expect(toggle.get('.g-snl__sr').text()).toBe('Menu of Administration, current section: Secrets');
    expect(toggle.get('[aria-hidden="true"]').text()).toBe('Secrets');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(toggle.attributes('aria-controls')).toBe(wrapper.get('nav').attributes('id'));

    await toggle.trigger('click');
    expect(wrapper.get('nav').isVisible()).toBe(true);
    expect(toggle.attributes('aria-expanded')).toBe('true');
  });

  it('below 720px, choosing a section closes the menu', async () => {
    narrow = true;
    const wrapper = await mountLayout('/admin/secrets');
    await wrapper.get('button.g-snl__toggle').trigger('click');

    await links(wrapper)[2].trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('admin-settings-queue');
    expect(wrapper.get('nav').isVisible()).toBe(false);
    expect(wrapper.get('button.g-snl__toggle').text()).toContain('Queue');
  });
});

describe('pageHeader', () => {
  it('shows the title, the description and the actions', () => {
    const wrapper = mount(PageHeader, {
      props: { title: 'Secrets', description: 'Secrets of the repository.' },
      slots: { actions: () => h('button', 'Add secret') },
      global: { plugins: [testI18n] },
    });

    expect(wrapper.get('h1').text()).toBe('Secrets');
    expect(wrapper.get('.g-phd__desc').text()).toBe('Secrets of the repository.');
    expect(wrapper.get('.g-phd__actions button').text()).toBe('Add secret');
    expect(wrapper.find('a').exists()).toBe(false);
  });

  it('links the docs when given, named for screen readers', () => {
    const wrapper = mount(PageHeader, {
      props: { title: 'Secrets', docsUrl: 'https://woodpecker-ci.org/docs/usage/secrets' },
      global: { plugins: [testI18n] },
    });

    const docs = wrapper.get('h1 a');
    expect(docs.attributes('href')).toBe('https://woodpecker-ci.org/docs/usage/secrets');
    expect(docs.attributes('target')).toBe('_blank');
    expect(docs.attributes('aria-label')).toBe('Documentation for “Secrets”');
    expect(wrapper.find('.g-phd__desc').exists()).toBe(false);
    expect(wrapper.find('.g-phd__actions').exists()).toBe(false);
  });
});
