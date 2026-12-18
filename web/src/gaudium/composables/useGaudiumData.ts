import { onScopeDispose, shallowRef, toValue, watch } from 'vue';
import type { MaybeRefOrGetter, ShallowRef } from 'vue';

import useApiClient from '~/compositions/useApiClient';
import { usePipelineStore } from '~/store/pipelines';

import { getRecentRepoStatuses, getRepoInsights } from '../lib/gaudium-api';
import type { RepoInsights, RepoRecent } from '../lib/gaudium-api';

// Wait for a burst of updates to settle before asking again, so a pipeline with many steps
// costs one request instead of one per event.
export const REFRESH_DEBOUNCE_MS = 2000;

// The aggregated data has no live updates of its own. The upstream event stream (opened once in
// main.ts by useEvents) puts every pipeline update into the pipeline store; a relevant update
// whose status changed reloads the data. Coming back online, or back to a hidden tab, stands in
// for "the stream reconnected": events may have been missed meanwhile.
function refreshOnUpdates(isRelevant: (repoId: number) => boolean, reload: () => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      reload();
    }, REFRESH_DEBOUNCE_MS);
  };

  // The callback runs before the action, so the store still holds the previous version.
  const stopStore = usePipelineStore().$onAction(({ name, args, store }) => {
    if (name !== 'setPipeline') return;
    const [repoId, pipeline] = args;
    if (!isRelevant(repoId)) return;
    const previous = store.pipelines.get(repoId)?.get(pipeline.number);
    if (previous?.status === pipeline.status) return;
    schedule();
  }, true);

  let wasHidden = document.visibilityState === 'hidden';
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      wasHidden = true;
    } else if (wasHidden) {
      wasHidden = false;
      schedule();
    }
  };
  window.addEventListener('online', schedule);
  document.addEventListener('visibilitychange', onVisibility);

  onScopeDispose(() => {
    stopStore();
    clearTimeout(timer);
    window.removeEventListener('online', schedule);
    document.removeEventListener('visibilitychange', onVisibility);
  });
}

// Runs `load` and keeps only the answer of the latest call; a failure becomes `null`.
function latest<T>(target: ShallowRef<T | null>) {
  let call = 0;
  return async (load: () => Promise<T | null>) => {
    const current = ++call;
    let value: T | null;
    try {
      value = await load();
    } catch {
      value = null;
    }
    if (current === call) target.value = value;
  };
}

// Last 10 pipelines and median duration of every repository of the user, in one request.
export function useRepoStatuses() {
  const statuses = shallowRef<Map<number, RepoRecent> | null>(null);
  const apply = latest(statuses);
  const reload = async () =>
    apply(async () => new Map((await getRecentRepoStatuses(useApiClient())).map((repo) => [repo.repo_id, repo])));

  void reload();
  refreshOnUpdates(
    () => true,
    () => void reload(),
  );

  return { statuses, reload };
}

// Metrics and failing steps of one repository; follows `repoId`.
export function useRepoInsights(repoId: MaybeRefOrGetter<number | undefined>) {
  const insights = shallowRef<RepoInsights | null>(null);
  const apply = latest(insights);
  const reload = async () => {
    const id = toValue(repoId);
    await apply(async () => (id === undefined ? null : getRepoInsights(useApiClient(), id)));
  };

  watch(() => toValue(repoId), reload, { immediate: true });
  refreshOnUpdates(
    (id) => id === toValue(repoId),
    () => void reload(),
  );

  return { insights, reload };
}
