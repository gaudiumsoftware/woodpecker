import type { InjectionKey } from 'vue';

// Given by the admin frame to its sections: call it after a user or organization is created or
// deleted, so the counts of the side menu follow.
export const RELOAD_ADMIN_COUNTS: InjectionKey<() => void> = Symbol('gaudium:admin-counts');
