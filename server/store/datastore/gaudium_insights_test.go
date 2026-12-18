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
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"go.woodpecker-ci.org/woodpecker/v3/server/model"
)

// gaudiumPipeline builds a pipeline that started at created+10 and, when finished,
// took duration seconds.
func gaudiumPipeline(repoID, number int64, status model.StatusValue, duration int64) *model.Pipeline {
	created := 1_000_000 + number*1000
	p := &model.Pipeline{
		RepoID:  repoID,
		Number:  number,
		Status:  status,
		Event:   model.EventPush,
		Created: created,
		Started: created + 10,
	}
	if duration >= 0 {
		p.Finished = p.Started + duration
	}
	return p
}

func insertGaudiumPipelines(t *testing.T, s *storage, pipelines ...*model.Pipeline) {
	t.Helper()
	// NoAutoTime keeps the created time of the fixtures.
	_, err := s.engine.NoAutoTime().Insert(pipelines)
	require.NoError(t, err)
}

func pipelineNumbers(statuses []model.PipelineStatus) []int64 {
	numbers := make([]int64, 0, len(statuses))
	for _, p := range statuses {
		numbers = append(numbers, p.Number)
	}
	return numbers
}

func TestGaudiumRecentPipelineStatuses(t *testing.T) {
	s, closer := newTestStore(t, new(model.Pipeline))
	defer closer()

	// Repo 1: 15 successful pipelines, number i took i*10 seconds.
	for i := int64(1); i <= 15; i++ {
		insertGaudiumPipelines(t, s, gaudiumPipeline(1, i, model.StatusSuccess, i*10))
	}

	// Repo 2: numbers 3, 5 and 9 were deleted. Among the last 10 (15..4) there are
	// 7 successes (13, 12, 11, 10, 8, 7, 4), a failure, a running pipeline and a
	// failure; the older successes 1 and 2 fall outside the window.
	insertGaudiumPipelines(t, s,
		gaudiumPipeline(2, 1, model.StatusSuccess, 1),
		gaudiumPipeline(2, 2, model.StatusSuccess, 1),
		gaudiumPipeline(2, 4, model.StatusSuccess, 5000),
		gaudiumPipeline(2, 6, model.StatusFailure, 999),
		gaudiumPipeline(2, 7, model.StatusSuccess, 70),
		gaudiumPipeline(2, 8, model.StatusSuccess, 40),
		gaudiumPipeline(2, 10, model.StatusSuccess, 50),
		gaudiumPipeline(2, 11, model.StatusSuccess, 20),
		gaudiumPipeline(2, 12, model.StatusSuccess, 10),
		gaudiumPipeline(2, 13, model.StatusSuccess, 30),
		gaudiumPipeline(2, 14, model.StatusFailure, 999),
		gaudiumPipeline(2, 15, model.StatusRunning, -1),
	)

	// Repo 4 is not asked for.
	insertGaudiumPipelines(t, s, gaudiumPipeline(4, 1, model.StatusSuccess, 10))

	recent, err := s.RecentPipelineStatuses([]int64{1, 2, 3}, 10)
	require.NoError(t, err)
	require.Len(t, recent, 3)
	assert.NotContains(t, recent, int64(4))

	t.Run("returns the 10 newest in order", func(t *testing.T) {
		r := recent[1]
		assert.EqualValues(t, 1, r.RepoID)
		assert.Equal(t, []int64{15, 14, 13, 12, 11, 10, 9, 8, 7, 6}, pipelineNumbers(r.Pipelines))
		assert.Equal(t, model.PipelineStatus{
			Number:   15,
			Status:   model.StatusSuccess,
			Event:    model.EventPush,
			Created:  1_015_000,
			Started:  1_015_010,
			Finished: 1_015_160,
		}, r.Pipelines[0])
	})

	t.Run("median of an even number of successes", func(t *testing.T) {
		// durations 60..150 of numbers 6..15: (100 + 110) / 2
		require.NotNil(t, recent[1].MedianSuccessDuration)
		assert.EqualValues(t, 105, *recent[1].MedianSuccessDuration)
	})

	t.Run("still returns n with gaps in the numbering", func(t *testing.T) {
		assert.Equal(t, []int64{15, 14, 13, 12, 11, 10, 8, 7, 6, 4}, pipelineNumbers(recent[2].Pipelines))
	})

	t.Run("median of an odd number of successes leaves out running and failed pipelines", func(t *testing.T) {
		// 10, 20, 30, 40, 50, 70, 5000
		require.NotNil(t, recent[2].MedianSuccessDuration)
		assert.EqualValues(t, 40, *recent[2].MedianSuccessDuration)
	})

	t.Run("repository without pipelines", func(t *testing.T) {
		r := recent[3]
		require.NotNil(t, r)
		assert.EqualValues(t, 3, r.RepoID)
		assert.NotNil(t, r.Pipelines)
		assert.Empty(t, r.Pipelines)
		assert.Nil(t, r.MedianSuccessDuration)
	})

	t.Run("honors n", func(t *testing.T) {
		few, err := s.RecentPipelineStatuses([]int64{1}, 3)
		require.NoError(t, err)
		assert.Equal(t, []int64{15, 14, 13}, pipelineNumbers(few[1].Pipelines))
		// durations 130, 140, 150
		require.NotNil(t, few[1].MedianSuccessDuration)
		assert.EqualValues(t, 140, *few[1].MedianSuccessDuration)
	})
}

