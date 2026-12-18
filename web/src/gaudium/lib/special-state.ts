import type { Pipeline } from '~/lib/api/types';

export type SpecialState = 'blocked' | 'declined' | 'error';

// The states that change what the pipeline page shows first. A pipeline canceled by a newer one is
// named in the header instead, which every tab shows.
export function specialState(pipeline: Pipeline): SpecialState | undefined {
  if (pipeline.status === 'blocked') return 'blocked';
  if (pipeline.status === 'declined') return 'declined';
  if (pipeline.status === 'error' && (pipeline.workflows ?? []).length === 0) return 'error';
  return undefined;
}
