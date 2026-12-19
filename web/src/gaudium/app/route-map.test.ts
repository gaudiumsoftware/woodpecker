import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { RouteRecordNormalized, RouteRecordRaw } from 'vue-router';

import { GAUDIUM_VIEWS, gaudiumRoutes, joinPath, routeKey } from './route-map';

// The upstream routes as router.ts declares them, captured on their way into the map.
const upstream = vi.hoisted(() => ({ routes: [] as RouteRecordRaw[] }));
vi.mock('./route-map', async (importOriginal) => {
  const original = await importOriginal<typeof import('./route-map')>();
  return {
    ...original,
    gaudiumRoutes: (...args: Parameters<typeof original.gaudiumRoutes>) => {
      // router.ts calls it with the routes only; the unit tests below pass their own views.
      if (args.length === 1) upstream.routes = args[0];
      return original.gaudiumRoutes(...args);
    },
  };
});

// Each Gaudium view is replaced by a marker module that says which one it is.
vi.mock('../views/PipelineWrapper.vue', () => ({ default: 'gaudium pipeline wrapper' }));
vi.mock('../views/PipelinePage.vue', () => ({ default: 'gaudium pipeline page' }));
vi.mock('../views/home/HomeView.vue', () => ({ default: 'gaudium home' }));
vi.mock('../views/home/RepoAddView.vue', () => ({ default: 'gaudium repo add' }));
vi.mock('../views/auth/LoginView.vue', () => ({ default: 'gaudium login' }));
vi.mock('../views/auth/CliAuthView.vue', () => ({ default: 'gaudium cli auth' }));
vi.mock('../views/misc/NotFoundView.vue', () => ({ default: 'gaudium not found' }));
vi.mock('../views/repo/RepoLayout.vue', () => ({ default: 'gaudium repo layout' }));
vi.mock('../views/repo/RepoPipelinesView.vue', () => ({ default: 'gaudium repo pipelines' }));
vi.mock('../views/repo/RepoBranchesView.vue', () => ({ default: 'gaudium repo branches' }));
vi.mock('../views/repo/RepoBranchView.vue', () => ({ default: 'gaudium repo branch' }));
vi.mock('../views/repo/RepoPullRequestsView.vue', () => ({ default: 'gaudium repo pull requests' }));
vi.mock('../views/repo/RepoPullRequestView.vue', () => ({ default: 'gaudium repo pull request' }));
vi.mock('../views/repo/RepoManualView.vue', () => ({ default: 'gaudium repo manual' }));
vi.mock('../views/repo-settings/RepoSettingsLayout.vue', () => ({ default: 'gaudium repo settings layout' }));
vi.mock('../views/repo-settings/ProjectView.vue', () => ({ default: 'gaudium repo settings project' }));
vi.mock('../views/repo-settings/SecretsView.vue', () => ({ default: 'gaudium repo settings secrets' }));
vi.mock('../views/repo-settings/RegistriesView.vue', () => ({ default: 'gaudium repo settings registries' }));
vi.mock('../views/repo-settings/CronsView.vue', () => ({ default: 'gaudium repo settings crons' }));
vi.mock('../views/repo-settings/BadgeView.vue', () => ({ default: 'gaudium repo settings badge' }));
vi.mock('../views/repo-settings/ExtensionsView.vue', () => ({ default: 'gaudium repo settings extensions' }));
vi.mock('../views/repo-settings/ActionsView.vue', () => ({ default: 'gaudium repo settings actions' }));
vi.mock('../views/admin/AdminLayout.vue', () => ({ default: 'gaudium admin layout' }));
vi.mock('../views/admin/AdminOrgsView.vue', () => ({ default: 'gaudium admin orgs' }));
vi.mock('../views/admin/AdminUsersView.vue', () => ({ default: 'gaudium admin users' }));
vi.mock('../views/admin/AdminReposView.vue', () => ({ default: 'gaudium admin repos' }));
vi.mock('../views/admin/AdminRegistriesView.vue', () => ({ default: 'gaudium admin registries' }));
vi.mock('../views/admin/AdminSecretsView.vue', () => ({ default: 'gaudium admin secrets' }));
vi.mock('../views/admin/AdminInfoView.vue', () => ({ default: 'gaudium admin info' }));
vi.mock('../views/org/OrgLayout.vue', () => ({ default: 'gaudium org layout' }));
vi.mock('../views/org/OrgReposView.vue', () => ({ default: 'gaudium org repos' }));
vi.mock('../views/org/OrgSettingsLayout.vue', () => ({ default: 'gaudium org settings layout' }));
vi.mock('../views/org/OrgSecretsView.vue', () => ({ default: 'gaudium org secrets' }));
vi.mock('../views/org/OrgRegistriesView.vue', () => ({ default: 'gaudium org registries' }));
vi.mock('../views/org/OrgAgentsView.vue', () => ({ default: 'gaudium org agents' }));
vi.mock('../views/user/UserLayout.vue', () => ({ default: 'gaudium user layout' }));
vi.mock('../views/user/UserAccountView.vue', () => ({ default: 'gaudium user account' }));
vi.mock('../views/user/UserSecretsView.vue', () => ({ default: 'gaudium user secrets' }));
vi.mock('../views/user/UserRegistriesView.vue', () => ({ default: 'gaudium user registries' }));
vi.mock('../views/user/UserCliApiView.vue', () => ({ default: 'gaudium user cli and api' }));
vi.mock('../views/user/UserAgentsView.vue', () => ({ default: 'gaudium user agents' }));

