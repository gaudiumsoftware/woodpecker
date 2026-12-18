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
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"go.woodpecker-ci.org/woodpecker/v3/server"
	forge_mocks "go.woodpecker-ci.org/woodpecker/v3/server/forge/mocks"
	"go.woodpecker-ci.org/woodpecker/v3/server/model"
	manager_mocks "go.woodpecker-ci.org/woodpecker/v3/server/services/mocks"
	"go.woodpecker-ci.org/woodpecker/v3/server/store"
	store_mocks "go.woodpecker-ci.org/woodpecker/v3/server/store/mocks"
)

func gaudiumUser(t *testing.T, s store.Store, login string) *model.User {
	t.Helper()
	user := &model.User{Login: login, ForgeID: 1, ForgeRemoteID: model.ForgeRemoteID("u-" + login), Hash: "hash-" + login}
	require.NoError(t, s.CreateUser(user))
	return user
}

// gaudiumRepo creates a repository and gives the user the permission on it.
func gaudiumRepo(t *testing.T, s store.Store, user *model.User, name string, active bool, perm model.Perm) *model.Repo {
	t.Helper()
	repo := &model.Repo{
		ForgeID:       1,
		ForgeRemoteID: model.ForgeRemoteID("r-" + name),
		Owner:         "acme",
		Name:          name,
		FullName:      "acme/" + name,
		UserID:        user.ID,
		WebhookSecret: "secret-" + name,
		IsActive:      active,
		Visibility:    model.VisibilityPrivate,
	}
	require.NoError(t, s.CreateRepo(repo))
	perm.UserID = user.ID
	perm.RepoID = repo.ID
	require.NoError(t, s.PermUpsert(&perm))
	return repo
}

// gaudiumPipeline creates the next pipeline of the repository with the given status;
// a started pipeline waited wait seconds and, when finished, ran duration seconds.
func gaudiumPipeline(t *testing.T, s store.Store, repo *model.Repo, status model.StatusValue, wait, duration int64, steps ...*model.Step) *model.Pipeline {
	t.Helper()
	pipeline := &model.Pipeline{RepoID: repo.ID, Status: status, Event: model.EventPush}
	require.NoError(t, s.CreatePipeline(pipeline, steps...))
	if wait >= 0 {
		pipeline.Started = pipeline.Created + wait
		if duration >= 0 {
			pipeline.Finished = pipeline.Started + duration
		}
	}
	require.NoError(t, s.UpdatePipeline(pipeline))
	return pipeline
}

func mustMarshal(t *testing.T, v any) []byte {
	t.Helper()
	b, err := json.Marshal(v)
	require.NoError(t, err)
	return b
}

func getRecentRepos(t *testing.T, s store.Store, user *model.User, query string) *testContext {
	t.Helper()
	tc := newTestContext(t, s)
	withUser(user)(tc)
	tc.Ctx.Request = httptest.NewRequest(http.MethodGet, "/gaudium/user/repos/recent"+query, nil)
	GetGaudiumRecentRepos(tc.Ctx)
	return tc
}

