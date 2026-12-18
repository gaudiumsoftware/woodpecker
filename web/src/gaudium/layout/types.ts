import type { RouteLocationRaw } from 'vue-router';

import type { IconNames } from '~/components/atomic/Icon.vue';

// An entry of a side menu (settings, admin, organization, account).
export interface NavItem {
  label: string;
  to: RouteLocationRaw;
  icon?: IconNames;
  // Shown at the right only when given (0 included).
  count?: number;
  // Text of a warning dot at the right (the reason, read by screen readers).
  attention?: string;
  // Other route names under which this entry is the current one (a forge under "Forges").
  activeNames?: string[];
}
