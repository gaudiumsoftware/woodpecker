import { useStorage } from '@vueuse/core';
import { computed } from 'vue';
import type { WritableComputedRef } from 'vue';

export type PipelineView = 'graph' | 'timeline' | 'list';

interface GaudiumPrefs {
  classicPipelinePage: boolean;
  pipelineView: PipelineView;
}

const prefs = useStorage<GaudiumPrefs>(
  'gaudium:prefs',
  { classicPipelinePage: false, pipelineView: 'graph' },
  undefined,
  { mergeDefaults: true },
);

function field<K extends keyof GaudiumPrefs>(key: K): WritableComputedRef<GaudiumPrefs[K]> {
  return computed({
    get: () => prefs.value[key],
    set: (value) => {
      prefs.value = { ...prefs.value, [key]: value };
    },
  });
}

export function useGaudiumPrefs() {
  return {
    classicPipelinePage: field('classicPipelinePage'),
    pipelineView: field('pipelineView'),
  };
}
