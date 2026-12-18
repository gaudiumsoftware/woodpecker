<template>
  <div ref="root" class="g-restart" @keydown.esc="closeAndFocusToggle" @focusout="closeWhenFocusLeaves">
    <Button
      :class="{ 'g-restart__main': canRestartFailed }"
      :text="$t('repo.pipeline.actions.restart')"
      :is-loading="isRestarting"
      :disabled="isRestartingFailed"
      data-test="restart"
      @click="emit('restart')"
    />
    <template v-if="canRestartFailed">
      <Button
        class="g-restart__toggle"
        start-icon="chevron-down"
        :title="$t('gaudium.pipeline.restart.options')"
        :aria-label="$t('gaudium.pipeline.restart.options')"
        aria-haspopup="menu"
        :aria-expanded="isMenuOpen"
        :aria-controls="isMenuOpen ? menuId : undefined"
        :is-loading="isRestartingFailed"
        :disabled="isRestarting"
        data-test="restart-options"
        @click="toggleMenu"
        @keydown.down.prevent="openMenu"
      />
      <div
        v-if="isMenuOpen"
        :id="menuId"
        role="menu"
        class="g-restart__menu"
        :aria-label="$t('gaudium.pipeline.restart.options')"
      >
        <button ref="item" type="button" role="menuitem" class="g-restart__item" @click="restartFailed">
          <span class="g-restart__title">{{ $t('gaudium.pipeline.restart.failed') }}</span>
          <span class="g-restart__desc">{{ $t('gaudium.pipeline.restart.failed_desc') }}</span>
        </button>
      </div>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { onClickOutside } from '@vueuse/core';
import { nextTick, ref, useId, useTemplateRef } from 'vue';

import Button from '~/components/atomic/Button.vue';

defineProps<{
  canRestartFailed: boolean;
  isRestarting?: boolean;
  isRestartingFailed?: boolean;
}>();

const emit = defineEmits<{
  (event: 'restart'): void;
  (event: 'restartFailed'): void;
}>();

const menuId = useId();
const isMenuOpen = ref(false);
const root = useTemplateRef('root');
const item = useTemplateRef('item');

onClickOutside(root, () => {
  isMenuOpen.value = false;
});

async function openMenu() {
  isMenuOpen.value = true;
  await nextTick();
  item.value?.focus();
}

async function toggleMenu() {
  if (isMenuOpen.value) {
    isMenuOpen.value = false;
    return;
  }
  await openMenu();
}

function closeAndFocusToggle() {
  if (!isMenuOpen.value) {
    return;
  }
  isMenuOpen.value = false;
  root.value?.querySelector<HTMLElement>('.g-restart__toggle')?.focus();
}

// Tab moves focus to another control. A null target is a click, which onClickOutside handles,
// and Safari does not focus a clicked button, so closing on it would reopen the menu on the toggle.
function closeWhenFocusLeaves(event: FocusEvent) {
  const next = event.relatedTarget;
  if (next instanceof Node && !root.value?.contains(next)) {
    isMenuOpen.value = false;
  }
}

function restartFailed() {
  isMenuOpen.value = false;
  emit('restartFailed');
}
</script>

<style scoped>
.g-restart {
  position: relative;
  display: flex;
  flex-shrink: 0;
}

.g-restart__main {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.g-restart__toggle {
  border-left-width: 0;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
  padding-right: 4px;
  padding-left: 4px;
}

.g-restart__menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 20;
  width: 18rem;
  max-width: calc(100vw - 32px);
  padding: 4px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-lg);
}

.g-restart__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: var(--g-radius-sm);
  color: var(--g-text);
  text-align: left;
  cursor: pointer;
}

.g-restart__item:hover,
.g-restart__item:focus-visible {
  background: var(--g-surface-2);
}

.g-restart__item:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-restart__title {
  font-weight: 500;
}

.g-restart__desc {
  color: var(--g-text-2);
  font-size: 12px;
  line-height: 1.4;
}
</style>