func TestGaudiumRecentPipelineStatusesWithoutRepos(t *testing.T) {
	// No pipelines table: any query would fail.
	s, closer := newTestStore(t)
	defer closer()

	recent, err := s.RecentPipelineStatuses([]int64{}, 10)
	require.NoError(t, err)
	assert.Empty(t, recent)
}

// insightsPipeline is a pipeline with an explicit id, so steps can point to it, that
// waited wait seconds in the queue (wait < 0: never started) and, when finished, ran
// duration seconds.
func insightsPipeline(repoID, number int64, status model.StatusValue, wait, duration int64) *model.Pipeline {
	created := 2_000_000 + number*1000
	p := &model.Pipeline{ID: repoID*1000 + number, RepoID: repoID, Number: number, Status: status, Event: model.EventPush, Created: created}
	if wait >= 0 {
		p.Started = created + wait
		if duration >= 0 {
			p.Finished = p.Started + duration
		}
	}
	return p
}

func insightsStep(pipeline *model.Pipeline, pid int, name string, state model.StatusValue, failure string) *model.Step {
	return &model.Step{PipelineID: pipeline.ID, PID: pid, Name: name, State: state, Failure: failure}
}

func insertGaudiumSteps(t *testing.T, s *storage, steps ...*model.Step) {
	t.Helper()
	_, err := s.engine.Insert(steps)
	require.NoError(t, err)
}

func int64Ptr(v int64) *int64 { return &v }

func TestGaudiumRepoInsightsEmptyRepository(t *testing.T) {
	s, closer := newTestStore(t, new(model.Pipeline), new(model.Step))
	defer closer()

	// Another repository has pipelines.
	insertGaudiumPipelines(t, s, insightsPipeline(2, 1, model.StatusSuccess, 5, 10))

	insights, err := s.RepoInsights(1)
	require.NoError(t, err)
	assert.Equal(t, &model.RepoInsights{
		Sample:                0,
		SuccessRate:           nil,
		FailedCount:           0,
		MedianSuccessDuration: nil,
		SampleSuccess:         0,
		MedianQueueWait:       nil,
		FailingSteps:          []model.StepFailures{},
		UnstableStep:          nil,
	}, insights)
}

