import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';

import { finishedPipeline } from '../lib/fixtures';
import { buildStepGraph, buildWorkflowGraph } from '../lib/graph';
import type { Graph, GraphNode, GStep } from '../lib/model';
import gaudiumEn from '../locales/en.json';
import DependencyGraph from './DependencyGraph.vue';
import StatusBlock from './StatusBlock.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function mountGraph(graph: Graph, selected?: string) {
  return mount(DependencyGraph, {
    props: { graph, selected },
    global: { plugins: [i18n], stubs: { PipelineStatusIcon: true } },
  });
}

type Wrapper = ReturnType<typeof mountGraph>;

const blocks = (wrapper: Wrapper) => wrapper.findAllComponents(StatusBlock);
const blockId = (block: ReturnType<typeof blocks>[number]) => (block.props('node') as GraphNode).id;
const highlights = (wrapper: Wrapper): Record<string, string> =>
  Object.fromEntries(blocks(wrapper).map((b) => [blockId(b), b.props('highlight') as string]));
const nodeWrapper = (wrapper: Wrapper, id: string) => wrapper.get(`[data-node="${id}"]`).element.parentElement!;

// a → p1..p20, then a chain of 40 steps: 61 steps, 20 rows in the second column.
function wide(): Graph {
  const node = (id: string, pid: number): GraphNode => ({
    id,
    label: id,
    status: 'success',
    pid,
    ref: { name: id, pid } as GStep,
  });
  const ps = Array.from({ length: 20 }, (_, i) => `p${i + 1}`);
  const cs = Array.from({ length: 40 }, (_, i) => `c${i + 1}`);
  const ids = ['a', ...ps, ...cs];
  return {
    nodes: ids.map((id, i) => node(id, i + 1)),
    edges: [...ps.map((to) => ({ from: 'a', to })), ...cs.map((to, i) => ({ from: i === 0 ? 'p1' : cs[i - 1], to }))],
  };
}

describe('dependencyGraph', () => {
  it('draws one block per node and one connector per edge', () => {
    const wrapper = mountGraph(buildWorkflowGraph(finishedPipeline()));

    expect(blocks(wrapper)).toHaveLength(9);
    expect(wrapper.findAll('path.g-graph__edge')).toHaveLength(8);
    expect(wrapper.find('[data-edge="build->unit"]').attributes('d')).toMatch(/^M\d+ \d+ C/);
  });

  it('highlights what a hovered block depends on and what depends on it, and dims the rest', async () => {
    const wrapper = mountGraph(buildWorkflowGraph(finishedPipeline()));

    nodeWrapper(wrapper, 'typecheck').dispatchEvent(new Event('mouseenter'));
    await nextTick();

    expect(highlights(wrapper)).toEqual({
      lint: 'dim',
      build: 'on',
      audit: 'dim',
      unit: 'dim',
      test: 'dim',
      docs: 'dim',
      typecheck: 'on',
      integration: 'dim',
      package: 'on',
    });
    expect(wrapper.get('[data-edge="build->typecheck"]').classes()).toContain('g-graph__edge--on');
    expect(wrapper.get('[data-edge="build->unit"]').classes()).toContain('g-graph__edge--dim');

    nodeWrapper(wrapper, 'typecheck').dispatchEvent(new Event('mouseleave'));
    await nextTick();
    expect(new Set(Object.values(highlights(wrapper)))).toEqual(new Set(['none']));
  });

  it('highlights on keyboard focus too', async () => {
    const wrapper = mountGraph(buildWorkflowGraph(finishedPipeline()));

    nodeWrapper(wrapper, 'build').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await nextTick();
    const lit = Object.entries(highlights(wrapper))
      .filter(([, h]) => h === 'on')
      .map(([id]) => id);
    expect(lit.sort()).toEqual(['build', 'docs', 'integration', 'package', 'test', 'typecheck', 'unit']);

    nodeWrapper(wrapper, 'build').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await nextTick();
    expect(highlights(wrapper).build).toBe('none');
  });

  it('offers "show all" for a collapsed column and shows the hidden rows on click', async () => {
    const wrapper = mountGraph(wide());
    expect(blocks(wrapper)).toHaveLength(56);

    const more = wrapper.get('button.g-graph__more');
    expect(more.text()).toBe('Show all (5 more)');
    await more.trigger('click');

    expect(blocks(wrapper)).toHaveLength(61);
    expect(wrapper.find('button.g-graph__more').exists()).toBe(false);
  });

  it('scrolls sideways inside its container', () => {
    const wrapper = mountGraph(buildWorkflowGraph(finishedPipeline()));

    expect((wrapper.element as HTMLElement).style.overflowX).toBe('auto');
  });

  it('frames the parallel group and draws services apart, without connectors', () => {
    const integration = finishedPipeline().workflows!.find((w) => w.name === 'integration')!;
    const wrapper = mountGraph(buildStepGraph(integration));

    expect(wrapper.findAll('.g-graph__group')).toHaveLength(1);
    expect(wrapper.get('.g-graph__group').text()).toBe('in parallel');
    expect(wrapper.get('.g-graph__detached').text()).toContain('postgres');
    expect(wrapper.findAll('[data-edge*="postgres"]')).toHaveLength(0);
  });

  it('marks the selected block and passes on a selection', async () => {
    const wrapper = mountGraph(buildWorkflowGraph(finishedPipeline()), 'unit');
    const unit = blocks(wrapper).find((b) => blockId(b) === 'unit')!;

    expect(unit.props('selected')).toBe(true);
    await unit.trigger('click');
    expect(wrapper.emitted('select')?.[0]).toEqual([expect.objectContaining({ id: 'unit' })]);
  });
});
