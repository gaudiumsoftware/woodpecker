import { describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import { mergeGaudiumMessages } from './i18n';

function freshI18n() {
  return createI18n({
    legacy: false,
    locale: 'en',
    fallbackLocale: 'en',
    missingWarn: false,
    fallbackWarn: false,
    messages: { en: { repo: { pipeline: { tasks: 'Tasks' } } }, pt: {}, de: {} },
  });
}

describe('mergeGaudiumMessages', () => {
  it('adds the gaudium keys and keeps the keys that were already there', async () => {
    const { global } = freshI18n();

    await mergeGaudiumMessages(global, 'en');

    expect(global.te('gaudium.pipeline.classic_page', 'en')).toBe(true);
    expect(global.t('gaudium.pipeline.classic_page')).toBe('Classic pipeline page');
    expect(global.t('repo.pipeline.tasks')).toBe('Tasks');
  });

  it('merges the Portuguese messages into the pt locale', async () => {
    const { global } = freshI18n();

    await mergeGaudiumMessages(global, 'pt');
    global.locale.value = 'pt';

    expect(global.t('gaudium.pipeline.classic_page')).toBe('Página de pipeline clássica');
  });

  it('leaves a locale without a gaudium file untouched', async () => {
    const { global } = freshI18n();

    await expect(mergeGaudiumMessages(global, 'de')).resolves.toBeUndefined();
    expect(global.getLocaleMessage('de')).toEqual({});
  });
});

describe('upstream locale loading', () => {
  it('keeps the gaudium keys next to the upstream keys after switching languages', async () => {
    const { i18n, setI18nLanguage } = await import('~/compositions/useI18n');
    const { t } = i18n.global;

    await setI18nLanguage('pt');
    expect(t('gaudium.pipeline.classic_page')).toBe('Página de pipeline clássica');
    expect(t('repo.pipeline.tasks')).toBe('Tarefas');

    await setI18nLanguage('en');
    await vi.waitFor(() => expect(t('gaudium.pipeline.classic_page')).toBe('Classic pipeline page'));
    expect(t('repo.pipeline.tasks')).toBe('Tasks');

    await setI18nLanguage('pt');
    expect(t('gaudium.pipeline.classic_page')).toBe('Página de pipeline clássica');
  });
});
