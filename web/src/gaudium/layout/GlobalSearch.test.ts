import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Pipeline, Repo } from '~/lib/api/types';
import { usePipelineStore } from '~/store/pipelines';
import { useRepoStore } from '~/store/repos';

import { testI18n } from '../ui/test-i18n';
import GlobalSearch from './GlobalSearch.vue';

const getRepoList = vi.fn(async () => [] as Repo[]);
const getPipelineList = vi.fn(async () => [] as Pipeline[]);
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getRepoList, getPipelineList }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos', name: 'repos', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId', name: 'repo-pipeline', component: view },
  ],
});

function repo(id: number, owner: string, name: string): Repo {
  return { id, org_id: 1, owner, name, full_name: `${owner}/${name}` } as Repo;
}

function pipeline(number: number, branch: string, message: string): Pipeline {
  return { id: number, number, branch, message, status: 'success', created: number } as Pipeline;
}

async function mountAt(path: string) {
  await router.push(path);
  const wrapper = mount(GlobalSearch, {
    global: { plugins: [router, testI18n] },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

function press(init: KeyboardEventInit) {
  window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
}

const dialog = () => document.body.querySelector<HTMLElement>('[role="dialog"]');
const input = () => document.body.querySelector<HTMLInputElement>('[role="combobox"]')!;
// What each option says, without its detail (the branch of a pipeline).
const options = () =>
  [...document.body.querySelectorAll<HTMLElement>('[role="option"] .g-gsearch__label')].map((o) => o.textContent);

async function type(text: string) {
  input().value = text;
  input().dispatchEvent(new Event('input'));
  await flushPromises();
}

async function key(name: string) {
  input().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
  await flushPromises();
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  window.WOODPECKER_USER = { id: 1, login: 'alice', admin: false } as typeof window.WOODPECKER_USER;
  const repos = useRepoStore();
  [repo(7, 'acme', 'app'), repo(8, 'acme', 'api'), repo(9, 'globex', 'site')].forEach((r) => repos.setRepo(r));
  repos.ownedRepoIds = [7, 8, 9];
  const pipelines = usePipelineStore();
  pipelines.setPipeline(7, pipeline(42, 'main', 'fix(api): timeout on login\n\nlonger body'));
  pipelines.setPipeline(7, pipeline(41, 'feat/billing', 'feat: invoices'));
  pipelines.setPipeline(7, pipeline(4, 'main', 'chore: deps'));
  getRepoList.mockClear();
  getPipelineList.mockClear();
});

afterEach(() => {
  window.WOODPECKER_USER = undefined;
});

describe('globalSearch', () => {
  it.each([
    ['⌘K on macOS', { metaKey: true, key: 'k' }],
    ['Ctrl+K elsewhere', { ctrlKey: true, key: 'k' }],
  ])('opens with %s', async (_name, init) => {
    await mountAt('/repos');
    expect(dialog()).toBeNull();

    press(init);
    await flushPromises();

    expect(dialog()).not.toBeNull();
    expect(document.activeElement).toBe(input());
  });

  it('does not open on K alone', async () => {
    await mountAt('/repos');
    press({ key: 'k' });
    await flushPromises();
    expect(dialog()).toBeNull();
  });

  it('opens from the button of the top bar', async () => {
    const wrapper = await mountAt('/repos');
    await wrapper.get('button.g-gsearch').trigger('click');
    expect(dialog()).not.toBeNull();
  });

  it('finds repositories by name', async () => {
    await mountAt('/repos');
    press({ ctrlKey: true, key: 'k' });
    await flushPromises();

    await type('ACME');
    expect(options()).toEqual(['acme/app', 'acme/api']);

    await type('site');
    expect(options()).toEqual(['globex/site']);
  });

  it('says so when nothing matches', async () => {
    await mountAt('/repos');
    press({ ctrlKey: true, key: 'k' });
    await flushPromises();

    await type('nothing-like-this');
    expect(options()).toEqual([]);
    expect(document.body.querySelector('[role="status"]')?.textContent).toContain(
      'Nothing found for “nothing-like-this”',
    );
  });

  it('inside a repository, finds pipelines by #number, branch and part of the message', async () => {
    await mountAt('/repos/7');
    press({ ctrlKey: true, key: 'k' });
    await flushPromises();

    await type('#42');
    expect(options()).toEqual(['#42 fix(api): timeout on login']);
    await type('4');
    expect(options()).toEqual(['#4 chore: deps']);
    await type('billing');
    expect(options()).toEqual(['#41 feat: invoices']);
    expect(document.body.querySelector('[role="option"] .g-gsearch__detail')?.textContent).toBe('feat/billing');
    await type('timeout');
    expect(options()).toEqual(['#42 fix(api): timeout on login']);
  });

  it('outside a repository, lists no pipelines', async () => {
    await mountAt('/repos');
    press({ ctrlKey: true, key: 'k' });
    await flushPromises();

    await type('main');
    expect(options()).toEqual([]);
  });

  it('enter opens the pipeline by its route name and closes the search', async () => {
    await mountAt('/repos/7');
    press({ ctrlKey: true, key: 'k' });
    await flushPromises();

    await type('#41');
    await key('Enter');

    expect(router.currentRoute.value.name).toBe('repo-pipeline');
    expect(router.currentRoute.value.params).toEqual({ repoId: '7', pipelineId: '41' });
    expect(dialog()).toBeNull();
  });

  it('arrows move the choice and Enter opens the repository', async () => {
    await mountAt('/repos');
    press({ ctrlKey: true, key: 'k' });
    await flushPromises();

    await type('acme');
    await key('ArrowDown');
    expect(document.body.querySelector('[aria-selected="true"] .g-gsearch__label')?.textContent).toBe('acme/api');
    await key('Enter');

    expect(router.currentRoute.value.name).toBe('repo');
    expect(router.currentRoute.value.params).toEqual({ repoId: '8' });
  });

  it('esc closes without navigating', async () => {
    await mountAt('/repos');
    press({ ctrlKey: true, key: 'k' });
    await flushPromises();

    await key('Escape');

    expect(dialog()).toBeNull();
    expect(router.currentRoute.value.name).toBe('repos');
  });

  it('loads the repositories when the store has none yet', async () => {
    useRepoStore().ownedRepoIds = [];
    await mountAt('/repos');
    press({ ctrlKey: true, key: 'k' });
    await flushPromises();

    expect(getRepoList).toHaveBeenCalledTimes(1);
  });
});
