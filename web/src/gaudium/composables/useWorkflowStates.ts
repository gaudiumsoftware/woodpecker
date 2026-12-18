import { shallowRef, toValue, watch } from 'vue';
import type { MaybeRefOrGetter } from 'vue';

import useApiClient from '~/compositions/useApiClient';
import type { Pipeline } from '~/lib/api/types';

import { getWorkflowStates } from '../lib/gaudium-api';
import type { WorkflowState } from '../lib/gaudium-api';

// The endpoint takes up to 50 numbers, the size of an upstream page.
const MAX_NUMBERS = 50;

// The workflow states of the listed pipelines that the store does not know (the upstream list
// API leaves the workflows out). The pipelines that appear together, such as a loaded page, are
// asked in one request; each number is asked once. A failure leaves those rows without a strip,
// and no toast.
export function useWorkflowStates(
  repoId: MaybeRefOrGetter<number | undefined>,
  pipelines: MaybeRefOrGetter<Pipeline[] | undefined>,
) {
  const apiClient = useApiClient();
  const states = shallowRef(new Map<number, WorkflowState[]>());
  let asked = new Set<number>();

  async function load(id: number, numbers: number[]) {
    try {
      const result = await getWorkflowStates(apiClient, id, numbers);
      if (toValue(repoId) !== id) return;
      const next = new Map(states.value);
      for (const [number, workflows] of Object.entries(result)) next.set(Number(number), workflows);
      states.value = next;
    } catch {
      // The strip is an extra: the rows stay without it.
    }
  }

  watch(
    () => toValue(repoId),
    () => {
      asked = new Set();
      states.value = new Map();
    },
  );

  watch(
    () => {
      const id = toValue(repoId);
      if (id === undefined) return [];
      return (toValue(pipelines) ?? [])
        .filter((p) => (p.workflows?.length ?? 0) === 0 && !asked.has(p.number))
        .map((p) => p.number);
    },
    (numbers) => {
      const id = toValue(repoId);
      if (id === undefined || numbers.length === 0) return;
      numbers.forEach((n) => asked.add(n));
      for (let i = 0; i < numbers.length; i += MAX_NUMBERS) {
        void load(id, numbers.slice(i, i + MAX_NUMBERS));
      }
    },
    { immediate: true },
  );

  return { states };
}
