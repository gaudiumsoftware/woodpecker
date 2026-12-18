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

func TestGaudiumPipelineWorkflowStates(t *testing.T) {
	s, closer := newTestStore(t, new(model.Pipeline), new(model.Workflow))
	defer closer()

	insertGaudiumPipelines(t, s,
		gaudiumPipeline(1, 10, model.StatusSuccess, 10),
		gaudiumPipeline(1, 11, model.StatusFailure, 10),
		gaudiumPipeline(1, 12, model.StatusRunning, -1),
		gaudiumPipeline(1, 13, model.StatusPending, -1),
		// Same number in another repository.
		gaudiumPipeline(2, 11, model.StatusSuccess, 10),
	)
	pipelineID := func(repoID, number int64) int64 {
		p := new(model.Pipeline)
		has, err := s.engine.Where("repo_id = ? AND number = ?", repoID, number).Get(p)
		require.NoError(t, err)
		require.True(t, has)
		return p.ID
	}

	// Inserted out of pid order.
	_, err := s.engine.Insert([]*model.Workflow{
		{PipelineID: pipelineID(1, 11), PID: 2, Name: "test", State: model.StatusFailure},
		{PipelineID: pipelineID(1, 11), PID: 1, Name: "build", State: model.StatusSuccess},
		{PipelineID: pipelineID(1, 10), PID: 1, Name: "build", State: model.StatusSuccess},
		{PipelineID: pipelineID(1, 12), PID: 3, Name: "deploy", State: model.StatusPending},
		{PipelineID: pipelineID(1, 12), PID: 1, Name: "build", State: model.StatusRunning},
		{PipelineID: pipelineID(2, 11), PID: 1, Name: "other", State: model.StatusSuccess},
	})
	require.NoError(t, err)

	t.Run("workflows by number, ordered by pid", func(t *testing.T) {
		states, err := s.PipelineWorkflowStates(1, []int64{12, 11, 10})
		require.NoError(t, err)
		assert.Equal(t, map[int64][]model.WorkflowState{
			12: {{Name: "build", State: model.StatusRunning}, {Name: "deploy", State: model.StatusPending}},
			11: {{Name: "build", State: model.StatusSuccess}, {Name: "test", State: model.StatusFailure}},
			10: {{Name: "build", State: model.StatusSuccess}},
		}, states)
	})

	t.Run("unknown numbers and pipelines without workflows are left out", func(t *testing.T) {
		states, err := s.PipelineWorkflowStates(1, []int64{11, 13, 99})
		require.NoError(t, err)
		assert.Equal(t, map[int64][]model.WorkflowState{
			11: {{Name: "build", State: model.StatusSuccess}, {Name: "test", State: model.StatusFailure}},
		}, states)
	})

	t.Run("only the asked repository", func(t *testing.T) {
		states, err := s.PipelineWorkflowStates(2, []int64{11, 12})
		require.NoError(t, err)
		assert.Equal(t, map[int64][]model.WorkflowState{
			11: {{Name: "other", State: model.StatusSuccess}},
		}, states)
	})

	t.Run("no numbers", func(t *testing.T) {
		states, err := s.PipelineWorkflowStates(1, nil)
		require.NoError(t, err)
		assert.Empty(t, states)
	})
}
