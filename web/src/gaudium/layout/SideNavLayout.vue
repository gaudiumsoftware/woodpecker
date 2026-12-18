<template>
  <div class="g-snl" :class="{ 'g-snl--narrow': narrow }">
    <aside class="g-snl__side">
      <div class="g-snl__head">
        <router-link v-if="back" :to="back.to" class="g-snl__back">
          <Icon name="back" class="g-snl__back-icon" />
          <span>{{ back.label }}</span>
        </router-link>
        <slot name="head">
          <b class="g-snl__title">{{ title }}</b>
          <span v-if="subtitle" class="g-snl__subtitle">{{ subtitle }}</span>
        </slot>
      </div>

      <button
        v-if="narrow"
        type="button"
        class="g-snl__toggle"
        :aria-expanded="menuOpen"
        :aria-controls="navId"
        @click="menuOpen = !menuOpen"
      >
        <span class="g-snl__sr">{{ $t('gaudium.layout.sidenav.open', { title, current: currentLabel }) }}</span>
        <span aria-hidden="true">{{ currentLabel }}</span>
        <Icon name="chevron-down" class="g-snl__chevron" />
      </button>

      <nav v-show="!narrow || menuOpen" :id="navId" class="g-snl__nav" :aria-label="title">
        <RouterLink v-for="(item, index) in items" :key="index" v-slot="{ href, navigate }" :to="item.to" custom>
          <a
            :href="href"
            class="g-snl__item"
            :class="{ 'g-snl__item--on': isCurrent(item) }"
            :aria-current="isCurrent(item) ? 'page' : undefined"
            @click="navigate"
          >
            <Icon v-if="item.icon" :name="item.icon" class="g-snl__icon" />
            <span class="g-snl__label">{{ item.label }}</span>
            <span
              v-if="item.attention"
              class="g-snl__dot"
              role="img"
              :aria-label="item.attention"
              :title="item.attention"
            />
            <em v-if="item.count !== undefined" class="g-snl__count">{{ item.count }}</em>
          </a>
        </RouterLink>
        <slot name="foot" />
      </nav>
    </aside>

    <div class="g-snl__content">
      <slot />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useMediaQuery } from '@vueuse/core';
import { computed, ref, useId, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';

import type { NavItem } from './types';

// The frame of the settings, admin, organization and account areas: a side menu with the
// sections (the one of the current route is marked) and the page beside it. Below 720px the
// menu folds into a button that names the current section.
const { items } = defineProps<{
  title: string;
  subtitle?: string;
  back?: { label: string; to: NavItem['to'] };
  items: NavItem[];
}>();

const route = useRoute();
const router = useRouter();
const navId = useId();
const narrow = useMediaQuery('(max-width: 719.98px)');
const menuOpen = ref(false);

// By route name, not by path prefix: the first section of an area ("" under /admin) would
// otherwise be current on every other section.
function isCurrent(item: NavItem): boolean {
  const name = route.name;
  if (typeof name !== 'string') return false;
  return router.resolve(item.to).name === name || (item.activeNames ?? []).includes(name);
}

const currentLabel = computed(() => (items.find(isCurrent) ?? items[0])?.label ?? '');

// Choosing a section closes the folded menu.
watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
  },
);
</script>

<style scoped>
.g-snl {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  gap: 40px;
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 28px 28px 64px;
}

.g-snl__side {
  position: sticky;
  top: 28px;
  align-self: start;
  min-width: 0;
}

.g-snl__head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 10px 14px;
}

.g-snl__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
  color: var(--g-text-3);
  font-size: 13px;
  text-decoration: none;
}

.g-snl__back:hover {
  color: var(--g-text);
}

.g-snl__back-icon {
  width: 14px;
  height: 14px;
}

.g-snl__title {
  font-size: 15px;
  font-weight: 600;
}

.g-snl__subtitle {
  color: var(--g-text-3);
  font-size: 12px;
}

.g-snl__nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.g-snl__item {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--g-text-2);
  font-weight: 500;
  text-decoration: none;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.g-snl__item:hover {
  background: var(--g-hover);
  color: var(--g-text);
}

.g-snl__back:focus-visible,
.g-snl__item:focus-visible,
.g-snl__toggle:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-snl__item--on {
  background: var(--g-surface-2);
  color: var(--g-text);
}

.g-snl__icon {
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
}

.g-snl__item--on .g-snl__icon {
  color: var(--g-accent);
}

.g-snl__label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-snl__count {
  color: var(--g-text-3);
  font:
    500 11px 'Geist Mono',
    monospace;
  font-style: normal;
}

.g-snl__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--g-warn);
}

.g-snl__content {
  min-width: 0;
  max-width: 1140px;
}

.g-snl__toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border: 1px solid var(--g-border);
  border-radius: 9px;
  background: var(--g-surface);
  color: var(--g-text);
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}

.g-snl__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.g-snl__chevron {
  width: 16px;
  height: 16px;
}

@media (max-width: 1100px) {
  .g-snl {
    grid-template-columns: 200px minmax(0, 1fr);
    gap: 24px;
  }
}

.g-snl--narrow {
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  padding: 16px 16px 48px;
}

.g-snl--narrow .g-snl__side {
  position: static;
}

.g-snl--narrow .g-snl__head {
  padding: 0 0 10px;
}

.g-snl--narrow .g-snl__nav {
  margin-top: 6px;
  padding: 6px;
  border: 1px solid var(--g-border);
  border-radius: 12px;
  background: var(--g-surface);
}
</style>
