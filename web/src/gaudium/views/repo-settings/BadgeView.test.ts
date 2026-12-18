import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import BadgeView from './BadgeView.vue';

const getRepoBranches = vi.fn<(repoId: number, opts: { page: number }) => Promise<string[]>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getRepoBranches }) }));
vi.mock('~/compositions/useConfig', () => ({ default: () => ({ rootPath: '/ci' }) }));

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/', component: { template: '<div />' } }],
});

const REPO = { id: 7, full_name: 'acme/app', default_branch: 'main' } as Repo;
const ORIGIN = window.location.origin;
const BADGE = `${ORIGIN}/ci/api/badges/7/status.svg`;
const REPO_URL = `${ORIGIN}/ci/repos/7`;

async function mountBadge() {
  const wrapper = mount(BadgeView, {
    global: { plugins: [router, testI18n], provide: { repo: ref(REPO) } },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountBadge>>;
const code = (wrapper: Wrapper) =>
  wrapper
    .findAll('.g-code__line')
    .map((l) => l.text())
    .join('\n');
const syntax = async (wrapper: Wrapper, label: string) =>
  wrapper
    .findAll('[data-field="syntax"] button')
    .find((b) => b.text() === label)!
    .trigger('click');
const event = (wrapper: Wrapper, value: string) =>
  wrapper.find<HTMLInputElement>(`[data-field="events"] [data-option="${value}"] input`);

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  getRepoBranches.mockImplementation(async (_id, { page }) =>
    page === 1 ? ['main', ...Array.from({ length: 49 }, (_, i) => `b-${i}`)] : ['release/1.0'],
  );
});

describe('badgeView', () => {
  it('starts with Markdown, the default branch and push, and shows the badge preview', async () => {
    const wrapper = await mountBadge();

    expect(wrapper.find('[data-field="syntax"] [aria-pressed="true"]').text()).toBe('Markdown');
    expect(code(wrapper)).toBe(`[![status-badge](${BADGE})](${REPO_URL})`);
    expect(wrapper.find('[data-field="preview"]').attributes('href')).toBe('/ci/api/badges/7/status.svg');
    expect(wrapper.find('[data-field="preview"] img').attributes('src')).toBe('/ci/api/badges/7/status.svg');
    expect(event(wrapper, 'push').element.checked).toBe(true);
  });

  it('offers the default branch first and every other branch of every page', async () => {
    const wrapper = await mountBadge();
    const options = wrapper.findAll('[data-field="branch"] option');

    expect(getRepoBranches).toHaveBeenCalledWith(7, { page: 2 });
    expect(options[0].text()).toBe('main');
    expect(options[0].attributes('value')).toBe('');
    expect(options).toHaveLength(51);
    expect(options.at(-1)?.text()).toBe('release/1.0');
  });

  it('changes the URL with the branch', async () => {
    const wrapper = await mountBadge();

    await wrapper.find('[data-field="branch"]').setValue('release/1.0');

    expect(code(wrapper)).toBe(`[![status-badge](${BADGE}?branch=release%2F1.0)](${REPO_URL}/branches/release%2F1.0)`);
  });

  it('gives the URL and HTML formats as upstream and remembers the choice', async () => {
    const wrapper = await mountBadge();

    await syntax(wrapper, 'URL');
    expect(code(wrapper)).toBe(BADGE);
    expect(localStorage.getItem('woodpecker:last-badge-type')).toBe('url');

    await syntax(wrapper, 'HTML');
    await wrapper.find('[data-field="branch"]').setValue('b-1');
    await event(wrapper, 'tag').setValue(true);
    expect(code(wrapper)).toBe(
      [
        `<a href="${REPO_URL}/branches/b-1" target="_blank">`,
        `<img src="${BADGE}?branch=b-1&amp;events=push%2Ctag" alt="status-badge" />`,
        '</a>',
      ].join('\n'),
    );
  });

  it('adds the events other than push alone, the workflow and the step only with a workflow', async () => {
    const wrapper = await mountBadge();
    await syntax(wrapper, 'URL');

    await event(wrapper, 'cron').setValue(true);
    expect(code(wrapper)).toBe(`${BADGE}?events=push%2Ccron`);

    await wrapper.find('[data-field="step"]').setValue('e2e');
    expect(code(wrapper)).toBe(`${BADGE}?events=push%2Ccron`);

    await wrapper.find('[data-field="workflow"]').setValue(' test ');
    expect(code(wrapper)).toBe(`${BADGE}?events=push%2Ccron&workflow=test&step=e2e`);
  });

  it('locks push while it is the only event and puts it back when every event is unchecked', async () => {
    const wrapper = await mountBadge();

    expect(event(wrapper, 'push').attributes('disabled')).toBeDefined();
    await event(wrapper, 'tag').setValue(true);
    expect(event(wrapper, 'push').attributes('disabled')).toBeUndefined();

    await event(wrapper, 'push').setValue(false);
    await event(wrapper, 'tag').setValue(false);
    expect(event(wrapper, 'push').element.checked).toBe(true);
    expect(event(wrapper, 'tag').element.checked).toBe(false);
  });

  it('lists the events of the upstream screen', async () => {
    const wrapper = await mountBadge();

    expect(wrapper.findAll('[data-field="events"] [data-option]').map((o) => o.text())).toEqual([
      'Pushdefault',
      'Tag',
      'Release',
      'Pull Request',
      'Pull Request merged/closed',
      'Pull Request metadata changed',
      'Deploy',
      'Cron',
      'Manual',
    ]);
  });
});