func TestGaudiumRepoInsights(t *testing.T) {
	s, closer := newTestStore(t, new(model.Pipeline), new(model.Step))
	defer closer()

	p1 := insightsPipeline(1, 1, model.StatusSuccess, 10, 100)
	p2 := insightsPipeline(1, 2, model.StatusFailure, 20, 50)
	p3 := insightsPipeline(1, 3, model.StatusSuccess, 30, 300)
	p4 := insightsPipeline(1, 4, model.StatusKilled, 40, 5)
	p5 := insightsPipeline(1, 5, model.StatusRunning, 100, -1) // started, not finished
	p6 := insightsPipeline(1, 6, model.StatusPending, -1, -1)  // never started
	other := insightsPipeline(2, 1, model.StatusFailure, 1, 1)
	insertGaudiumPipelines(t, s, p1, p2, p3, p4, p5, p6, other)

	insertGaudiumSteps(t, s,
		// test: fails in 2 and errors in 4, out of 4 runs.
		insightsStep(p1, 1, "test", model.StatusSuccess, ""),
		insightsStep(p2, 1, "test", model.StatusFailure, model.FailureFail),
		insightsStep(p3, 1, "test", model.StatusSuccess, ""),
		insightsStep(p4, 1, "test", model.StatusError, ""),
		// lint: its only failure is allowed.
		insightsStep(p1, 2, "lint", model.StatusSuccess, ""),
		insightsStep(p2, 2, "lint", model.StatusFailure, model.FailureIgnore),
		// build: 1 failure out of 4 runs; deploy: 1 failure out of 1 run (skipped in the others).
		insightsStep(p1, 3, "build", model.StatusSuccess, ""),
		insightsStep(p2, 3, "build", model.StatusSuccess, ""),
		insightsStep(p3, 3, "build", model.StatusSuccess, ""),
		insightsStep(p4, 3, "build", model.StatusFailure, model.FailureFail),
		insightsStep(p1, 4, "deploy", model.StatusSkipped, ""),
		insightsStep(p2, 4, "deploy", model.StatusSkipped, ""),
		insightsStep(p3, 4, "deploy", model.StatusFailure, model.FailureFail),
		// The running pipeline and another repository do not count.
		insightsStep(p5, 1, "test", model.StatusFailure, model.FailureFail),
		insightsStep(other, 1, "test", model.StatusFailure, model.FailureFail),
	)

	insights, err := s.RepoInsights(1)
	require.NoError(t, err)

	t.Run("sample is the real number of pipelines under 50", func(t *testing.T) {
		assert.EqualValues(t, 6, insights.Sample)
	})

	t.Run("running pipelines stay out of the rate", func(t *testing.T) {
		// 2 successes out of 4 finished pipelines.
		require.NotNil(t, insights.SuccessRate)
		assert.InDelta(t, 0.5, *insights.SuccessRate, 1e-9)
		assert.EqualValues(t, 2, insights.FailedCount)
	})

	t.Run("median duration of the successes", func(t *testing.T) {
		assert.EqualValues(t, 2, insights.SampleSuccess)
		assert.Equal(t, int64Ptr(200), insights.MedianSuccessDuration)
	})

	t.Run("pipeline without started stays out of the queue wait", func(t *testing.T) {
		// 10, 20, 30, 40, 100
		assert.Equal(t, int64Ptr(30), insights.MedianQueueWait)
	})

	t.Run("failing steps without allowed failures, ties by name", func(t *testing.T) {
		assert.Equal(t, []model.StepFailures{
			{Name: "test", Failures: 2, Runs: 4},
			{Name: "build", Failures: 1, Runs: 4},
			{Name: "deploy", Failures: 1, Runs: 1},
		}, insights.FailingSteps)
		assert.Equal(t, &model.StepFailures{Name: "test", Failures: 2, Runs: 4}, insights.UnstableStep)
	})
}

func TestGaudiumRepoInsightsWindows(t *testing.T) {
	s, closer := newTestStore(t, new(model.Pipeline), new(model.Step))
	defer closer()

	// 55 pipelines: the 5 oldest failed, the 50 newest succeeded.
	pipelines := make([]*model.Pipeline, 0, 55)
	for i := int64(1); i <= 55; i++ {
		status := model.StatusSuccess
		if i <= 5 {
			status = model.StatusFailure
		}
		pipelines = append(pipelines, insightsPipeline(1, i, status, 1, 10))
	}
	insertGaudiumPipelines(t, s, pipelines...)

	// Steps count over the 20 newest finished pipelines (36..55) only.
	steps := []*model.Step{insightsStep(pipelines[34], 1, "old", model.StatusFailure, model.FailureFail)}
	for i := 1; i <= 12; i++ {
		steps = append(steps, insightsStep(pipelines[54], i, fmt.Sprintf("s%02d", i), model.StatusFailure, model.FailureFail))
	}
	insertGaudiumSteps(t, s, steps...)

	insights, err := s.RepoInsights(1)
	require.NoError(t, err)

	t.Run("at most the 50 newest pipelines", func(t *testing.T) {
		assert.EqualValues(t, 50, insights.Sample)
		require.NotNil(t, insights.SuccessRate)
		assert.InDelta(t, 1.0, *insights.SuccessRate, 1e-9)
		assert.EqualValues(t, 0, insights.FailedCount)
	})

	t.Run("at most 10 failing steps from the 20 newest finished pipelines", func(t *testing.T) {
		names := make([]string, 0, len(insights.FailingSteps))
		for _, step := range insights.FailingSteps {
			names = append(names, step.Name)
		}
		assert.Equal(t, []string{"s01", "s02", "s03", "s04", "s05", "s06", "s07", "s08", "s09", "s10"}, names)
	})
}
