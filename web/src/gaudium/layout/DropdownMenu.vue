<template>
  <div ref="root" class="g-dmenu" @keydown="onKeydown">
    <button
      ref="trigger"
      type="button"
      class="g-dmenu__trigger"
      :class="triggerClass"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      :aria-label="label"
      :title="label"
      @click="toggle"
    >
      <slot name="trigger" />
    </button>
    <div
      v-if="open"
      :id="menuId"
      ref="menu"
      class="g-dmenu__panel"
      role="menu"
      :aria-label="label"
      @click="onItemClick"
    >
      <slot :close="close" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { onClickOutside } from '@vueuse/core';
import { nextTick, ref, useId, useTemplateRef } from 'vue';

// A button that opens a menu below it. The menu items are the slot's elements with a
// role="menuitem…"; arrows move between them, Esc and a click outside close the menu, and
// choosing an item closes it.
defineProps<{
  label: string;
  triggerClass?: string;
}>();

const open = ref(false);
const menuId = useId();
const root = useTemplateRef<HTMLElement>('root');
const trigger = useTemplateRef<HTMLButtonElement>('trigger');
const menu = useTemplateRef<HTMLElement>('menu');

function items(): HTMLElement[] {
  return [...(menu.value?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
}

async function toggle() {
  open.value = !open.value;
  if (open.value) {
    await nextTick();
    items()[0]?.focus();
  }
}

function close(returnFocus = true) {
  if (!open.value) return;
  open.value = false;
  if (returnFocus) trigger.value?.focus();
}

function onItemClick(event: MouseEvent) {
  if ((event.target as HTMLElement).closest('[role^="menuitem"]')) close(false);
}

function onKeydown(event: KeyboardEvent) {
  if (!open.value) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    close();
    return;
  }
  const list = items();
  const current = list.indexOf(document.activeElement as HTMLElement);
  const next = {
    ArrowDown: (current + 1) % list.length,
    ArrowUp: (current - 1 + list.length) % list.length,
    Home: 0,
    End: list.length - 1,
  }[event.key];
  if (next === undefined || list.length === 0) return;
  event.preventDefault();
  list[next].focus();
}

onClickOutside(root, () => close(false));
</script>

<style scoped>
.g-dmenu {
  position: relative;
  flex: 0 0 auto;
}

.g-dmenu__trigger {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--g-border);
  border-radius: 9px;
  background: var(--g-surface);
  color: var(--g-text-2);
  cursor: pointer;
}

.g-dmenu__trigger:hover {
  background: var(--g-hover);
  color: var(--g-text);
}

.g-dmenu__trigger:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-dmenu__panel {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 30;
  width: 260px;
  max-width: calc(100vw - 24px);
  padding: 6px;
  border: 1px solid var(--g-border);
  border-radius: 12px;
  background: var(--g-surface);
  box-shadow: var(--g-shadow-lg);
  color: var(--g-text);
}

.g-dmenu__panel :deep([role^='menuitem']) {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--g-text);
  font: inherit;
  font-weight: 500;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}

.g-dmenu__panel :deep([role^='menuitem']:hover),
.g-dmenu__panel :deep([role^='menuitem']:focus-visible) {
  background: var(--g-hover);
  outline: none;
}

.g-dmenu__panel :deep([role^='menuitem']:focus-visible) {
  box-shadow: inset 0 0 0 2px var(--g-focus);
}

.g-dmenu__panel :deep([role='separator']) {
  margin: 6px 0;
  border: 0;
  border-top: 1px solid var(--g-border);
}
</style>
