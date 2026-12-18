import { useI18n } from 'vue-i18n';

import type { PipelineStatus } from '~/lib/api/types';

// The upstream words for each status, with the keys spelled out for the i18n lint.
export function useStatusText(): (status: PipelineStatus) => string {
  const { t } = useI18n();
  return (status) =>
    ({
      blocked: t('repo.pipeline.status.blocked'),
      declined: t('repo.pipeline.status.declined'),
      error: t('repo.pipeline.status.error'),
      failure: t('repo.pipeline.status.failure'),
      killed: t('repo.pipeline.status.killed'),
      pending: t('repo.pipeline.status.pending'),
      running: t('repo.pipeline.status.running'),
      skipped: t('repo.pipeline.status.skipped'),
      canceled: t('repo.pipeline.status.canceled'),
      started: t('repo.pipeline.status.started'),
      success: t('repo.pipeline.status.success'),
    })[status];
}
