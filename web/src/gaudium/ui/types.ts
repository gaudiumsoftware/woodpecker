import type { RouteLocationRaw } from 'vue-router';

export interface TabItem {
  label: string;
  to: RouteLocationRaw;
  count?: number;
  countTone?: 'bad';
  // Active only on its own route, not on the routes nested under it (the first tab of a section).
  exact?: boolean;
}

export interface TableColumn {
  key: string;
  label: string;
  align?: 'right';
  width?: string;
}

export interface SegmentOption {
  value: string;
  label: string;
  count?: number;
}
