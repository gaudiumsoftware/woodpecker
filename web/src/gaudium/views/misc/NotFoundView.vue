<template>
  <div class="g-nf">
    <section class="g-nf__card" aria-labelledby="g-nf-title">
      <p class="g-nf__code" aria-hidden="true">{{ STATUS_CODE }}</p>
      <h1 id="g-nf-title" class="g-nf__title">{{ $t('gaudium.not_found.title') }}</h1>
      <i18n-t keypath="gaudium.not_found.description" tag="p" class="g-nf__text">
        <template #path>
          <code class="g-nf__path">{{ route.path }}</code>
        </template>
      </i18n-t>
      <div class="g-nf__actions">
        <GButton :text="$t('back')" @click="router.back()" />
        <router-link replace :to="{ name: 'home' }" class="g-nf__home">{{ $t('not_found.back_home') }}</router-link>
      </div>
    </section>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import { useWPTitle } from '~/compositions/useWPTitle';

import GButton from '../../ui/GButton.vue';

// Not found (upstream views/NotFound.vue): the path that matched no route and the way home.
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const STATUS_CODE = 404;

useWPTitle(computed(() => [t('gaudium.not_found.title')]));
</script>

<style scoped>
.g-nf {
  display: grid;
  place-items: center;
  flex: 1;
  padding: 48px 16px;
  background-image: radial-gradient(var(--g-grid) 1px, transparent 1px);
  background-size: 16px 16px;
}

.g-nf__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: min(100%, 420px);
  padding: 32px 28px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow);
  text-align: center;
}

.g-nf__code {
  margin: 0;
  color: var(--g-text-3);
  font-family: var(--font-mono);
  font-size: 56px;
  font-weight: 700;
  line-height: 1;
}

.g-nf__title {
  margin: 0;
  color: var(--g-text);
  font-size: 22px;
  font-weight: 600;
}

.g-nf__text {
  margin: 0;
  color: var(--g-text-2);
  font-size: 14px;
}

.g-nf__path {
  font-family: var(--font-mono);
  font-size: 13px;
  overflow-wrap: anywhere;
}

.g-nf__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
}

.g-nf__home {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 14px;
  border-radius: var(--g-radius);
  background: var(--g-primary);
  color: var(--g-on-primary);
  font-weight: 500;
}

.g-nf__home:hover {
  background: var(--g-primary-hover);
}

.g-nf__home:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}
</style>
