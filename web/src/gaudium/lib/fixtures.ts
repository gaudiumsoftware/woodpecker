// Synthetic pipelines in the API shape, for the Gaudium tests. Generic names only.
import type { Pipeline, PipelineStatus, PipelineWorkflow } from '~/lib/api/types';
import { StepType } from '~/lib/api/types';
import { WebhookEvents } from '~/lib/api/types/webhook';

import type { GStep } from './model';

interface StepSpec {
  name: string;
  state?: PipelineStatus;
  started?: number;
  finished?: number;
  depends_on?: string[];
  type?: StepType;
  exit_code?: number;
}

interface WorkflowSpec {
  name: string;
  state?: PipelineStatus;
  environ?: Record<string, string>;
  depends_on?: string[];
  started?: number;
  finished?: number;
  steps: StepSpec[];
}

export function buildPipeline(base: Partial<Pipeline>, specs: WorkflowSpec[]): Pipeline {
  let pid = 1;
  const workflows: PipelineWorkflow[] = specs.map((spec) => {
    const workflowPid = pid++;
    const children: GStep[] = spec.steps.map((step) => {
      const stepPid = pid++;
      return {
        id: stepPid,
        uuid: `step-${stepPid}`,
        pipeline_id: 1,
        pid: stepPid,
        ppid: workflowPid,
        name: step.name,
        state: step.state ?? 'success',
        exit_code: step.exit_code ?? (step.state === 'failure' ? 1 : 0),
        started: step.started,
        finished: step.finished,
        type: step.type ?? (step.name === 'clone' ? StepType.Clone : StepType.Commands),
        ...(step.depends_on ? { depends_on: step.depends_on } : {}),
      };
    });
    return {
      id: workflowPid,
      pipeline_id: 1,
      pid: workflowPid,
      name: spec.name,
      state: spec.state ?? 'success',
      environ: spec.environ,
      started: spec.started,
      finished: spec.finished,
      depends_on: spec.depends_on,
      children,
    };
  });

  return {
    id: 1,
    number: 42,
    parent: 0,
    event: WebhookEvents.Push,
    event_reason: [],
    status: 'success',
    created: 1000,
    updated: 1400,
    started: 1010,
    finished: 1400,
    deploy_to: '',
    commit: '0123456789abcdef0123456789abcdef01234567',
    branch: 'main',
    message: 'feat: add the thing',
    timestamp: 990,
    ref: 'refs/heads/main',
    refspec: '',
    clone_url: 'https://git.example.com/acme/app.git',
    title: '',
    sender: 'demo',
    author: 'demo',
    author_avatar: '',
    author_email: 'demo@example.com',
    forge_url: 'https://git.example.com/acme/app/commit/0123456',
    reviewed_by: '',
    reviewed: 0,
    cancel_info: { canceled_by_user: '', canceled_by_step: '', superseded_by: 0 },
    version: 'next',
    workflows,
    ...base,
  };
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const testShardEnd = (k: number) => (k === 5 ? 1260 : 1180 + 10 * k);

/*
 * 9 workflows (13 in the API, `test` is a matrix of 5), 35 steps, 13 of them in parallel.
 * Critical path: queue → build (clone, install, compile) → wait → test SHARD=5 → wait →
 * integration (clone, install, int-13, report). 400 s from created to finished.
 */
function workflowSpecs(): WorkflowSpec[] {
  return [
    {
      name: 'lint',
      started: 1010,
      finished: 1050,
      steps: [
        { name: 'clone', started: 1010, finished: 1014 },
        { name: 'lint', started: 1014, finished: 1050 },
      ],
    },
    {
      name: 'build',
      started: 1010,
      finished: 1100,
      steps: [
        { name: 'clone', started: 1010, finished: 1015 },
        { name: 'install', started: 1015, finished: 1060 },
        { name: 'compile', started: 1060, finished: 1100 },
      ],
    },
    { name: 'audit', started: 1012, finished: 1030, steps: [{ name: 'audit', started: 1012, finished: 1030 }] },
    {
      name: 'unit',
      depends_on: ['build'],
      started: 1105,
      finished: 1200,
      steps: [
        { name: 'clone', started: 1105, finished: 1110 },
        { name: 'install', started: 1110, finished: 1150 },
        { name: 'unit', started: 1150, finished: 1200 },
      ],
    },
    ...range(5).map((k): WorkflowSpec => ({
      name: 'test',
      environ: { SHARD: String(k) },
      depends_on: ['build'],
      started: k === 5 ? 1103 : 1102,
      finished: testShardEnd(k),
      steps: [{ name: 'run', started: k === 5 ? 1103 : 1102, finished: testShardEnd(k) }],
    })),
    {
      name: 'docs',
      depends_on: ['build'],
      started: 1101,
      finished: 1120,
      steps: [{ name: 'docs', started: 1101, finished: 1120 }],
    },
    {
      name: 'typecheck',
      depends_on: ['build'],
      started: 1101,
      finished: 1130,
      steps: [
        { name: 'clone', started: 1101, finished: 1104 },
        { name: 'typecheck', started: 1104, finished: 1130 },
      ],
    },
    {
      name: 'integration',
      depends_on: ['unit', 'test'],
      started: 1265,
      finished: 1400,
      steps: [
        { name: 'clone', started: 1265, finished: 1270 },
        { name: 'postgres', type: StepType.Service, started: 1266, finished: 1400 },
        { name: 'install', depends_on: ['clone'], started: 1270, finished: 1300 },
        ...range(13).map((k): StepSpec => ({
          name: `int-${k}`,
          depends_on: ['install'],
          started: 1300,
          finished: 1320 + 5 * k,
        })),
        { name: 'report', depends_on: range(13).map((k) => `int-${k}`), started: 1385, finished: 1400 },
      ],
    },
    {
      name: 'package',
      depends_on: ['lint', 'typecheck'],
      started: 1131,
      finished: 1150,
      steps: [{ name: 'package', started: 1131, finished: 1150 }],
    },
  ];
}

export function finishedPipeline(): Pipeline {
  return buildPipeline({}, workflowSpecs());
}

// `unit` and `test` SHARD=3 fail; `integration` is skipped because it depends on both.
export function failedPipeline(): Pipeline {
  const specs = workflowSpecs().map((spec): WorkflowSpec => {
    if (spec.name === 'unit') {
      return {
        ...spec,
        state: 'failure',
        steps: spec.steps.map((s) => (s.name === 'unit' ? { ...s, state: 'failure' } : s)),
      };
    }
    if (spec.name === 'test' && spec.environ?.SHARD === '3') {
      return { ...spec, state: 'failure', steps: spec.steps.map((s) => ({ ...s, state: 'failure' })) };
    }
    if (spec.name === 'integration') {
      return {
        ...spec,
        state: 'skipped',
        started: undefined,
        finished: undefined,
        steps: spec.steps.map((s) => ({ ...s, state: 'skipped', started: 0, finished: 0 })),
      };
    }
    return spec;
  });
  return buildPipeline({ number: 41, status: 'failure', finished: 1260, updated: 1260 }, specs);
}

// #43 reruns only what did not pass in #41 (failedPipeline): `unit` runs again, `test` SHARD=3
// passed, `integration` waits on both. The rest passed in #41 and is reused; the pids start
// over at 1, so they repeat the ones of #41.
export function partialRestartPipeline(): Pipeline {
  return buildPipeline(
    {
      number: 43,
      parent: 41,
      partial_restart: true,
      status: 'running',
      created: 2000,
      started: 2010,
      finished: 0,
      updated: 2050,
    },
    [
      {
        name: 'unit',
        state: 'running',
        depends_on: ['build'],
        started: 2010,
        steps: [
          { name: 'clone', started: 2010, finished: 2015 },
          { name: 'unit', state: 'running', started: 2015 },
        ],
      },
      {
        name: 'test',
        environ: { SHARD: '3' },
        depends_on: ['build'],
        started: 2010,
        finished: 2040,
        steps: [{ name: 'run', started: 2010, finished: 2040 }],
      },
      {
        name: 'integration',
        state: 'pending',
        depends_on: ['unit', 'test'],
        steps: [{ name: 'clone', state: 'pending' }],
      },
    ],
  );
}

// #43 once it finished: `unit` passed at 2100 and `integration` ran after it, until 2200.
export function finishedPartialRestartPipeline(): Pipeline {
  const pipeline = partialRestartPipeline();
  const finish = (workflow: PipelineWorkflow, started: number, finished: number) => {
    workflow.state = 'success';
    workflow.started = started;
    workflow.finished = finished;
    const last = workflow.children![workflow.children!.length - 1];
    last.state = 'success';
    last.started ??= started;
    last.finished = finished;
  };
  const byName = (name: string) => pipeline.workflows!.find((w) => w.name === name)!;
  finish(byName('unit'), 2010, 2100);
  finish(byName('integration'), 2100, 2200);
  return { ...pipeline, status: 'success', finished: 2200, updated: 2200 };
}

export const RUNNING_NOW = 1230;

// Seen at RUNNING_NOW: `unit` and `test` SHARD=5 are running, `integration` waits.
export function runningPipeline(): Pipeline {
  const specs = workflowSpecs().map((spec): WorkflowSpec => {
    if (spec.name === 'unit') {
      return {
        ...spec,
        state: 'running',
        finished: undefined,
        steps: spec.steps.map((s) => (s.name === 'unit' ? { ...s, state: 'running', finished: undefined } : s)),
      };
    }
    if (spec.name === 'test' && spec.environ?.SHARD === '5') {
      return {
        ...spec,
        state: 'running',
        finished: undefined,
        steps: spec.steps.map((s) => ({ ...s, state: 'running', finished: undefined })),
      };
    }
    if (spec.name === 'integration') {
      return {
        ...spec,
        state: 'pending',
        started: undefined,
        finished: undefined,
        steps: spec.steps.map((s) => ({ ...s, state: 'pending', started: undefined, finished: undefined })),
      };
    }
    return spec;
  });
  return buildPipeline({ number: 43, status: 'running', finished: 0, updated: RUNNING_NOW }, specs);
}

export function blockedPipeline(): Pipeline {
  return buildPipeline(
    {
      number: 44,
      status: 'blocked',
      event: WebhookEvents.PullRequest,
      ref: 'refs/pull/7/head',
      started: 0,
      finished: 0,
      changed_files: ['README.md', 'src/app.ts', 'src/util.ts'],
    },
    [],
  );
}

export function errorPipeline(): Pipeline {
  const pipeline = buildPipeline(
    {
      number: 45,
      status: 'error',
      started: 0,
      finished: 1001,
      errors: [{ type: 'linter', message: 'steps.build: image is required', is_warning: false }],
    },
    [],
  );
  delete pipeline.workflows;
  return pipeline;
}

export function supersededPipeline(): Pipeline {
  return buildPipeline(
    {
      number: 46,
      status: 'killed',
      cancel_info: { canceled_by_user: '', canceled_by_step: '', superseded_by: 47 },
    },
    [],
  );
}
