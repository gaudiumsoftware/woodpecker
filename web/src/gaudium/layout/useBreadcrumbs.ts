import { computed, reactive } from 'vue';
import type { ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import type { RouteLocationRaw } from 'vue-router';

import { useRepoStore } from '~/store/repos';

// One step of the trail. The last one is the current page and has no link.
export interface Crumb {
  label: string;
  to?: RouteLocationRaw;
}

type Translate = (key: string) => string;

// Names of the sections of each settings area, by route name; the side menus use them too. Each
// key is written out in a t() call so the lint of unused keys sees it.
export const SECTION_LABELS: Record<string, (t: Translate) => string> = {
  'repo-settings': (t) => t('gaudium.layout.sections.repo.general'),
  'repo-settings-secrets': (t) => t('gaudium.layout.sections.repo.secrets'),
  'repo-settings-registries': (t) => t('gaudium.layout.sections.repo.registries'),
  'repo-settings-crons': (t) => t('gaudium.layout.sections.repo.crons'),
  'repo-settings-badge': (t) => t('gaudium.layout.sections.repo.badge'),
  'repo-settings-extensions': (t) => t('gaudium.layout.sections.repo.extensions'),
  'repo-settings-actions': (t) => t('gaudium.layout.sections.repo.actions'),
  'org-settings-secrets': (t) => t('gaudium.layout.sections.org.secrets'),
  'org-settings-registries': (t) => t('gaudium.layout.sections.org.registries'),
  'org-settings-agents': (t) => t('gaudium.layout.sections.org.agents'),
  'admin-settings': (t) => t('gaudium.layout.sections.admin.info'),
  'admin-settings-secrets': (t) => t('gaudium.layout.sections.admin.secrets'),
  'admin-settings-registries': (t) => t('gaudium.layout.sections.admin.registries'),
  'admin-settings-repos': (t) => t('gaudium.layout.sections.admin.repos'),
  'admin-settings-users': (t) => t('gaudium.layout.sections.admin.users'),
  'admin-settings-orgs': (t) => t('gaudium.layout.sections.admin.orgs'),
  'admin-settings-agents': (t) => t('gaudium.layout.sections.admin.agents'),
  'admin-settings-queue': (t) => t('gaudium.layout.sections.admin.queue'),
  'admin-settings-forges': (t) => t('gaudium.layout.sections.admin.forges'),
  user: (t) => t('gaudium.layout.sections.user.general'),
  'user-secrets': (t) => t('gaudium.layout.sections.user.secrets'),
  'user-registries': (t) => t('gaudium.layout.sections.user.registries'),
  'user-cli-and-api': (t) => t('gaudium.layout.sections.user.cli_and_api'),
  'user-agents': (t) => t('gaudium.layout.sections.user.agents'),
};

// Names the repository store cannot give (an organization without a loaded repository), set by
// the screens that load them.
const orgNames = reactive(new Map<number, string>());

export function setOrgCrumbName(orgId: number, name: string): void {
  orgNames.set(orgId, name);
}

function param(value: unknown): string {
  return Array.isArray(value) ? String(value[0]) : String(value ?? '');
}

// The trail of the current page, built from the route and from what is already loaded. A name
// not loaded yet shows the id, so the trail never waits for a request.
export function useBreadcrumbs(): ComputedRef<Crumb[]> {
  const route = useRoute();
  const { t } = useI18n();
  const repoStore = useRepoStore();

  function orgName(orgId: number): string {
    const fromRepo = [...repoStore.repos.values()].find((repo) => repo.org_id === orgId);
    return orgNames.get(orgId) ?? fromRepo?.owner ?? String(orgId);
  }

  function repoCrumbs(repoId: number): Crumb[] {
    const repo = repoStore.repos.get(repoId);
    if (!repo) return [{ label: String(repoId), to: { name: 'repo', params: { repoId } } }];
    return [
      { label: repo.owner, to: { name: 'org', params: { orgId: repo.org_id } } },
      { label: repo.name, to: { name: 'repo', params: { repoId } } },
    ];
  }

  function section(name: string, to?: RouteLocationRaw): Crumb {
    return { label: SECTION_LABELS[name](t), to };
  }

  return computed(() => {
    const name = typeof route.name === 'string' ? route.name : '';
    const { params } = route;

    if (name === 'repos') return [{ label: t('gaudium.layout.crumbs.repos') }];
    if (name === 'repo-add') {
      return [
        { label: t('gaudium.layout.crumbs.repos'), to: { name: 'repos' } },
        { label: t('gaudium.layout.crumbs.add_repo') },
      ];
    }

    if (params.repoId !== undefined && name.startsWith('repo')) {
      const repoId = Number(param(params.repoId));
      const trail = repoCrumbs(repoId);
      if (name.startsWith('repo-pipeline')) {
        const number = param(params.pipelineId);
        trail.push({
          label: t('gaudium.layout.crumbs.pipeline', { number }),
          to: { name: 'repo-pipeline', params: { repoId, pipelineId: number } },
        });
      } else if (name.startsWith('repo-branch')) {
        trail.push({ label: t('gaudium.layout.crumbs.branches'), to: { name: 'repo-branches', params: { repoId } } });
        if (name === 'repo-branch') trail.push({ label: param(params.branch) });
      } else if (name.startsWith('repo-pull-request')) {
        trail.push({
          label: t('gaudium.layout.crumbs.pull_requests'),
          to: { name: 'repo-pull-requests', params: { repoId } },
        });
        if (name === 'repo-pull-request') {
          trail.push({ label: t('gaudium.layout.crumbs.pull_request', { number: param(params.pullRequest) }) });
        }
      } else if (name.startsWith('repo-settings')) {
        trail.push({ label: t('gaudium.layout.crumbs.settings'), to: { name: 'repo-settings', params: { repoId } } });
        trail.push(section(name));
      } else if (name === 'repo-manual') {
        trail.push({ label: t('gaudium.layout.crumbs.manual') });
      }
      return withoutLastLink(trail);
    }

    if (params.orgId !== undefined && name.startsWith('org')) {
      const orgId = Number(param(params.orgId));
      const trail: Crumb[] = [{ label: orgName(orgId), to: { name: 'org', params: { orgId } } }];
      if (name.startsWith('org-settings')) {
        trail.push({ label: t('gaudium.layout.crumbs.settings'), to: { name: 'org-settings', params: { orgId } } });
        trail.push(section(name));
      }
      return withoutLastLink(trail);
    }

    if (name.startsWith('admin-settings')) {
      const trail: Crumb[] = [{ label: t('gaudium.layout.crumbs.admin'), to: { name: 'admin-settings' } }];
      if (name.startsWith('admin-settings-forge')) {
        trail.push(section('admin-settings-forges', { name: 'admin-settings-forges' }));
        if (name === 'admin-settings-forge') {
          trail.push({ label: t('gaudium.layout.crumbs.forge', { id: param(params.forgeId) }) });
        } else if (name === 'admin-settings-forge-create') {
          trail.push({ label: t('gaudium.layout.crumbs.forge_new') });
        }
      } else {
        trail.push(section(name));
      }
      return withoutLastLink(trail);
    }

    if (name === 'user' || name.startsWith('user-')) {
      return withoutLastLink([{ label: t('gaudium.layout.crumbs.account'), to: { name: 'user' } }, section(name)]);
    }

    return [];
  });
}

// The current page is the last step: it is not a link.
function withoutLastLink(trail: Crumb[]): Crumb[] {
  const last = trail[trail.length - 1];
  return [...trail.slice(0, -1), { label: last.label }];
}
