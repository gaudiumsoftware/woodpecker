import type { RouteLocationRaw } from 'vue-router';

export interface TabItem {
  label: string;
  to: RouteLocationRaw;
  count?: number;
  countTone?: 'bad';
}
