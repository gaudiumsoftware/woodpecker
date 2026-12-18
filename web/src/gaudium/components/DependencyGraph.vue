<template>
  <div class="g-graph" style="overflow-x: auto">
    <div
      class="g-graph__canvas"
      role="group"
      :aria-label="$t('gaudium.pipeline.graph')"
      :style="{ width: `${canvasWidth}px`, height: `${canvasHeight}px` }"
    >
      <svg class="g-graph__edges" :width="canvasWidth" :height="canvasHeight" aria-hidden="true">
        <g :transform="`translate(${PAD} ${PAD})`">
          <path
            v-for="edge in layout.edges"
            :key="`${edge.from}->${edge.to}`"
            :d="edge.path"
            class="g-graph__edge"
            :class="edgeClass(edge)"
            :data-edge="`${edge.from}->${edge.to}`"
          />
        </g>
      </svg>

      <div v-for="frame in frames" :key="frame.key" class="g-graph__group" :style="frame.style">
        <span class="g-graph__group-label">{{ $t('gaudium.pipeline.parallel') }}</span>
      </div>

      <div
        v-for="item in placed"
        :key="item.node.id"
        class="g-graph__node"
        :style="item.style"
        @mouseenter="hovered = item.node.id"
        @mouseleave="hovered = undefined"
        @focusin="hovered = item.node.id"
        @focusout="hovered = undefined"
      >
        <StatusBlock
          :node="item.node"
          :history="historyOf?.(item.node)"
          :highlight="highlightOf(item.node.id)"
          :selected="selected === item.node.id"
          @select="emit('select', $event)"
        />
      </div>

      <button
        v-for="more in hidden"
        :key="more.col"
        type="button"
        class="g-graph__more"
        :style="more.style"
        @click="showAll = true"
      >
        {{ $t('gaudium.pipeline.show_all', { count: more.count }) }}
      </button>
    </div>

    <div v-if="detached.length > 0" class="g-graph__detached">
      <span class="g-graph__detached-label">{{ $t('gaudium.pipeline.detached') }}</span>
      <div class="g-graph__detached-list">
        <div v-for="node in detached" :key="node.id" class="g-graph__detached-node">
          <StatusBlock
            :node="node"
            :history="historyOf?.(node)"
            :selected="selected === node.id"
            @select="emit('select', $event)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { COL_GAP, GROUP_LABEL, layoutGraph, NODE_HEIGHT, NODE_WIDTH, ROW_GAP } from '../lib/layout';
import type { Graph, GraphEdge, GraphNode, StepGraph, StepHistory } from '../lib/model';
import StatusBlock from './StatusBlock.vue';

const {
  graph,
  historyOf = undefined,
  selected = undefined,
} = defineProps<{
  graph: Graph | StepGraph;
  historyOf?: (node: GraphNode) => StepHistory | undefined;
  selected?: string;
}>();

const emit = defineEmits<{
  select: [node: GraphNode];
}>();

const PAD = 8;
const MORE_HEIGHT = 28;

const showAll = ref(false);
const hovered = ref<string>();

const layout = computed(() => layoutGraph(graph, showAll.value ? { maxRows: Infinity } : {}));
watch(
  () => layoutGraph(graph).key,
  () => {
    showAll.value = false;
  },
);

const px = (value: number) => `${value}px`;

const placed = computed(() =>
  graph.nodes.flatMap((node) => {
    const pos = layout.value.positions.get(node.id);
    if (!pos) return [];
    const style = { left: px(pos.x + PAD), top: px(pos.y + PAD), width: px(NODE_WIDTH), height: px(NODE_HEIGHT) };
    return [{ node, style }];
  }),
);

const columnBottom = (col: number) =>
  Math.max(...layout.value.columns[col].map((id) => (layout.value.positions.get(id)?.y ?? 0) + NODE_HEIGHT));

