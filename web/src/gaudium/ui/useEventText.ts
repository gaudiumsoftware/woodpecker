import { useI18n } from 'vue-i18n';

import type { WebhookEvents } from '~/lib/api/types';

// The upstream words for each pipeline event, with the keys spelled out for the i18n lint.
export function useEventText(): (event: WebhookEvents) => string {
  const { t } = useI18n();
  return (event) => {
    const texts: Record<string, string> = {
      push: t('repo.pipeline.event.push'),
      tag: t('repo.pipeline.event.tag'),
      pull_request: t('repo.pipeline.event.pr'),
      pull_request_closed: t('repo.pipeline.event.pr_closed'),
      pull_request_metadata: t('repo.pipeline.event.pr_metadata'),
      deployment: t('repo.pipeline.event.deploy'),
      cron: t('repo.pipeline.event.cron'),
      manual: t('repo.pipeline.event.manual'),
      release: t('repo.pipeline.event.release'),
    };
    return texts[event] ?? event;
  };
}
