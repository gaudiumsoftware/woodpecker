// Copyright 2026 Gaudium
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//      http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

package datastore

import (
	"cmp"
	"slices"
	"strings"

	"xorm.io/builder"

	"go.woodpecker-ci.org/woodpecker/v3/server/model"
	"go.woodpecker-ci.org/woodpecker/v3/server/store"
)

var _ store.GaudiumStore = new(storage)

type gaudiumPipelineRow struct {
	ID       int64              `xorm:"id"`
	RepoID   int64              `xorm:"repo_id"`
	Number   int64              `xorm:"number"`
	Status   model.StatusValue  `xorm:"status"`
	Event    model.WebhookEvent `xorm:"event"`
	Created  int64              `xorm:"created"`
	Started  int64              `xorm:"started"`
	Finished int64              `xorm:"finished"`
}

func (r *gaudiumPipelineRow) status() model.PipelineStatus {
	return model.PipelineStatus{
		Number:   r.Number,
		Status:   r.Status,
		Event:    r.Event,
		Created:  r.Created,
		Started:  r.Started,
		Finished: r.Finished,
	}
}

// RecentPipelineStatuses returns the last n pipelines of each repository, newest
// first, with one query for all of them. Numbering by repository may have gaps
// (deleted pipelines), so the window counts rows instead of numbers.
func (s storage) RecentPipelineStatuses(repoIDs []int64, n int) (map[int64]*model.RepoRecent, error) {
	recent := make(map[int64]*model.RepoRecent, len(repoIDs))
	for _, id := range repoIDs {
		recent[id] = &model.RepoRecent{RepoID: id, Pipelines: []model.PipelineStatus{}}
	}
	if len(repoIDs) == 0 || n <= 0 {
		return recent, nil
	}

	inRepos, args, err := builder.ToSQL(builder.In("repo_id", repoIDs))
	if err != nil {
		return nil, err
	}
	query := "SELECT repo_id, number, status, event, created, started, finished FROM (" +
		"SELECT repo_id, number, status, event, created, started, finished, " +
		"ROW_NUMBER() OVER (PARTITION BY repo_id ORDER BY number DESC) AS rn " +
		"FROM pipelines WHERE " + inRepos +
		") latest WHERE rn <= ? ORDER BY repo_id, number DESC"

	rows := make([]*gaudiumPipelineRow, 0, len(repoIDs)*n)
	if err := s.engine.SQL(query, append(args, n)...).Find(&rows); err != nil {
		return nil, err
	}

	durations := make(map[int64][]int64, len(repoIDs))
	for _, row := range rows {
		r, ok := recent[row.RepoID]
		if !ok {
			continue
		}
		r.Pipelines = append(r.Pipelines, row.status())
		if d, ok := successDuration(row); ok {
			durations[row.RepoID] = append(durations[row.RepoID], d)
		}
	}
	for id, r := range recent {
		r.MedianSuccessDuration = median(durations[id])
	}

	return recent, nil
}

const (
	insightsPipelines     = 50 // pipelines behind the rates and medians
	insightsStepPipelines = 20 // finished pipelines behind the failing steps
	insightsMaxSteps      = 10
)

