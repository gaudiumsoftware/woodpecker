import { useStorage } from '@vueuse/core';
import { computed } from 'vue';
import type { WritableComputedRef } from 'vue';

export type PipelineView = 'graph' | 'timeline' | 'list';

// `classicPipelinePage` (the classic page switch, retired with G-004) may still be in a saved
// object; nothing reads it.
interface GaudiumPrefs {
  pipelineView: PipelineView;
}

const prefs = useStorage<GaudiumPrefs>('gaudium:prefs', { pipelineView: 'graph' }, undefined, { mergeDefaults: true });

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
    pipelineView: field('pipelineView'),
  };
}