// The upstream components no route of the map replaces. They draw no screen: two wrappers that
// only render their children, and the redirects of the deprecated paths, which look the target up
// and replace the address. Mocked so the test can tell they are exactly these.
vi.mock('~/views/RouterView.vue', () => ({ default: 'upstream router view' }));
vi.mock('~/views/repo/RepoDeprecatedRedirect.vue', () => ({ default: 'upstream repo redirect' }));
vi.mock('~/views/org/OrgDeprecatedRedirect.vue', () => ({ default: 'upstream org redirect' }));

const KEPT_UPSTREAM: Record<string, string> = {
  '/repos': 'upstream router view',
  '/repos/:repoOwner/:repoName/:pathMatch(.*)*': 'upstream repo redirect',
  '/org/:orgName/:pathMatch(.*)*': 'upstream org redirect',
  '/admin/forges': 'upstream router view',
  '/:repoOwner/:repoName/:pathMatch(.*)*': 'upstream repo redirect',
};

// Keys of every route that has a component, walking the tree as the map does.
function keysWithComponent(routes: RouteRecordRaw[], parent = ''): string[] {
  return routes.flatMap((route) => {
    const fullPath = joinPath(parent, route.path);
    const own = route.component !== undefined ? [routeKey(route, fullPath)] : [];
    return [...own, ...keysWithComponent(route.children ?? [], fullPath)];
  });
}

// The routes with a component that is neither a Gaudium view nor one of the kept upstream ones.
function withoutGaudiumView(routes: RouteRecordRaw[]): string[] {
  return keysWithComponent(routes).filter((key) => !(key in GAUDIUM_VIEWS) && !(key in KEPT_UPSTREAM));
}

function projection(record: RouteRecordNormalized) {
  return {
    name: record.name,
    path: record.path,
    meta: record.meta,
    props: record.props,
    redirect: record.redirect,
    children: record.children.map((child) => child.path),
  };
}

async function viewOf(record: RouteRecordNormalized | undefined): Promise<unknown> {
  const load = record?.components?.default as () => Promise<{ default: unknown }>;
  return (await load()).default;
}

