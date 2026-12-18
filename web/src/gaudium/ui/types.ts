import type { RouteLocationRaw } from 'vue-router';

export interface TabItem {
  label: string;
  to: RouteLocationRaw;
  count?: number;
  countTone?: 'bad';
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
