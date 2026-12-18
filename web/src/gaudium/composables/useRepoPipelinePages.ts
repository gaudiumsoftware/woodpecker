import { computed } from 'vue';
import type { Ref } from 'vue';

import type { Repo } from '~/lib/api/types';
import { usePipelineStore } from '~/store/pipelines';

// Older pages of the repository pipelines, into the upstream pipeline store (as the upstream
// RepoPipelines view does). The repository wrapper loads the first page; the store keeps the
// pipelines live from the event stream.
export function useRepoPipelinePages(repo: Ref<Repo>) {
  const pipelineStore = usePipelineStore();
  let page = 1;

  async function loadMore() {
    page += 1;
    await pipelineStore.loadRepoPipelines(repo.value.id, page);
  }

  return {
    loading: computed(() => pipelineStore.loading),
    hasMore: computed(() => pipelineStore.hasMore),
    loadMore,
  };
}
