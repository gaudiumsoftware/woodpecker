import type { Composer } from 'vue-i18n';

type Messages = Parameters<Composer['mergeLocaleMessage']>[1];

const loaders = import.meta.glob<{ default: Messages }>('./locales/*.json');

// Receives the composer instead of importing ~/compositions/useI18n, which calls this function.
export async function mergeGaudiumMessages(
  composer: Pick<Composer, 'mergeLocaleMessage'>,
  locale: string,
): Promise<void> {
  const path = `./locales/${locale}.json`;
  if (!(path in loaders)) {
    return;
  }

  const messages = await loaders[path]();
  composer.mergeLocaleMessage(locale, messages.default);
}