describe('gaudiumRoutes on the upstream router', () => {
  let app: RouteRecordNormalized[];

  beforeEach(async () => {
    const { default: router } = await import('~/router');
    app = router.getRoutes();
  });

  it('keeps the name, path, meta, props, redirect and children of every upstream route', () => {
    const plain = createRouter({ history: createMemoryHistory(), routes: upstream.routes }).getRoutes();

    expect(upstream.routes.length).toBeGreaterThan(0);
    expect(app.map(projection)).toEqual(plain.map(projection));
  });

  it('renders the Gaudium pipeline wrapper and page on the pipeline routes', async () => {
    const wrapper = app.find((r) => r.path === '/repos/:repoId/pipeline/:pipelineId');
    const page = app.find((r) => r.name === 'repo-pipeline');

    expect(await viewOf(wrapper)).toBe('gaudium pipeline wrapper');
    expect(await viewOf(page)).toBe('gaudium pipeline page');
  });

  it('renders the Gaudium home and entry screens', async () => {
    const byName = (name: string) => app.find((r) => r.name === name);

    expect(await viewOf(byName('repos'))).toBe('gaudium home');
    expect(await viewOf(byName('repo-add'))).toBe('gaudium repo add');
    expect(await viewOf(byName('login'))).toBe('gaudium login');
    expect(byName('login')?.meta.layout).toBe('blank');
    expect(await viewOf(app.find((r) => r.path === '/cli/auth'))).toBe('gaudium cli auth');
  });

  it('renders the Gaudium repository layout around every repository page', async () => {
    // The unnamed parent; the `repo` page is its empty child, with the same path.
    const layout = app.find((r) => r.path === '/repos/:repoId' && r.name === undefined);

    expect(await viewOf(layout)).toBe('gaudium repo layout');
    expect(layout?.props).toEqual({ default: true });
  });

  it('renders the Gaudium pages of the repository tabs', async () => {
    const byName = (name: string) => app.find((r) => r.name === name);

    expect(await viewOf(byName('repo'))).toBe('gaudium repo pipelines');
    expect(await viewOf(byName('repo-branches'))).toBe('gaudium repo branches');
    expect(await viewOf(byName('repo-branch'))).toBe('gaudium repo branch');
    expect(await viewOf(byName('repo-pull-requests'))).toBe('gaudium repo pull requests');
    expect(await viewOf(byName('repo-pull-request'))).toBe('gaudium repo pull request');
    expect(await viewOf(byName('repo-manual'))).toBe('gaudium repo manual');
    expect(byName('repo-manual')?.meta).toEqual({ authentication: 'required', repoHeader: true });
  });

  it('renders the Gaudium repository settings frame, still requiring a session', async () => {
    const layout = app.find((r) => r.path === '/repos/:repoId/settings' && r.name === undefined);

    expect(await viewOf(layout)).toBe('gaudium repo settings layout');
    expect(layout?.meta).toEqual({ authentication: 'required' });
  });

  it('renders the Gaudium sections of the repository settings', async () => {
    const byName = (name: string) => app.find((r) => r.name === name);

    expect(await viewOf(byName('repo-settings'))).toBe('gaudium repo settings project');
    expect(await viewOf(byName('repo-settings-secrets'))).toBe('gaudium repo settings secrets');
    expect(await viewOf(byName('repo-settings-registries'))).toBe('gaudium repo settings registries');
    expect(await viewOf(byName('repo-settings-crons'))).toBe('gaudium repo settings crons');
    expect(await viewOf(byName('repo-settings-badge'))).toBe('gaudium repo settings badge');
    expect(await viewOf(byName('repo-settings-extensions'))).toBe('gaudium repo settings extensions');
    expect(await viewOf(byName('repo-settings-actions'))).toBe('gaudium repo settings actions');
  });

  it('renders the Gaudium admin frame around the upstream sections not yet ported, still requiring a session', async () => {
    const layout = app.find((r) => r.path === '/admin' && r.name === undefined);

    expect(await viewOf(layout)).toBe('gaudium admin layout');
    expect(layout?.meta).toEqual({ authentication: 'required' });
    expect(layout?.children.map((child) => child.name ?? child.path)).toContain('admin-settings-agents');
  });

  it('renders the Gaudium admin sections', async () => {
    const byName = (name: string) => app.find((r) => r.name === name);

    expect(await viewOf(byName('admin-settings-orgs'))).toBe('gaudium admin orgs');
    expect(await viewOf(byName('admin-settings-users'))).toBe('gaudium admin users');
    expect(await viewOf(byName('admin-settings-repos'))).toBe('gaudium admin repos');
    expect(await viewOf(byName('admin-settings-registries'))).toBe('gaudium admin registries');
    expect(await viewOf(byName('admin-settings-secrets'))).toBe('gaudium admin secrets');
    expect(await viewOf(byName('admin-settings'))).toBe('gaudium admin info');
  });

  it('renders the Gaudium organization wrapper and its repositories, open to guests', async () => {
    const layout = app.find((r) => r.path === '/orgs/:orgId' && r.name === undefined);
    const repos = app.find((r) => r.name === 'org');

    expect(await viewOf(layout)).toBe('gaudium org layout');
    expect(layout?.props).toEqual({ default: true });
    expect(layout?.meta).toEqual({});
    expect(await viewOf(repos)).toBe('gaudium org repos');
  });

  it('renders the Gaudium organization settings, still requiring a session and opening on the secrets', async () => {
    const { default: router } = await import('~/router');
    const byName = (name: string) => app.find((r) => r.name === name);
    const layout = app.find((r) => r.path === '/orgs/:orgId/settings' && r.name === undefined);

    expect(await viewOf(layout)).toBe('gaudium org settings layout');
    expect(layout?.meta).toEqual({ authentication: 'required' });
    expect(byName('org-settings')?.redirect).toEqual({ name: 'org-settings-secrets' });
    expect(router.resolve({ name: 'org-settings', params: { orgId: '7' } }).path).toBe('/orgs/7/settings');
    expect(await viewOf(byName('org-settings-secrets'))).toBe('gaudium org secrets');
    expect(await viewOf(byName('org-settings-registries'))).toBe('gaudium org registries');
    expect(await viewOf(byName('org-settings-agents'))).toBe('gaudium org agents');
  });

  it('renders the Gaudium account frame, which requires a session', async () => {
    const layout = app.find((r) => r.path === '/user' && r.name === undefined);

    expect(await viewOf(layout)).toBe('gaudium user layout');
    expect(layout?.meta).toEqual({ authentication: 'required' });
    expect(layout?.children.map((child) => child.name)).toEqual([
      'user',
      'user-secrets',
      'user-registries',
      'user-cli-and-api',
      'user-agents',
    ]);
    expect(await viewOf(app.find((r) => r.name === 'user'))).toBe('gaudium user account');
    expect(await viewOf(app.find((r) => r.name === 'user-secrets'))).toBe('gaudium user secrets');
    expect(await viewOf(app.find((r) => r.name === 'user-registries'))).toBe('gaudium user registries');
    expect(await viewOf(app.find((r) => r.name === 'user-cli-and-api'))).toBe('gaudium user cli and api');
    expect(await viewOf(app.find((r) => r.name === 'user-agents'))).toBe('gaudium user agents');
  });

  it('sends a path that matches no route to the Gaudium not-found screen', async () => {
    const { default: router } = await import('~/router');

    // The deprecated upstream routes `/:ownerOrOrgId` and `/:repoOwner/:repoName/*` take almost any
    // path; one with an empty segment reaches the catch-all.
    const resolved = router.resolve('/no//such-page');

    expect(resolved.name).toBe('not-found');
    expect(await viewOf(resolved.matched.at(-1))).toBe('gaudium not found');
  });

  it('gives every upstream route a Gaudium view, except the wrappers and redirects that draw nothing', () => {
    expect(withoutGaudiumView(upstream.routes)).toEqual([]);
  });

  it('keeps only the upstream wrappers and redirects that draw nothing', async () => {
    const kept = app.filter((r) => routeKey(r, r.path) in KEPT_UPSTREAM && r.components?.default !== undefined);

    expect(kept.map((r) => routeKey(r, r.path)).sort()).toEqual(Object.keys(KEPT_UPSTREAM).sort());
    for (const record of kept) {
      expect(await viewOf(record)).toBe(KEPT_UPSTREAM[routeKey(record, record.path)]);
    }
  });

  it('fails for a route added to the upstream router without a Gaudium view', () => {
    const fictitious: RouteRecordRaw = {
      path: '/fictitious',
      component: async () => 'upstream',
      children: [{ path: 'page', name: 'fictitious-page', component: async () => 'upstream' }],
    };

    expect(withoutGaudiumView([...upstream.routes, fictitious])).toEqual(['/fictitious', 'fictitious-page']);
  });

  it('has no entry that matches no upstream route', () => {
    const keys = keysWithComponent(upstream.routes);

    expect(Object.keys(GAUDIUM_VIEWS).filter((key) => !keys.includes(key))).toEqual([]);
  });
});

