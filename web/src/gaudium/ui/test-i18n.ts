import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';

import gaudiumEn from '../locales/en.json';

// The English messages, upstream and Gaudium, for the kit's component tests.
export const testI18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });
