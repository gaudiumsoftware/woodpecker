import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import type { PipelineStatus } from '~/lib/api/types';

import type { GraphNode, GStep, StepHistory } from '../lib/model';
import gaudiumEn from '../locales/en.json';
import StatusBlock from './StatusBlock.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function node(status: PipelineStatus, started?: number, finished?: number, extra: Partial<GraphNode> = {}): GraphNode {
  return { id: 'build', label: 'build', status, started, finished, pid: 3, ref: { name: 'build' } as GStep, ...extra };
}

const history = (median: number): StepHistory => ({ durations: [median], median, states: [], failures: 0, runs: 1 });

function mountBlock(props: InstanceType<typeof StatusBlock>['$props']) {
  return mount(StatusBlock, { props, global: { plugins: [i18n], stubs: { PipelineStatusIcon: true } } });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('statusBlock', () => {
  it('shows the status icon, the name and the duration', () => {
    const wrapper = mountBlock({ node: node('success', 1000, 1083) });

    expect(wrapper.findComponent(PipelineStatusIcon).props('status')).toBe('success');
    expect(wrapper.text()).toContain('build');
    expect(wrapper.text()).toContain('01:23');
  });

  it('shows the state when there is no duration', () => {
    expect(mountBlock({ node: node('pending') }).text()).toContain('pending');
    expect(mountBlock({ node: node('skipped', 0, 0) }).text()).toContain('skipped');
  });

  it('counts the elapsed time every second while running', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1080_000);
    const wrapper = mountBlock({ node: node('running', 1000) });
    expect(wrapper.text()).toContain('01:20');

    vi.advanceTimersByTime(1000);
    await nextTick();
    expect(wrapper.text()).toContain('01:21');

    vi.advanceTimersByTime(2000);
    await nextTick();
    expect(wrapper.text()).toContain('01:23');
  });

  it('draws the progress over the median while running, and none without a median', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1050_000);

    const withMedian = mountBlock({ node: node('running', 1000), history: history(100) });
    expect(withMedian.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('50');
    expect(withMedian.get('.g-block__fill').attributes('style')).toContain('width: 50%');

    expect(
      mountBlock({ node: node('running', 1000) })
        .find('[role="progressbar"]')
        .exists(),
    ).toBe(false);
    expect(
      mountBlock({ node: node('success', 1000, 1040), history: history(100) })
        .find('[role="progressbar"]')
        .exists(),
    ).toBe(false);
  });

  it('applies the highlight and dim classes', () => {
    expect(mountBlock({ node: node('success'), highlight: 'on' }).classes()).toContain('g-block--on');
    expect(mountBlock({ node: node('success'), highlight: 'dim' }).classes()).toContain('g-block--dim');
    const plain = mountBlock({ node: node('success') }).classes();
    expect(plain).not.toContain('g-block--on');
    expect(plain).not.toContain('g-block--dim');
  });

  it('is focusable and selects on click, Enter and Space', async () => {
    const wrapper = mountBlock({ node: node('success') });

    expect(wrapper.attributes('tabindex')).toBe('0');
    await wrapper.trigger('click');
    await wrapper.trigger('keydown', { key: 'Enter' });
    await wrapper.trigger('keydown', { key: ' ' });
    expect(wrapper.emitted('select')).toHaveLength(3);
    expect(wrapper.emitted('select')?.[0]).toEqual([expect.objectContaining({ id: 'build' })]);
  });

  it('shows the number of variants of a matrix and marks the selected block', () => {
    const variants = [1, 2, 3].map((pid) => ({ pid }) as never);
    const wrapper = mountBlock({ node: node('success', 1000, 1010, { variants }), selected: true });

    expect(wrapper.get('.g-block__variants').text()).toBe('×3');
    expect(wrapper.get('.g-block__variants').attributes('title')).toBe('3 variants');
    expect(wrapper.attributes('aria-label')).toBe('build, 3 variants, success, 00:10');
    expect(wrapper.attributes('aria-pressed')).toBe('true');
  });

  it('gives the error the API sends for a stopped block on hover and to assistive technology', () => {
    const reason = 'pull access denied for image golang:9';
    const stopped = mountBlock({
      node: node('failure', 1000, 1001, { ref: { name: 'build', error: reason } as GStep }),
    });

    expect(stopped.attributes('title')).toBe(reason);
    expect(stopped.attributes('aria-label')).toBe(`build, failure, 00:01, ${reason}`);
    expect(mountBlock({ node: node('failure', 1000, 1001) }).attributes('title')).toBeUndefined();
  });

  it('tells assistive technology the name, the status and the duration', () => {
    expect(mountBlock({ node: node('failure', 1000, 1005) }).attributes('aria-label')).toBe('build, failure, 00:05');
  });

  it('marks a reused block as passed in the pipeline it ran in', () => {
    const reused = mountBlock({ node: node('success', 1000, 1083, { reusedFrom: 41 }) });

    expect(reused.classes()).toContain('g-block--reused');
    expect(reused.get('.g-block__time').text()).toBe('in #41');
    expect(reused.attributes('title')).toBe('Passed in #41, not run again');
    expect(reused.attributes('aria-label')).toBe('build, success, Passed in #41, not run again');
  });

  it('leaves a block that ran in the pipeline unmarked', () => {
    const ran = mountBlock({ node: node('success', 1000, 1083) });

    expect(ran.classes()).not.toContain('g-block--reused');
    expect(ran.get('.g-block__time').text()).toBe('01:23');
  });
});
