import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { WebhookEvents } from '~/lib/api/types';
import type { Pipeline, PipelineWorkflow } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import PipelineList from './PipelineList.vue';

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId/:stepId?', name: 'repo-pipeline', component: view },
  ],
});

const now = Math.floor(Date.now() / 1000);

function pipeline(number: number, extra: Partial<Pipeline> = {}): Pipeline {
  return {
    id: number * 10,
    number,
    status: 'success',
    event: 'push',
    branch: 'main',
    ref: 'refs/heads/main',
    commit: '0123456789abcdef0123',
    message: 'fix(api): handle empty body\n\nLonger description',
    author: 'alice',
    author_avatar: 'https://avatars.example.com/alice.png',
    created: now - 7200,
    started: now - 7000,
    finished: now - 7000 + 1083,
    ...extra,
  } as Pipeline;
}

function mountList(props: {
  pipelines: Pipeline[] | undefined;
  loading?: boolean;
  hasMore?: boolean;
  autoLoad?: boolean;
}) {
  return mount(PipelineList, {
    props,
    global: {
      plugins: [router, testI18n],
      stubs: { PipelineStatusIcon: { props: ['status'], template: '<i :data-status="status" />' } },
    },
  });
}

type Wrapper = ReturnType<typeof mountList>;
const field = (wrapper: Wrapper, name: string, row = 0) =>
  wrapper.findAll('.g-prow')[row].find(`[data-field="${name}"]`);

enableAutoUnmount(afterEach);

beforeEach(async () => {
  await router.push('/repos/7');
});

describe('pipelineList', () => {
  it('shows the status, number, first line of the message, author, ref, event and commit of each pipeline', () => {
    const wrapper = mountList({ pipelines: [pipeline(107)] });
    const row = wrapper.find('.g-prow');

    expect(row.find('[data-status]').attributes('data-status')).toBe('success');
    expect(row.classes()).toContain('g-prow--ok');
    expect(field(wrapper, 'number').text()).toBe('#107');
    expect(field(wrapper, 'message').text()).toBe('fix(api): handle empty body');
    expect(field(wrapper, 'message').attributes('title')).toContain('Longer description');
    expect(field(wrapper, 'author').text()).toBe('alice');
    expect(field(wrapper, 'author').find('img').attributes('src')).toBe('https://avatars.example.com/alice.png');
    expect(field(wrapper, 'ref').text()).toBe('main');
    expect(field(wrapper, 'ref').attributes('title')).toBe('Push');
    expect(field(wrapper, 'event').text()).toBe('Push');
    expect(field(wrapper, 'commit').text()).toBe('0123456789');
  });

  it('shows the duration and the age, with the exact values in the tooltips', () => {
    const wrapper = mountList({ pipelines: [pipeline(107)] });

    expect(field(wrapper, 'duration').text()).toBe('18m 03s');
    expect(field(wrapper, 'duration').attributes('title')).toBe('Pipeline duration: 18:03');
    expect(field(wrapper, 'since').text()).toBe('2 hours ago');
    expect(field(wrapper, 'since').attributes('title')).toMatch(/^Created: /);
  });

  it('says a pipeline that has not started yet has no duration', () => {
    const wrapper = mountList({ pipelines: [pipeline(108, { status: 'pending', started: 0, finished: 0 })] });

    expect(field(wrapper, 'duration').text()).toBe('not started yet');
    expect(field(wrapper, 'duration').attributes('title')).toBeUndefined();
    expect(wrapper.find('.g-prow').classes()).toContain('g-prow--warn');
  });

  it('shows the ref of each event as the upstream list does', () => {
    const wrapper = mountList({
      pipelines: [
        pipeline(3, { event: WebhookEvents.PullRequest, ref: 'refs/pull/12/head' }),
        pipeline(2, { event: WebhookEvents.Tag, ref: 'refs/tags/v1.2.0' }),
        pipeline(1, { event: WebhookEvents.Cron, ref: 'refs/heads/nightly', author_avatar: '' }),
      ],
    });

    expect([0, 1, 2].map((i) => field(wrapper, 'ref', i).text())).toEqual(['#12', 'v1.2.0', 'nightly']);
    expect([0, 1, 2].map((i) => field(wrapper, 'event', i).text())).toEqual(['Pull Request', 'Tag', 'Cron']);
    expect(field(wrapper, 'author', 2).find('img').exists()).toBe(false);
  });

  it('draws a strip with the status of each workflow when the store knows them', () => {
    const workflows = [
      { pid: 2, name: 'test', state: 'failure' },
      { pid: 1, name: 'build', state: 'success' },
    ] as PipelineWorkflow[];
    const wrapper = mountList({ pipelines: [pipeline(107, { workflows }), pipeline(106)] });
    const rows = wrapper.findAll('.g-prow');

    expect(rows[0].findAll('.g-strip__item').map((i) => i.attributes('title'))).toEqual([
      'build: success',
      'test: failure',
    ]);
    expect(rows[1].find('.g-strip').exists()).toBe(false);
  });

  it('links each row to the page of its pipeline', async () => {
    const wrapper = mountList({ pipelines: [pipeline(107)] });

    expect(wrapper.find('a.g-prow').attributes('href')).toBe('/repos/7/pipeline/107');
    await wrapper.find('a.g-prow').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('repo-pipeline');
    expect(router.currentRoute.value.params.pipelineId).toBe('107');
  });

  it('asks for more pipelines while there are more pages', async () => {
    const wrapper = mountList({ pipelines: [pipeline(107)], hasMore: true });

    await wrapper.find('.g-more button').trigger('click');

    expect(wrapper.emitted('loadMore')).toHaveLength(1);
  });

  it('shows no "Load more" on the last page and a spinner while loading', async () => {
    const wrapper = mountList({ pipelines: [pipeline(107)], hasMore: false });
    expect(wrapper.find('.g-more').exists()).toBe(false);

    await wrapper.setProps({ loading: true });
    expect(wrapper.find('.g-more [role="status"]').exists()).toBe(true);
  });

  it('shows the empty state of a repository without pipelines', () => {
    const wrapper = mountList({ pipelines: [] });

    expect(wrapper.find('.g-empty__title').text()).toBe('No pipelines have been started yet.');
    expect(wrapper.find('.g-plist__head').exists()).toBe(false);
  });

  it('shows no empty state while the first page loads', () => {
    const wrapper = mountList({ pipelines: [], loading: true });

    expect(wrapper.find('.g-empty').exists()).toBe(false);
  });
});
