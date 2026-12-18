import type { InjectionKey } from 'vue';

// Given by the repository settings frame to its sections: call it after a secret or cron is
// created or deleted, so the counts of the side menu follow.
export const RELOAD_SETTINGS_COUNTS: InjectionKey<() => void> = Symbol('gaudium:repo-settings-counts');