func TestGaudiumRecentRepos(t *testing.T) {
	s := newTestStore(t)

	alice := gaudiumUser(t, s, "alice")
	push := model.Perm{Pull: true, Push: true}
	app := gaudiumRepo(t, s, alice, "app", true, push)
	lib := gaudiumRepo(t, s, alice, "lib", true, model.Perm{Pull: true, Push: true, Admin: true})
	gaudiumRepo(t, s, alice, "inactive", false, push)
	gaudiumRepo(t, s, alice, "readonly", true, model.Perm{Pull: true})

	bob := gaudiumUser(t, s, "bob")
	gaudiumRepo(t, s, bob, "bobs", true, push)

	// app: 12 pipelines; the 10 newest are 3..12. Successes 3..11 ran 10*i seconds, 12 is running.
	for i := int64(1); i <= 11; i++ {
		gaudiumPipeline(t, s, app, model.StatusSuccess, 5, 10*i)
	}
	gaudiumPipeline(t, s, app, model.StatusRunning, 5, -1)

	t.Run("same repositories as GET /user/repos, with their last pipelines", func(t *testing.T) {
		tc := getRecentRepos(t, s, alice, "")
		require.Equal(t, http.StatusOK, tc.Recorder.Code, tc.Recorder.Body.String())

		var recent []*model.RepoRecent
		tc.decodeJSON(t, &recent)
		require.Len(t, recent, 2)

		assert.Equal(t, app.ID, recent[0].RepoID)
		numbers := make([]int64, 0, len(recent[0].Pipelines))
		for _, p := range recent[0].Pipelines {
			numbers = append(numbers, p.Number)
		}
		// n absent: 10
		assert.Equal(t, []int64{12, 11, 10, 9, 8, 7, 6, 5, 4, 3}, numbers)
		assert.Equal(t, model.StatusRunning, recent[0].Pipelines[0].Status)
		assert.Equal(t, model.EventPush, recent[0].Pipelines[0].Event)
		// successes 3..11: 30..110 seconds
		require.NotNil(t, recent[0].MedianSuccessDuration)
		assert.EqualValues(t, 70, *recent[0].MedianSuccessDuration)

		assert.Equal(t, lib.ID, recent[1].RepoID)
		assert.JSONEq(t,
			`{"repo_id": `+strItoa(lib.ID)+`, "pipelines": [], "median_success_duration": null}`,
			string(mustMarshal(t, recent[1])))
		assert.Contains(t, tc.Recorder.Body.String(), `"pipelines":[]`)

		// The list of GET /user/repos for the same user.
		manager := manager_mocks.NewMockManager(t)
		manager.On("ForgeFromUser", alice).Return(forge_mocks.NewMockForge(t), nil)
		previous := server.Config.Services.Manager
		server.Config.Services.Manager = manager
		t.Cleanup(func() { server.Config.Services.Manager = previous })

		reposTC := newTestContext(t, s)
		withUser(alice)(reposTC)
		GetRepos(reposTC.Ctx)
		require.Equal(t, http.StatusOK, reposTC.Recorder.Code)
		var repos []*model.RepoLastPipeline
		reposTC.decodeJSON(t, &repos)
		upstreamIDs := make([]int64, 0, len(repos))
		for _, r := range repos {
			upstreamIDs = append(upstreamIDs, r.ID)
		}
		assert.Equal(t, upstreamIDs, []int64{recent[0].RepoID, recent[1].RepoID})
	})

	t.Run("n chooses how many pipelines", func(t *testing.T) {
		tc := getRecentRepos(t, s, alice, "?n=2")
		require.Equal(t, http.StatusOK, tc.Recorder.Code)
		var recent []*model.RepoRecent
		tc.decodeJSON(t, &recent)
		require.Len(t, recent, 2)
		require.Len(t, recent[0].Pipelines, 2)
		assert.EqualValues(t, 12, recent[0].Pipelines[0].Number)
		assert.EqualValues(t, 11, recent[0].Pipelines[1].Number)
	})

	t.Run("user without repositories", func(t *testing.T) {
		carol := gaudiumUser(t, s, "carol")
		tc := getRecentRepos(t, s, carol, "")
		require.Equal(t, http.StatusOK, tc.Recorder.Code)
		assert.JSONEq(t, `[]`, tc.Recorder.Body.String())
	})

	for _, query := range []string{"?n=0", "?n=21", "?n=ten"} {
		t.Run("invalid "+query, func(t *testing.T) {
			tc := getRecentRepos(t, s, alice, query)
			assert.Equal(t, http.StatusBadRequest, tc.Recorder.Code)
			assert.Contains(t, tc.Recorder.Body.String(), "n must be between 1 and 20")
		})
	}
}

