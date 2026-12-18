import type { InjectionKey } from 'vue';

// Given by the admin frame to its sections: call it after a user or organization is created or
// deleted, so the counts of the side menu follow.
export const RELOAD_ADMIN_COUNTS: InjectionKey<() => void> = Symbol('gaudium:admin-counts');

// Given by the admin frame to the queue section, which polls the queue anyway: it hands over the
// number of tasks it sees, so the menu's queue count does not go stale.
export const SET_ADMIN_QUEUE_COUNT: InjectionKey<(count: number) => void> = Symbol('gaudium:admin-queue-count');
