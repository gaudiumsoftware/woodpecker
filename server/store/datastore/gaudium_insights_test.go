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
