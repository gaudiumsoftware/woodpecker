import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Pipeline, Repo } from '~/lib/api/types';
import { RepoVisibility } from '~/lib/api/types';

import type { RecentPipeline, RepoRecent } from '../../lib/gaudium-api';
import { testI18n } from '../../ui/test-i18n';
import RepoCard from './RepoCard.vue';

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/repos/:repoId', name: 'repo', component: view }],
});

const now = Math.floor(Date.now() / 1000);

function repo(overrides: Partial<Repo> = {}): Repo {
  return {
    id: 7,
    owner: 'acme',
    name: 'app',
    full_name: 'acme/app',
    visibility: RepoVisibility.Public,
    ...overrides,
  } as Repo;
}

function recent(statuses: RecentPipeline['status'][]): RepoRecent {
  // Newest first, as the endpoint answers.
  return {
    repo_id: 7,
    pipelines: statuses.map((status, index) => ({
      number: 50 - index,
      status,
      event: 'push',
      created: now - 600 * (index + 1),
      started: 0,
      finished: 0,
    })),
    median_success_duration: 90,
  };
}

function mountCard(props: { repo: Repo; recent?: RepoRecent }) {
  return mount(RepoCard, { props, global: { plugins: [router, testI18n], stubs: { PipelineStatusIcon: true } } });
}

const strip = (wrapper: ReturnType<typeof mountCard>) => wrapper.find('[role="list"]');

describe('repoCard', () => {
  it('shows name, owner, and number, event and age of the last pipeline', () => {
    const last = { number: 42, status: 'failure', event: 'pull_request', created: now - 7200 } as Pipeline;
    const wrapper = mountCard({ repo: repo({ last_pipeline: last }), recent: recent(['failure']) });

    expect(wrapper.find('.g-repo-card__name').text()).toBe('app');
    expect(wrapper.find('.g-repo-card__owner').text()).toBe('acme');
    expect(wrapper.find('.g-repo-card__pipeline').text()).toBe('#42 · Pull Request');
    expect(wrapper.findComponent({ name: 'PipelineStatusIcon' }).props('status')).toBe('failure');
    expect(wrapper.find('.g-repo-card__since').text()).toBe('2 hours ago');
  });

  it('links the whole card to the repository route', () => {
    const wrapper = mountCard({ repo: repo() });

    expect(wrapper.get('a').attributes('href')).toBe('/repos/7');
  });

  it('says the repository has no pipelines, with no age and an empty strip', () => {
    const wrapper = mountCard({ repo: repo(), recent: { repo_id: 7, pipelines: [], median_success_duration: null } });

    expect(wrapper.text()).toContain('No pipelines have been started yet.');
    expect(wrapper.find('.g-repo-card__pipeline').exists()).toBe(false);
    expect(wrapper.find('.g-repo-card__since').exists()).toBe(false);
    expect(strip(wrapper).findAll('[role="listitem"]')).toHaveLength(0);
  });

  it('draws a strip of fewer than 10 oldest first, padded at the start', () => {
    const wrapper = mountCard({ repo: repo(), recent: recent(['running', 'failure', 'success']) });

    const items = strip(wrapper).findAll('[role="listitem"]');
    expect(strip(wrapper).attributes('aria-label')).toBe('Last 10 pipelines');
    expect(items.map((item) => item.attributes('title'))).toEqual(['#48 · success', '#49 · failure', '#50 · running']);
    expect(strip(wrapper).findAll('.g-strip__item--empty')).toHaveLength(7);
  });

  it('falls back to the newest pipeline of the aggregate answer when the list has none', () => {
    const wrapper = mountCard({ repo: repo(), recent: recent(['running', 'success']) });

    expect(wrapper.find('.g-repo-card__pipeline').text()).toBe('#50 · Push');
  });

  it('leaves the strip out when the aggregate data is missing', () => {
    const last = { number: 3, status: 'success', event: 'push', created: now - 60 } as Pipeline;
    const wrapper = mountCard({ repo: repo({ last_pipeline: last }) });

    expect(strip(wrapper).exists()).toBe(false);
    expect(wrapper.find('.g-repo-card__pipeline').text()).toBe('#3 · Push');
  });

  it('shows the visibility of private and internal repositories like the upstream card', () => {
    const priv = mountCard({ repo: repo({ visibility: RepoVisibility.Private }) });
    const internal = mountCard({ repo: repo({ visibility: RepoVisibility.Internal }) });
    const pub = mountCard({ repo: repo() });

    expect(priv.get('.g-repo-card__visibility').attributes('title')).toBe('Project visibility: Private');
    expect(internal.get('.g-repo-card__visibility').attributes('title')).toBe('Project visibility: Internal');
    expect(pub.find('.g-repo-card__visibility').exists()).toBe(false);
  });
});