const hidden = computed(() =>
  [...layout.value.collapsed].map(([col, count]) => ({
    col,
    count,
    style: {
      left: px(col * (NODE_WIDTH + COL_GAP) + PAD),
      top: px(columnBottom(col) + ROW_GAP + PAD),
      width: px(NODE_WIDTH),
      height: px(MORE_HEIGHT),
    },
  })),
);

const canvasWidth = computed(() => layout.value.width + 2 * PAD);
const canvasHeight = computed(() => {
  const extra = layout.value.collapsed.size > 0 ? ROW_GAP + MORE_HEIGHT : 0;
  return layout.value.height + extra + 2 * PAD;
});

const frames = computed(() =>
  ('groups' in graph ? graph.groups : []).flatMap((group) => {
    const positions = group.members.flatMap((id) => layout.value.positions.get(id) ?? []);
    if (positions.length < 2) return [];
    const top = Math.min(...positions.map((p) => p.y)) - GROUP_LABEL + 2;
    const bottom = Math.max(...positions.map((p) => p.y)) + NODE_HEIGHT + 6;
    return [
      {
        key: group.members.join('|'),
        style: {
          left: px(positions[0].x - 6 + PAD),
          top: px(top + PAD),
          width: px(NODE_WIDTH + 12),
          height: px(bottom - top),
        },
      },
    ];
  }),
);

const detached = computed(() => ('detached' in graph ? graph.detached : []));

// The hovered or focused block, everything it depends on and everything that depends on it.
const related = computed(() => {
  const start = hovered.value;
  if (start === undefined) return undefined;
  const found = new Set([start]);
  const walk = (forward: boolean) => {
    const queue = [start];
    while (queue.length > 0) {
      const id = queue.shift() as string;
      for (const edge of graph.edges) {
        const [here, there] = forward ? [edge.from, edge.to] : [edge.to, edge.from];
        if (here === id && !found.has(there)) {
          found.add(there);
          queue.push(there);
        }
      }
    }
  };
  walk(true);
  walk(false);
  return found;
});

function highlightOf(id: string): 'on' | 'dim' | 'none' {
  if (!related.value) return 'none';
  return related.value.has(id) ? 'on' : 'dim';
}

function edgeClass(edge: GraphEdge) {
  if (!related.value) return undefined;
  return related.value.has(edge.from) && related.value.has(edge.to) ? 'g-graph__edge--on' : 'g-graph__edge--dim';
}
</script>

<style scoped>
.g-graph {
  max-width: 100%;
  padding-bottom: 4px;
}

.g-graph__canvas {
  position: relative;
}

.g-graph__edges {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
}

.g-graph__edge {
  fill: none;
  stroke: var(--g-border-2);
  stroke-width: 1.5;
  transition:
    stroke 150ms var(--g-ease),
    opacity 150ms var(--g-ease);
}

.g-graph__edge--on {
  stroke: var(--g-accent);
}

.g-graph__edge--dim {
  opacity: 0.3;
}

.g-graph__node,
.g-graph__group,
.g-graph__more {
  position: absolute;
}

.g-graph__group {
  border: 1px dashed var(--g-border-2);
  border-radius: var(--g-radius);
  pointer-events: none;
}

.g-graph__group-label {
  position: absolute;
  top: 2px;
  left: 8px;
  color: var(--g-text-3);
  font-size: 11px;
}

.g-graph__more {
  border: 1px dashed var(--g-border-2);
  border-radius: var(--g-radius-sm);
  background: transparent;
  color: var(--g-accent-text);
  font-size: 12px;
  cursor: pointer;
}

.g-graph__more:hover {
  background: var(--g-hover);
}

.g-graph__more:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-graph__detached {
  margin-top: 12px;
  padding: 8px;
  border-top: 1px solid var(--g-border);
}

.g-graph__detached-label {
  display: block;
  margin-bottom: 6px;
  color: var(--g-text-3);
  font-size: 12px;
}

.g-graph__detached-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.g-graph__detached-node {
  width: 208px;
  height: 40px;
}

@media (prefers-reduced-motion: reduce) {
  .g-graph__edge {
    transition: none;
  }
}
</style>
