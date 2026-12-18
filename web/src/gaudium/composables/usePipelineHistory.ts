import type { Ref } from 'vue';
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';

import useApiClient from '~/compositions/useApiClient';
import { encodeQueryString } from '~/lib/api/client';
import type { Pipeline, PipelineStatus } from '~/lib/api/types';
import { WebhookEvents } from '~/lib/api/types/webhook';

import { buildStats } from '../lib/history-stats';
import type { HistoryStats } from '../lib/model';

const HISTORY_SIZE = 20;
const LIST_SIZE = 50;
const PARALLEL = 4;
const FINISHED: PipelineStatus[] = ['success', 'failure', 'error', 'killed'];

// A finished pipeline does not change, so its history holds for the whole session.
const cache = new Map<string, Promise<HistoryStats>>();

async function pooled<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// The upstream getPipelineList/getPipeline report every error to the user; the history is an
// extra, so it asks the same endpoints quietly.
async function load(repoId: number, pipeline: Pipeline): Promise<HistoryStats> {
  const api = useApiClient();
  const scope = pipeline.event === WebhookEvents.PullRequest ? { ref: pipeline.ref } : { branch: pipeline.branch };
  const query = encodeQueryString({ ...scope, events: pipeline.event, perPage: LIST_SIZE });
  const list = (await api._get(`/api/repos/${repoId}/pipelines?${query}`, { silent: true })) as Pipeline[];

  const previous = list
    .filter((p) => p.number < pipeline.number && FINISHED.includes(p.status))
    .sort((a, b) => b.number - a.number)
    .slice(0, HISTORY_SIZE);
  const history = await pooled(
    previous,
    PARALLEL,
    async (p) => (await api._get(`/api/repos/${repoId}/pipelines/${p.number}`, { silent: true })) as Pipeline,
  );
  return buildStats(history);
}

async function afterFirstPaint(): Promise<void> {
  await new Promise<void>((resolve) => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => resolve(), { timeout: 2000 });
    } else {
      setTimeout(resolve, 0);
    }
  });
}

export function usePipelineHistory(repoId: Ref<number>, pipeline: Ref<Pipeline | undefined>) {
  const stats = shallowRef<HistoryStats>();
  const loading = ref(false);
  let ready = false;
  let active: string | undefined;

  async function refresh() {
    const current = pipeline.value;
    if (!ready || !current) return;
    const key = `${repoId.value}:${current.number}`;
    active = key;

    let request = cache.get(key);
    if (!request) {
      request = load(repoId.value, current);
      cache.set(key, request);
    }
    stats.value = undefined;
    loading.value = true;
    try {
      const result = await request;
      if (active === key) stats.value = result;
    } catch (error) {
      cache.delete(key);
      console.warn('pipeline history unavailable', error);
    } finally {
      if (active === key) loading.value = false;
    }
  }

  onMounted(async () => {
    await afterFirstPaint();
    if (active === 'unmounted') return;
    ready = true;
    await refresh();
  });
  onBeforeUnmount(() => {
    active = 'unmounted';
  });
  watch([repoId, () => pipeline.value?.number], () => void refresh());

  return { stats, loading };
}