func TestGaudiumRecentReposWithoutAggregateQueries(t *testing.T) {
	tc := getRecentRepos(t, store_mocks.NewMockStore(t), &model.User{ID: 1, Login: "alice"}, "")
	assert.Equal(t, http.StatusInternalServerError, tc.Recorder.Code)
	assert.Contains(t, tc.Recorder.Body.String(), "the store does not support the aggregate queries")
}

func getRepoInsights(t *testing.T, s store.Store, repo *model.Repo) *testContext {
	t.Helper()
	tc := newTestContext(t, s)
	withRepo(repo, &model.Perm{Pull: true})(tc)
	GetGaudiumRepoInsights(tc.Ctx)
	return tc
}

func TestGaudiumRepoInsightsHandler(t *testing.T) {
	s := newTestStore(t)
	alice := gaudiumUser(t, s, "alice")
	app := gaudiumRepo(t, s, alice, "app", true, model.Perm{Pull: true})
	empty := gaudiumRepo(t, s, alice, "empty", true, model.Perm{Pull: true})

	steps := func(test model.StatusValue, testFailure string) []*model.Step {
		return []*model.Step{
			{PID: 1, Name: "build", State: model.StatusSuccess},
			{PID: 2, Name: "test", State: test, Failure: testFailure},
		}
	}
	seed := func(status model.StatusValue, wait, duration int64, stepList []*model.Step) {
		gaudiumPipeline(t, s, app, status, wait, duration, stepList...)
	}
	seed(model.StatusSuccess, 4, 100, steps(model.StatusSuccess, ""))
	seed(model.StatusFailure, 6, 50, steps(model.StatusFailure, model.FailureFail))
	seed(model.StatusSuccess, 8, 300, steps(model.StatusFailure, model.FailureIgnore))
	seed(model.StatusRunning, 10, -1, steps(model.StatusRunning, ""))

	t.Run("repository with pipelines", func(t *testing.T) {
		tc := getRepoInsights(t, s, app)
		require.Equal(t, http.StatusOK, tc.Recorder.Code, tc.Recorder.Body.String())

		var insights model.RepoInsights
		tc.decodeJSON(t, &insights)
		assert.EqualValues(t, 4, insights.Sample)
		require.NotNil(t, insights.SuccessRate)
		assert.InDelta(t, 2.0/3.0, *insights.SuccessRate, 1e-9)
		assert.EqualValues(t, 1, insights.FailedCount)
		assert.EqualValues(t, 2, insights.SampleSuccess)
		require.NotNil(t, insights.MedianSuccessDuration)
		assert.EqualValues(t, 200, *insights.MedianSuccessDuration)
		require.NotNil(t, insights.MedianQueueWait)
		assert.EqualValues(t, 7, *insights.MedianQueueWait)
		assert.Equal(t, []model.StepFailures{{Name: "test", Failures: 1, Runs: 3}}, insights.FailingSteps)
		assert.Equal(t, &model.StepFailures{Name: "test", Failures: 1, Runs: 3}, insights.UnstableStep)
	})

	t.Run("repository without pipelines", func(t *testing.T) {
		tc := getRepoInsights(t, s, empty)
		require.Equal(t, http.StatusOK, tc.Recorder.Code)
		assert.JSONEq(t, `{
			"sample": 0,
			"success_rate": null,
			"failed_count": 0,
			"median_success_duration": null,
			"sample_success": 0,
			"median_queue_wait": null,
			"failing_steps": [],
			"unstable_step": null
		}`, tc.Recorder.Body.String())
	})
}

func TestGaudiumRepoInsightsWithoutAggregateQueries(t *testing.T) {
	tc := getRepoInsights(t, store_mocks.NewMockStore(t), &model.Repo{ID: 1, FullName: "acme/app"})
	assert.Equal(t, http.StatusInternalServerError, tc.Recorder.Code)
	assert.Contains(t, tc.Recorder.Body.String(), "the store does not support the aggregate queries")
}
