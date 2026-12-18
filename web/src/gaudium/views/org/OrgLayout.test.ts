import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import { requiredInject } from '~/compositions/useInjectProvide';
import type { Org, OrgPermissions } from '~/lib/api/types';

import { useBreadcrumbs } from '../../layout/useBreadcrumbs';
import { testI18n } from '../../ui/test-i18n';
import OrgLayout from './OrgLayout.vue';

const getOrg = vi.fn<(id: number) => Promise<Org>>();
const getOrgPermissions = vi.fn<(id: number) => Promise<OrgPermissions>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getOrg, getOrgPermissions }) }));

// A child page that shows what the wrapper provides, and the breadcrumbs of the page.
const page = defineComponent({
  setup() {
    const org = requiredInject('org');
    const permissions = requiredInject('org-permissions');
    const crumbs = useBreadcrumbs();
    return () =>
      h('p', { class: 'page' }, `${org.value.name}:${permissions.value.admin}:${crumbs.value[0]?.label ?? ''}`);
  },
});

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/orgs/:orgId',
      component: defineComponent((props: { orgId: string }) => () => h(OrgLayout, { orgId: props.orgId }), {
        props: ['orgId'],
      }),
      props: true,
      children: [{ path: '', name: 'org', component: page }],
    },
  ],
});

async function mountAt(path: string) {
  await router.push(path);
  const wrapper = mount({ render: () => h(RouterView) }, { global: { plugins: [router, testI18n] } });
  return wrapper;
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  getOrg.mockImplementation(async (id) => ({ id, name: id === 7 ? 'acme' : 'globex' }) as Org);
  getOrgPermissions.mockImplementation(async (id) => ({ member: true, admin: id === 7 }));
});

describe('orgLayout', () => {
  it('renders nothing until the organization and its permissions are loaded', async () => {
    let release: (org: Org) => void = () => undefined;
    getOrg.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const wrapper = await mountAt('/orgs/7');

    expect(wrapper.find('.page').exists()).toBe(false);

    release({ id: 7, name: 'acme' } as Org);
    await flushPromises();
    expect(wrapper.get('.page').text()).toBe('acme:true:acme');
  });

  it('loads the organization and the permissions of the user on it, and gives the name to the breadcrumbs', async () => {
    const wrapper = await mountAt('/orgs/7');
    await flushPromises();

    expect(getOrg).toHaveBeenCalledWith(7);
    expect(getOrgPermissions).toHaveBeenCalledWith(7);
    expect(wrapper.get('.page').text()).toBe('acme:true:acme');
  });

  it('reloads both when the organization in the address changes', async () => {
    const wrapper = await mountAt('/orgs/7');
    await flushPromises();

    await router.push('/orgs/8');
    await flushPromises();

    expect(getOrg).toHaveBeenLastCalledWith(8);
    expect(getOrgPermissions).toHaveBeenLastCalledWith(8);
    expect(wrapper.get('.page').text()).toBe('globex:false:globex');
  });
});
