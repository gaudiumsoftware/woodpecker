import type { RouteComponent, RouteRecordRaw } from 'vue-router';

// Loaders return `unknown` because, outside a .vue file, the type-aware lint sees `import('x.vue')`
// as `any`.
type Loader = () => Promise<unknown>;

// The Gaudium view of each upstream route, by route name, or by full path for the wrappers that
// have no name. Only the upstream components that draw no screen stay (the wrappers that just render
// their children and the redirects of deprecated paths); route-map.test.ts fails for any other route
// without an entry here, so a route the upstream adds does not slip through with the old screen.
export const GAUDIUM_VIEWS: Record<string, Loader> = {
  '/repos/:repoId': async (): Promise<unknown> => import('../views/repo/RepoLayout.vue'),
  repo: async (): Promise<unknown> => import('../views/repo/RepoPipelinesView.vue'),
  'repo-branches': async (): Promise<unknown> => import('../views/repo/RepoBranchesView.vue'),
  'repo-branch': async (): Promise<unknown> => import('../views/repo/RepoBranchView.vue'),
  'repo-pull-requests': async (): Promise<unknown> => import('../views/repo/RepoPullRequestsView.vue'),
  'repo-pull-request': async (): Promise<unknown> => import('../views/repo/RepoPullRequestView.vue'),
  'repo-manual': async (): Promise<unknown> => import('../views/repo/RepoManualView.vue'),
  '/repos/:repoId/settings': async (): Promise<unknown> => import('../views/repo-settings/RepoSettingsLayout.vue'),
  'repo-settings': async (): Promise<unknown> => import('../views/repo-settings/ProjectView.vue'),
  'repo-settings-secrets': async (): Promise<unknown> => import('../views/repo-settings/SecretsView.vue'),
  'repo-settings-registries': async (): Promise<unknown> => import('../views/repo-settings/RegistriesView.vue'),
  'repo-settings-crons': async (): Promise<unknown> => import('../views/repo-settings/CronsView.vue'),
  'repo-settings-badge': async (): Promise<unknown> => import('../views/repo-settings/BadgeView.vue'),
  'repo-settings-extensions': async (): Promise<unknown> => import('../views/repo-settings/ExtensionsView.vue'),
  'repo-settings-actions': async (): Promise<unknown> => import('../views/repo-settings/ActionsView.vue'),
  '/admin': async (): Promise<unknown> => import('../views/admin/AdminLayout.vue'),
  'admin-settings': async (): Promise<unknown> => import('../views/admin/AdminInfoView.vue'),
  'admin-settings-secrets': async (): Promise<unknown> => import('../views/admin/AdminSecretsView.vue'),
  'admin-settings-registries': async (): Promise<unknown> => import('../views/admin/AdminRegistriesView.vue'),
  'admin-settings-repos': async (): Promise<unknown> => import('../views/admin/AdminReposView.vue'),
  'admin-settings-users': async (): Promise<unknown> => import('../views/admin/AdminUsersView.vue'),
  'admin-settings-orgs': async (): Promise<unknown> => import('../views/admin/AdminOrgsView.vue'),
  'admin-settings-agents': async (): Promise<unknown> => import('../views/admin/AdminAgentsView.vue'),
  'admin-settings-queue': async (): Promise<unknown> => import('../views/admin/AdminQueueView.vue'),
  'admin-settings-forges': async (): Promise<unknown> => import('../views/admin/forges/AdminForgesView.vue'),
  'admin-settings-forge-create': async (): Promise<unknown> => import('../views/admin/forges/AdminForgeCreateView.vue'),
  'admin-settings-forge': async (): Promise<unknown> => import('../views/admin/forges/AdminForgeView.vue'),
  '/repos/:repoId/pipeline/:pipelineId': async (): Promise<unknown> => import('../views/PipelineWrapper.vue'),
  'repo-pipeline': async (): Promise<unknown> => import('../views/PipelinePage.vue'),
  'repo-pipeline-config': async (): Promise<unknown> => import('../views/pipeline/PipelineConfigView.vue'),
  'repo-pipeline-changed-files': async (): Promise<unknown> => import('../views/pipeline/PipelineChangedFilesView.vue'),
  'repo-pipeline-errors': async (): Promise<unknown> => import('../views/pipeline/PipelineErrorsView.vue'),
  'repo-pipeline-debug': async (): Promise<unknown> => import('../views/pipeline/PipelineDebugView.vue'),
  repos: async (): Promise<unknown> => import('../views/home/HomeView.vue'),
  'repo-add': async (): Promise<unknown> => import('../views/home/RepoAddView.vue'),
  login: async (): Promise<unknown> => import('../views/auth/LoginView.vue'),
  '/cli/auth': async (): Promise<unknown> => import('../views/auth/CliAuthView.vue'),
  'not-found': async (): Promise<unknown> => import('../views/misc/NotFoundView.vue'),
  '/orgs/:orgId': async (): Promise<unknown> => import('../views/org/OrgLayout.vue'),
  org: async (): Promise<unknown> => import('../views/org/OrgReposView.vue'),
  '/orgs/:orgId/settings': async (): Promise<unknown> => import('../views/org/OrgSettingsLayout.vue'),
  'org-settings-secrets': async (): Promise<unknown> => import('../views/org/OrgSecretsView.vue'),
  'org-settings-registries': async (): Promise<unknown> => import('../views/org/OrgRegistriesView.vue'),
  'org-settings-agents': async (): Promise<unknown> => import('../views/org/OrgAgentsView.vue'),
  '/user': async (): Promise<unknown> => import('../views/user/UserLayout.vue'),
  user: async (): Promise<unknown> => import('../views/user/UserAccountView.vue'),
  'user-secrets': async (): Promise<unknown> => import('../views/user/UserSecretsView.vue'),
  'user-registries': async (): Promise<unknown> => import('../views/user/UserRegistriesView.vue'),
  'user-cli-and-api': async (): Promise<unknown> => import('../views/user/UserCliApiView.vue'),
  'user-agents': async (): Promise<unknown> => import('../views/user/UserAgentsView.vue'),
};

