import { onScopeDispose, shallowRef, toValue, watch } from 'vue';
import type { MaybeRefOrGetter, ShallowRef } from 'vue';

import useApiClient from '~/compositions/useApiClient';

import { getRecentRepoStatuses, getRepoInsights } from '../lib/gaudium-api';
import type { RepoInsights, RepoRecent } from '../lib/gaudium-api';

// The aggregated data has no live updates of its own. While a screen shows it, a stream
// connection is kept open, and every reconnect (after a network drop or a server restart, when
// events may have been missed) reloads it. The upstream connection opened in main.ts is not
// reachable from here, so this one is separate and closes with the last screen that uses it.
const reconnectListeners = new Set<() => void>();
let stream: EventSource | undefined;

function onStreamReconnect(listener: () => void): void {
  reconnectListeners.add(listener);
  if (!stream) {
    let opened = false;
    stream = useApiClient().on(() => undefined);
    stream.onopen = () => {
      if (opened) reconnectListeners.forEach((reload) => reload());
      opened = true;
    };
  }
  onScopeDispose(() => {
    reconnectListeners.delete(listener);
    if (reconnectListeners.size === 0) {
      stream?.close();
      stream = undefined;
    }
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
  onStreamReconnect(() => void reload());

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
  onStreamReconnect(() => void reload());

  return { insights, reload };
}
