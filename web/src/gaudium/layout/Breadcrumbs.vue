<template>
  <nav v-if="trail.length > 0" class="g-crumbs" :aria-label="$t('gaudium.layout.crumbs.label')">
    <ol class="g-crumbs__list">
      <li v-for="(crumb, index) in trail" :key="index" class="g-crumbs__item">
        <router-link v-if="crumb.to" :to="crumb.to" class="g-crumbs__link">{{ crumb.label }}</router-link>
        <span v-else class="g-crumbs__current" aria-current="page">{{ crumb.label }}</span>
      </li>
    </ol>
  </nav>
</template>

<script lang="ts" setup>
import { useBreadcrumbs } from './useBreadcrumbs';

const trail = useBreadcrumbs();
</script>

<style scoped>
.g-crumbs {
  flex: 1;
  min-width: 0;
}

.g-crumbs__list {
  display: flex;
  align-items: center;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.g-crumbs__item {
  display: flex;
  align-items: center;
  min-width: 0;
  color: var(--g-text-2);
  white-space: nowrap;
}

.g-crumbs__item::before {
  content: '/';
  margin: 0 8px;
  color: var(--g-border-2);
}

.g-crumbs__link,
.g-crumbs__current {
  overflow: hidden;
  text-overflow: ellipsis;
}

.g-crumbs__link {
  color: var(--g-text-2);
  text-decoration: none;
}

.g-crumbs__link:hover {
  color: var(--g-text);
  text-decoration: underline;
}

.g-crumbs__link:focus-visible {
  border-radius: 4px;
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-crumbs__current {
  color: var(--g-text);
  font-weight: 500;
}

/* Narrow screens keep only the current page. */
@media (max-width: 719.98px) {
  .g-crumbs__item:not(:last-child) {
    display: none;
  }

  .g-crumbs__item::before {
    content: none;
  }
}
</style>