describe('gaudiumRoutes', () => {
  const upstreamView = async () => 'upstream';
  const props = (route: { params: { branch?: string } }) => ({ branch: route.params.branch });
  const tree = (): RouteRecordRaw[] => [
    {
      path: '/things',
      component: upstreamView,
      meta: { authentication: 'required' },
      children: [
        { path: '', name: 'things', component: upstreamView, props },
        { path: 'old', name: 'things-old', redirect: { name: 'things' } },
        { path: ':id', component: upstreamView, props: true },
      ],
    },
  ];

  it('swaps components by route name and by full path, leaving the others alone', async () => {
    const [root] = gaudiumRoutes(tree(), {
      things: async () => 'gaudium list',
      '/things/:id': async () => 'gaudium item',
    });
    const [list, old, item] = root.children ?? [];

    expect(root.component).toBe(upstreamView);
    expect(root.meta).toEqual({ authentication: 'required' });
    expect(await (list.component as () => Promise<unknown>)()).toBe('gaudium list');
    expect(list.props).toBe(props);
    expect(old).toEqual({ path: 'old', name: 'things-old', redirect: { name: 'things' } });
    expect(await (item.component as () => Promise<unknown>)()).toBe('gaudium item');
    expect(item.props).toBe(true);
  });

  it('does not give a component to a route that has none', () => {
    const [root] = gaudiumRoutes(tree(), { 'things-old': async () => 'gaudium' });

    expect(root.children?.[1].component).toBeUndefined();
  });
});

describe('a Gaudium view that fails to load', () => {
  const reload = vi.fn();

  beforeEach(() => {
    sessionStorage.clear();
    reload.mockReset();
    vi.stubGlobal('location', { ...window.location, reload });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function load(view: () => Promise<unknown>) {
    const [route] = gaudiumRoutes([{ path: '/x', name: 'x', component: async () => 'upstream' }], { x: view });
    return route.component as () => Promise<unknown>;
  }

  it('is tried once more and then renders', async () => {
    const view = vi.fn<() => Promise<unknown>>().mockRejectedValueOnce(new Error('chunk')).mockResolvedValue('view');

    expect(await load(view)()).toBe('view');
    expect(view).toHaveBeenCalledTimes(2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads the page once after the second failure', async () => {
    const view = vi.fn<() => Promise<unknown>>().mockRejectedValue(new Error('chunk'));

    await expect(load(view)()).rejects.toThrow('chunk');
    expect(reload).toHaveBeenCalledTimes(1);

    await expect(load(view)()).rejects.toThrow('chunk');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
