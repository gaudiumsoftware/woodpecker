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

package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"go.woodpecker-ci.org/woodpecker/v3/server/model"
	"go.woodpecker-ci.org/woodpecker/v3/server/store"
	store_mocks "go.woodpecker-ci.org/woodpecker/v3/server/store/mocks"
)

func getWorkflowStates(t *testing.T, s store.Store, repo *model.Repo, query string) *testContext {
	t.Helper()
	tc := newTestContext(t, s)
	withRepo(repo, &model.Perm{Pull: true})(tc)
	tc.Ctx.Request = httptest.NewRequest(http.MethodGet, "/gaudium/repos/1/pipelines/workflow-states"+query, nil)
	GetGaudiumWorkflowStates(tc.Ctx)
	return tc
}

func TestGaudiumWorkflowStatesHandler(t *testing.T) {
	s := newTestStore(t)
	alice := gaudiumUser(t, s, "alice")
	app := gaudiumRepo(t, s, alice, "app", true, model.Perm{Pull: true})

	// Pipeline 1 has no workflows; pipeline 2 has two, stored out of pid order.
	gaudiumPipeline(t, s, app, model.StatusSuccess, 1, 10)
	gaudiumPipeline(t, s, app, model.StatusFailure, 1, 10)
	pipeline2, err := s.GetPipelineNumber(app, 2)
	require.NoError(t, err)
	require.NoError(t, s.WorkflowsCreate([]*model.Workflow{
		{PipelineID: pipeline2.ID, PID: 2, Name: "test", State: model.StatusFailure},
		{PipelineID: pipeline2.ID, PID: 1, Name: "build", State: model.StatusSuccess},
	}))

	t.Run("workflow states by pipeline number", func(t *testing.T) {
		tc := getWorkflowStates(t, s, app, "?numbers=2,1")
		require.Equal(t, http.StatusOK, tc.Recorder.Code, tc.Recorder.Body.String())
		assert.JSONEq(t, `{
			"2": [{"name": "build", "state": "success"}, {"name": "test", "state": "failure"}]
		}`, tc.Recorder.Body.String())
	})

	t.Run("unknown numbers are left out", func(t *testing.T) {
		tc := getWorkflowStates(t, s, app, "?numbers=98,99")
		require.Equal(t, http.StatusOK, tc.Recorder.Code)
		assert.JSONEq(t, `{}`, tc.Recorder.Body.String())
	})

	fifty := strings.TrimSuffix(strings.Repeat("1,", 50), ",")
	t.Run("50 numbers", func(t *testing.T) {
		tc := getWorkflowStates(t, s, app, "?numbers="+fifty)
		assert.Equal(t, http.StatusOK, tc.Recorder.Code)
	})

	for name, query := range map[string]string{
		"missing":     "",
		"empty":       "?numbers=",
		"51 numbers":  "?numbers=" + fifty + ",2",
		"non-integer": "?numbers=1,two",
		"empty item":  "?numbers=1,,2",
	} {
		t.Run("invalid: "+name, func(t *testing.T) {
			tc := getWorkflowStates(t, s, app, query)
			assert.Equal(t, http.StatusBadRequest, tc.Recorder.Code)
			assert.Contains(t, tc.Recorder.Body.String(), "numbers must be a comma separated list of 1 to 50 pipeline numbers")
		})
	}
}

func TestGaudiumWorkflowStatesWithoutAggregateQueries(t *testing.T) {
	tc := getWorkflowStates(t, store_mocks.NewMockStore(t), &model.Repo{ID: 1, FullName: "acme/app"}, "?numbers=1")
	assert.Equal(t, http.StatusInternalServerError, tc.Recorder.Code)
	assert.Contains(t, tc.Recorder.Body.String(), "the store does not support the aggregate queries")
}
