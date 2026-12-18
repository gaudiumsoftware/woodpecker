import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import type { RouteLocationNormalizedLoaded } from 'vue-router';

import type { Repo } from '~/lib/api/types';
import router from '~/router';
import { useRepoStore } from '~/store/repos';

import { testI18n } from '../ui/test-i18n';
import type { Crumb } from './useBreadcrumbs';
import { setOrgCrumbName, useBreadcrumbs } from './useBreadcrumbs';

vi.mock('~/compositions/useApiClient', () => ({ default: () => ({}) }));

// The route is resolved by the real upstream router, so names and params are the real ones.
let route: RouteLocationNormalizedLoaded;
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRoute: () => route,
}));

enableAutoUnmount(afterEach);

function trailAt(path: string): Crumb[] {
  route = router.resolve(path) as RouteLocationNormalizedLoaded;
  let trail!: Crumb[];
  mount(
    defineComponent({
      setup() {
        const crumbs = useBreadcrumbs();
        return () => {
          trail = crumbs.value;
          return h('div');
        };
      },
    }),
    { global: { plugins: [testI18n] } },
  );
  return trail;
}

const labels = (trail: Crumb[]) => trail.map((crumb) => crumb.label);
const resolved = (crumb: Crumb) => (crumb.to === undefined ? undefined : router.resolve(crumb.to).fullPath);

beforeEach(() => {
  setActivePinia(createPinia());
  useRepoStore().setRepo({ id: 7, org_id: 3, owner: 'acme', name: 'app' } as Repo);
});

describe('useBreadcrumbs', () => {
  it('home: the repositories, as the current page', () => {
    const trail = trailAt('/repos');
    expect(trail).toEqual([{ label: 'Repositories' }]);
  });

  it('add repository: back to the repositories', () => {
    const trail = trailAt('/repos/add');
    expect(labels(trail)).toEqual(['Repositories', 'Add repository']);
    expect(resolved(trail[0])).toBe('/repos');
    expect(trail[1].to).toBeUndefined();
  });

  it('repository: organization and repository, the organization linked to its page', () => {
    const trail = trailAt('/repos/7');
    expect(labels(trail)).toEqual(['acme', 'app']);
    expect(resolved(trail[0])).toBe('/orgs/3');
    expect(trail[1].to).toBeUndefined();
  });

  it('repository not loaded yet: shows its id', () => {
    const trail = trailAt('/repos/99/branches');
    expect(labels(trail)).toEqual(['99', 'Branches']);
    expect(resolved(trail[0])).toBe('/repos/99');
  });

  it('branch and pull request', () => {
    const branch = trailAt('/repos/7/branches/main');
    expect(labels(branch)).toEqual(['acme', 'app', 'Branches', 'main']);
    expect(resolved(branch[2])).toBe('/repos/7/branches');

    const pr = trailAt('/repos/7/pull-requests/81');
    expect(labels(pr)).toEqual(['acme', 'app', 'Pull requests', '#81']);
    expect(resolved(pr[2])).toBe('/repos/7/pull-requests');
  });

  it('pipeline, on every tab of the pipeline', () => {
    for (const path of ['/repos/7/pipeline/42', '/repos/7/pipeline/42/config', '/repos/7/pipeline/42/errors']) {
      const trail = trailAt(path);
      expect(labels(trail)).toEqual(['acme', 'app', 'Pipeline #42']);
      expect(resolved(trail[1])).toBe('/repos/7');
    }
  });

  it('manual pipeline', () => {
    expect(labels(trailAt('/repos/7/manual'))).toEqual(['acme', 'app', 'Run pipeline']);
  });

  it('repository settings: settings and the section', () => {
    const trail = trailAt('/repos/7/settings/secrets');
    expect(labels(trail)).toEqual(['acme', 'app', 'Settings', 'Secrets']);
    expect(resolved(trail[2])).toBe('/repos/7/settings');
    expect(labels(trailAt('/repos/7/settings'))).toEqual(['acme', 'app', 'Settings', 'Project']);
  });

  it('admin: administration and the section, forges with the forge', () => {
    expect(labels(trailAt('/admin'))).toEqual(['Administration', 'Info']);
    const queue = trailAt('/admin/queue');
    expect(labels(queue)).toEqual(['Administration', 'Queue']);
    expect(resolved(queue[0])).toBe('/admin');

    const forge = trailAt('/admin/forges/2');
    expect(labels(forge)).toEqual(['Administration', 'Forges', 'Forge #2']);
    expect(resolved(forge[1])).toBe('/admin/forges');
    expect(labels(trailAt('/admin/forges/create'))).toEqual(['Administration', 'Forges', 'New forge']);
  });

  it('organization: name from a loaded repository, the id when nothing is loaded', () => {
    expect(labels(trailAt('/orgs/3'))).toEqual(['acme']);
    expect(labels(trailAt('/orgs/5'))).toEqual(['5']);

    const settings = trailAt('/orgs/3/settings/agents');
    expect(labels(settings)).toEqual(['acme', 'Settings', 'Agents']);
    expect(resolved(settings[0])).toBe('/orgs/3');
  });

  it('organization: the name a screen loaded', () => {
    setOrgCrumbName(5, 'globex');
    expect(labels(trailAt('/orgs/5'))).toEqual(['globex']);
  });

  it('account: your account and the section', () => {
    expect(labels(trailAt('/user'))).toEqual(['Your account', 'Account']);
    const cli = trailAt('/user/cli-and-api');
    expect(labels(cli)).toEqual(['Your account', 'CLI and API']);
    expect(resolved(cli[0])).toBe('/user');
  });

  it('pages outside the groups have no trail', () => {
    expect(trailAt('/login')).toEqual([]);
    expect(trailAt('/nothing/here/at/all')).toEqual([]);
  });
});