const RELOADED = 'gaudium:chunk-reload';

// A view chunk that fails to load (usually a deploy in the middle of a session, which removes the
// old chunks) gets one more try, then one page reload, so the user does not get a blank screen.
function resilient(load: Loader): Loader {
  return async () => {
    try {
      const view = await load().catch(load);
      sessionStorage.removeItem(RELOADED);
      return view;
    } catch (error) {
      if (sessionStorage.getItem(RELOADED) === null) {
        sessionStorage.setItem(RELOADED, '1');
        window.location.reload();
      }
      throw error;
    }
  };
}

export function routeKey(route: RouteRecordRaw, fullPath: string): string {
  return typeof route.name === 'string' ? route.name : fullPath;
}

export function joinPath(parent: string, path: string): string {
  if (path.startsWith('/')) return path;
  return path === '' ? parent : `${parent}/${path}`;
}

// Swaps the component of every route found in `views`, keeping name, path, meta, props, redirect
// and children as the upstream router declares them.
export function gaudiumRoutes(
  routes: RouteRecordRaw[],
  views: Record<string, Loader> = GAUDIUM_VIEWS,
  parentPath = '',
): RouteRecordRaw[] {
  return routes.map((route) => {
    const fullPath = joinPath(parentPath, route.path);
    const view = views[routeKey(route, fullPath)];
    const mapped = { ...route };
    if (view !== undefined && route.component !== undefined) {
      mapped.component = resilient(view) as () => Promise<RouteComponent>;
    }
    if (route.children) {
      mapped.children = gaudiumRoutes(route.children, views, fullPath);
    }
    return mapped;
  });
}
