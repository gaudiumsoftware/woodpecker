<template>
  <div class="g-app">
    <router-view v-if="layout === 'blank'" />
    <template v-else>
      <TopBar />
      <main class="g-app__main">
        <div id="scroll-component" class="g-app__scroll">
          <router-view />
        </div>
        <FeedPanel />
      </main>
    </template>
    <notifications position="bottom right" />
  </div>
</template>

<script lang="ts" setup>
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import useApiClient from '~/compositions/useApiClient';
import useNotifications from '~/compositions/useNotifications';

import FeedPanel from '../layout/FeedPanel.vue';
import TopBar from '../layout/TopBar.vue';

// The root of the app, in place of the upstream App.vue: the same layouts, error handler,
// notifications and `lang` attribute, with the Gaudium top bar and feed. Keep in step with
// web/src/App.vue (G-008 watches it).
const route = useRoute();
const apiClient = useApiClient();
const { notify } = useNotifications();
const i18n = useI18n();

// eslint-disable-next-line promise/prefer-await-to-callbacks
apiClient.setErrorHandler((err) => {
  if (err.status === 404) {
    notify({ title: i18n.t('errors.not_found'), type: 'error' });
    return;
  }
  notify({ title: err.message || i18n.t('unknown_error'), type: 'error' });
});

const layout = computed(() => route.meta.layout ?? 'default');

const { locale } = useI18n();
watch(
  locale,
  () => {
    document.documentElement.setAttribute('lang', locale.value);
  },
  { immediate: true },
);
</script>

<style scoped>
.g-app {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  margin: 0 auto;
  background: var(--g-bg);
  color: var(--g-text);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

.g-app__main {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
}

/* The upstream infinite scroll listens on #scroll-component. No horizontal page scroll: wide
   content (tables, logs) scrolls inside its own box. */
.g-app__scroll {
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  min-width: 0;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-gutter: stable;
}
</style>
