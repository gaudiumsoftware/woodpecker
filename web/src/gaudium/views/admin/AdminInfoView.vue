<template>
  <div class="g-admin">
    <PageHeader :title="$t('info')" />

    <GCard>
      <div class="g-info">
        <WoodpeckerLogo class="g-info__logo" aria-hidden="true" />
        <div class="g-info__text">
          <i18n-t keypath="running_version" tag="p" class="g-info__version" data-info="version">
            <b class="g-info__mono">{{ version ?? '—' }}</b>
          </i18n-t>
          <i18n-t keypath="gaudium.admin.info.upstream" tag="p" class="g-info__sub" data-info="upstream">
            <template #commit>
              <a :href="commitUrl" target="_blank" rel="noopener noreferrer" class="g-info__link g-info__mono">
                {{ upstream.commit }}
              </a>
            </template>
            <template #date>
              <time :datetime="upstream.date">{{ syncDate }}</time>
            </template>
          </i18n-t>
          <p class="g-info__sub" data-info="host">{{ host }}</p>
        </div>
      </div>
    </GCard>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import WoodpeckerLogo from '~/assets/logo.svg?component';
import useConfig from '~/compositions/useConfig';
import { useWPTitle } from '~/compositions/useWPTitle';

import PageHeader from '../../layout/PageHeader.vue';
import GCard from '../../ui/GCard.vue';
import upstream from '../../upstream.json';

// The admin Info (upstream AdminInfo.vue): the running version and, in place of the upstream
// update check (useVersion, which asks woodpecker-ci.org and always finds a fork "outdated"), the
// upstream commit this fork was last synced to. The sync updates upstream.json (.gaudium/SYNC.md).
const { version } = useConfig();
const { t, locale } = useI18n();

const host = window.location.host;
const commitUrl = `https://github.com/${upstream.repository}/commit/${upstream.commit}`;
const syncDate = computed(() =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${upstream.date}T00:00:00Z`),
  ),
);

useWPTitle(computed(() => [t('info'), t('admin.settings.settings')]));
</script>

<style scoped>
.g-admin {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.g-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px;
}

.g-info__logo {
  flex-shrink: 0;
  width: 84px;
  height: 75px;
  fill: var(--g-text-3);
}

.g-info__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-width: min(100%, 240px);
}

.g-info__version {
  margin: 0;
  color: var(--g-text);
  font-size: 20px;
  line-height: 28px;
}

.g-info__mono {
  font-family: var(--font-mono), monospace;
}

.g-info__sub {
  margin: 0;
  color: var(--g-text-3);
  font-size: 13px;
  line-height: 19px;
  overflow-wrap: anywhere;
}

.g-info__link {
  color: var(--g-accent-text);
}

.g-info__link:hover {
  text-decoration: underline;
}

.g-info__link:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}
</style>
