import type { Pipeline } from '~/lib/api/types';

export type SpecialState = 'blocked' | 'declined' | 'error' | 'superseded';

// The states that change what the pipeline page shows first.
export function specialState(pipeline: Pipeline): SpecialState | undefined {
  if (pipeline.status === 'blocked') return 'blocked';
  if (pipeline.status === 'declined') return 'declined';
  if (pipeline.status === 'error' && (pipeline.workflows ?? []).length === 0) return 'error';
  if (pipeline.status === 'killed' && (pipeline.cancel_info?.superseded_by ?? 0) > 0) return 'superseded';
  return undefined;
}