// RepoInsights returns the health metrics of a repository with two queries: its
// last 50 pipelines, then its steps grouped over the last 20 finished among them.
func (s storage) RepoInsights(repoID int64) (*model.RepoInsights, error) {
	pipelines := make([]*gaudiumPipelineRow, 0, insightsPipelines)
	if err := s.engine.Table("pipelines").
		Cols("id", "repo_id", "number", "status", "event", "created", "started", "finished").
		Where("repo_id = ?", repoID).
		Desc("number").
		Limit(insightsPipelines).
		Find(&pipelines); err != nil {
		return nil, err
	}

	insights := &model.RepoInsights{
		Sample:       int64(len(pipelines)),
		FailingSteps: []model.StepFailures{},
	}

	var finished, successes int64
	var durations, waits []int64
	stepPipelineIDs := make([]int64, 0, insightsStepPipelines)
	for _, p := range pipelines {
		if p.Started > 0 {
			waits = append(waits, p.Started-p.Created)
		}
		if !pipelineFinished(p.Status) {
			continue
		}
		finished++
		if len(stepPipelineIDs) < insightsStepPipelines {
			stepPipelineIDs = append(stepPipelineIDs, p.ID)
		}
		if p.Status == model.StatusSuccess {
			successes++
		}
		if d, ok := successDuration(p); ok {
			durations = append(durations, d)
		}
	}

	if finished > 0 {
		rate := float64(successes) / float64(finished)
		insights.SuccessRate = &rate
	}
	insights.FailedCount = finished - successes
	insights.SampleSuccess = successes
	insights.MedianSuccessDuration = median(durations)
	insights.MedianQueueWait = median(waits)

	if len(stepPipelineIDs) == 0 {
		return insights, nil
	}

	failingSteps, err := s.failingSteps(stepPipelineIDs)
	if err != nil {
		return nil, err
	}
	insights.FailingSteps = failingSteps
	if len(failingSteps) > 0 {
		unstable := failingSteps[0]
		insights.UnstableStep = &unstable
	}

	return insights, nil
}

// failingSteps counts, by step name, the runs and the failures over the given
// pipelines. An allowed failure (failure: ignore) is a run but not a failure.
// Only steps that failed are returned, most failures first, then by name.
func (s storage) failingSteps(pipelineIDs []int64) ([]model.StepFailures, error) {
	type stepGroup struct {
		Name    string            `xorm:"name"`
		State   model.StatusValue `xorm:"state"`
		Failure string            `xorm:"failure"`
		Total   int64             `xorm:"total"`
	}
	groups := make([]*stepGroup, 0)
	if err := s.engine.Table("steps").
		Select("name, state, failure, COUNT(*) AS total").
		Where(builder.In("pipeline_id", pipelineIDs)).
		GroupBy("name, state, failure").
		Find(&groups); err != nil {
		return nil, err
	}

	byName := make(map[string]*model.StepFailures)
	for _, g := range groups {
		if !stepRan(g.State) {
			continue
		}
		step, ok := byName[g.Name]
		if !ok {
			step = &model.StepFailures{Name: g.Name}
			byName[g.Name] = step
		}
		step.Runs += g.Total
		if (g.State == model.StatusFailure || g.State == model.StatusError) && g.Failure != model.FailureIgnore {
			step.Failures += g.Total
		}
	}

	failing := make([]model.StepFailures, 0, len(byName))
	for _, step := range byName {
		if step.Failures > 0 {
			failing = append(failing, *step)
		}
	}
	slices.SortFunc(failing, func(a, b model.StepFailures) int {
		if a.Failures != b.Failures {
			return cmp.Compare(b.Failures, a.Failures)
		}
		return strings.Compare(a.Name, b.Name)
	})
	if len(failing) > insightsMaxSteps {
		failing = failing[:insightsMaxSteps]
	}
	return failing, nil
}

// pipelineFinished tells whether a pipeline reached a final status.
func pipelineFinished(status model.StatusValue) bool {
	switch status {
	case model.StatusCreated, model.StatusPending, model.StatusRunning, model.StatusBlocked:
		return false
	default:
		return true
	}
}

// stepRan tells whether a step ran to an end, which makes it a run.
func stepRan(state model.StatusValue) bool {
	switch state {
	case model.StatusSuccess, model.StatusFailure, model.StatusError, model.StatusKilled:
		return true
	default:
		return false
	}
}

// successDuration is how long a successful pipeline ran.
func successDuration(p *gaudiumPipelineRow) (int64, bool) {
	if p.Status != model.StatusSuccess || p.Started <= 0 || p.Finished < p.Started {
		return 0, false
	}
	return p.Finished - p.Started, true
}

// median of the values, rounded down, or nil without values.
func median(values []int64) *int64 {
	if len(values) == 0 {
		return nil
	}
	sorted := slices.Clone(values)
	slices.Sort(sorted)
	mid := len(sorted) / 2 //nolint:mnd
	m := sorted[mid]
	if len(sorted)%2 == 0 {
		m = (sorted[mid-1] + sorted[mid]) / 2 //nolint:mnd
	}
	return &m
}
