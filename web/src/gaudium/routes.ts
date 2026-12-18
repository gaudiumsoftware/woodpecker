import { classicSwitch } from './classic-switch';

// Route components for web/src/router.ts (G-003): the Gaudium pipeline pages, or the upstream ones
// when the user picks "Classic pipeline page". Both levels switch because the header changes too.
export const pipelineWrapper = classicSwitch(
  async (): Promise<unknown> => import('~/views/repo/pipeline/PipelineWrapper.vue'),
  async (): Promise<unknown> => import('./views/PipelineWrapper.vue'),
);

export const pipelinePage = classicSwitch(
  async (): Promise<unknown> => import('~/views/repo/pipeline/Pipeline.vue'),
  async (): Promise<unknown> => import('./views/PipelinePage.vue'),
);
