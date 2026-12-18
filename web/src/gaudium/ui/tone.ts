import { pipelineStatusColors } from '~/components/repo/pipeline/pipeline-status';
import type { PipelineStatus } from '~/lib/api/types';

export interface StripItem {
  status: PipelineStatus;
  title: string;
}

export type StatusTone = 'ok' | 'bad' | 'run' | 'warn' | 'idle';

const TONES = { green: 'ok', red: 'bad', blue: 'run', orange: 'warn', gray: 'idle' } as const;

// The upstream color of each status, in the names of the Gaudium tokens (--g-ok, --g-bad, ...).
export function statusTone(status: PipelineStatus): StatusTone {
  return TONES[pipelineStatusColors[status]];
}
