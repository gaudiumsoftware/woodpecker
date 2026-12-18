<template>
  <Teleport to="body">
    <div v-if="open" class="g-dialog" @mousedown.self="close" @keydown="onKeydown">
      <div
        ref="panel"
        class="g-dialog__panel"
        :class="`g-dialog__panel--${size}`"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
      >
        <div class="g-dialog__head">
          <h2 :id="titleId" class="g-dialog__title">{{ title }}</h2>
          <GIconButton icon="close" :label="$t('gaudium.ui.close')" data-dialog-close @click="close" />
        </div>
        <div class="g-dialog__body">
          <slot />
        </div>
        <div v-if="$slots.footer" class="g-dialog__foot">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { nextTick, onBeforeUnmount, useId, useTemplateRef, watch } from 'vue';

import GIconButton from './GIconButton.vue';

const { open, size = 'sm' } = defineProps<{
  open: boolean;
  title: string;
  size?: 'sm' | 'md';
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const titleId = useId();
const panel = useTemplateRef<HTMLElement>('panel');
let trigger: HTMLElement | null = null;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(): HTMLElement[] {
  return [...(panel.value?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
}

function close() {
  emit('update:open', false);
}

// Focus goes to the first field or button after the header's close button, so typing can start
// at once; Tab and Shift+Tab stay inside the dialog.
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation();
    close();
    return;
  }
  if (event.key !== 'Tab') return;
  const items = focusables();
  if (items.length === 0) {
    event.preventDefault();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.value)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function restoreFocus() {
  trigger?.focus();
  trigger = null;
}

watch(
  () => open,
  async (isOpen) => {
    if (isOpen) {
      trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      await nextTick();
      const items = focusables();
      (items.find((el) => !el.hasAttribute('data-dialog-close')) ?? items[0] ?? panel.value)?.focus();
    } else {
      restoreFocus();
    }
  },
  { immediate: true },
);

onBeforeUnmount(restoreFocus);
</script>

<style scoped>
.g-dialog {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: max(72px, 12vh) 16px;
  overflow: auto;
  background: var(--g-overlay);
}

.g-dialog__panel {
  width: 100%;
  max-width: 480px;
  overflow: hidden;
  border: 1px solid var(--g-border);
  border-radius: 16px;
  background: var(--g-surface);
  box-shadow: var(--g-shadow-lg);
  color: var(--g-text);
}

.g-dialog__panel:focus {
  outline: none;
}

.g-dialog__panel--md {
  max-width: 680px;
}

.g-dialog__head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 18px 16px 6px 20px;
}

.g-dialog__title {
  flex: 1;
  margin: 2px 0 0;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.g-dialog__body {
  padding: 6px 20px 18px;
  color: var(--g-text-2);
}

.g-dialog__foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 10px;
  padding: 14px 20px;
  border-top: 1px solid var(--g-border);
  background: var(--g-bg);
}

@media (prefers-reduced-motion: no-preference) {
  .g-dialog {
    animation: g-dialog-fade 0.15s var(--g-ease);
  }
}

@keyframes g-dialog-fade {
  from {
    opacity: 0;
  }
}
</style>
