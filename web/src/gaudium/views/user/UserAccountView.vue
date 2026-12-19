<template>
  <div class="g-acc">
    <PageHeader :title="$t('user.settings.general.general')" :description="$t('gaudium.account.general.description')" />

    <GCard :title="$t('gaudium.account.general.appearance')">
      <div class="g-acc__stack">
        <div class="g-acc__field">
          <GField :label="$t('user.settings.general.language')">
            <GSelect v-model="selectedLocale" :options="localeOptions" data-field="language" />
          </GField>
          <i18n-t keypath="help_translating" tag="p" class="g-acc__help" scope="global">
            <a
              rel="noopener noreferrer"
              href="https://translate.woodpecker-ci.org/projects/woodpecker-ci/ui/"
              target="_blank"
              class="g-acc__link"
            >
              {{ $t('weblate') }}
            </a>
          </i18n-t>
        </div>

        <div class="g-acc__field">
          <span class="g-acc__label" aria-hidden="true">{{ $t('user.settings.general.theme.theme') }}</span>
          <GRadioCards
            v-model="storeTheme"
            :options="themeOptions"
            :label="$t('user.settings.general.theme.theme')"
            class="g-acc__themes"
            data-field="theme"
          />
        </div>
      </div>
    </GCard>

    <GCard :title="$t('user.settings.general.pipeline_logs.pipeline_logs')">
      <GCheckbox
        v-model="collapseLogGroupsByDefault"
        :label="$t('user.settings.general.pipeline_logs.collapse_groups.collapse')"
        :description="$t('user.settings.general.pipeline_logs.collapse_groups.desc')"
        data-field="collapse"
      />
    </GCard>

    <p class="g-acc__note">
      <Icon name="info" class="g-acc__note-icon" />
      <span>{{ $t('gaudium.account.general.browser_only') }}</span>
    </p>
  </div>
</template>

<script lang="ts" setup>
import { useStorage } from '@vueuse/core';
import { SUPPORTED_LOCALES } from 'virtual:vue-i18n-supported-locales';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import type { RadioOption, SelectOption } from '~/components/form/form.types';
import { setI18nLanguage } from '~/compositions/useI18n';
import { useTheme } from '~/compositions/useTheme';
import useUserConfig from '~/compositions/useUserConfig';
import { useWPTitle } from '~/compositions/useWPTitle';

import PageHeader from '../../layout/PageHeader.vue';
import GCard from '../../ui/GCard.vue';
import GCheckbox from '../../ui/form/GCheckbox.vue';
import GField from '../../ui/form/GField.vue';
import GRadioCards from '../../ui/form/GRadioCards.vue';
import GSelect from '../../ui/form/GSelect.vue';

// The account preferences (upstream UserGeneral.vue): language, theme and how finished step logs
// open, each applied and stored in this browser at once, where upstream stores them. The classic
// pipeline page switch is gone with the classic page.
const { locale, t } = useI18n();
const { storeTheme } = useTheme();
const { userConfig, setUserConfig } = useUserConfig();

const localeOptions = computed<SelectOption[]>(() =>
  SUPPORTED_LOCALES.map((supported) => ({
    value: supported,
    text: new Intl.DisplayNames(supported, { type: 'language' }).of(supported) ?? supported,
  })),
);

const storedLocale = useStorage('woodpecker:locale', locale.value);

async function switchLocale(value: string) {
  await setI18nLanguage(value);
  storedLocale.value = value;
}

const selectedLocale = computed<string>({
  get: () => storedLocale.value,
  set: (value) => {
    void switchLocale(value);
  },
});

const themeOptions = computed<RadioOption[]>(() => [
  { value: 'auto', text: t('user.settings.general.theme.auto') },
  { value: 'light', text: t('user.settings.general.theme.light') },
  { value: 'dark', text: t('user.settings.general.theme.dark') },
]);

const collapseLogGroupsByDefault = computed<boolean>({
  get: () => userConfig.value.collapseLogGroupsByDefault,
  set: (value) => setUserConfig('collapseLogGroupsByDefault', value),
});

useWPTitle(computed(() => [t('user.settings.general.general'), t('user.settings.settings')]));
</script>

<style scoped>
.g-acc {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.g-acc__stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.g-acc__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-width: 520px;
}

.g-acc__label {
  color: var(--g-text);
  font-size: 13px;
  font-weight: 500;
}

.g-acc__help {
  margin: 0;
  color: var(--g-text-3);
  font-size: 13px;
  line-height: 19px;
}

.g-acc__link {
  color: var(--g-accent-text);
  text-decoration: underline;
}

.g-acc__link:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-acc .g-acc__themes {
  flex-flow: row wrap;
}

.g-acc__themes :deep(.g-radios__card) {
  flex: 1 1 120px;
}

.g-acc__note {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--g-text-3);
  font-size: 13px;
}

.g-acc__note-icon {
  width: 16px;
  height: 16px;
}
</style>
