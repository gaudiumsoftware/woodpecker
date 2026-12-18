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

//go:build test

package router

import (
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"

	"go.woodpecker-ci.org/woodpecker/v3/server"
	forge_mocks "go.woodpecker-ci.org/woodpecker/v3/server/forge/mocks"
	"go.woodpecker-ci.org/woodpecker/v3/server/model"
	manager_mocks "go.woodpecker-ci.org/woodpecker/v3/server/services/mocks"
	"go.woodpecker-ci.org/woodpecker/v3/server/store"
	"go.woodpecker-ci.org/woodpecker/v3/server/store/datastore"
)

// The aggregate routes ask for the same session and permissions as the upstream
// routes they summarize (G-007).
func TestGaudiumAggregateRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	s := datastore.NewTestStore(t)

	alice := &model.User{Login: "alice", ForgeID: 1, ForgeRemoteID: "u-alice", Hash: "hash-alice"}
	require.NoError(t, s.CreateUser(alice))
	bob := &model.User{Login: "bob", ForgeID: 1, ForgeRemoteID: "u-bob", Hash: "hash-bob"}
	require.NoError(t, s.CreateUser(bob))

	repo := &model.Repo{
		ForgeID: 1, ForgeRemoteID: "r-app", Owner: "acme", Name: "app", FullName: "acme/app",
		UserID: alice.ID, WebhookSecret: "secret-app", IsActive: true, Visibility: model.VisibilityPrivate,
	}
	require.NoError(t, s.CreateRepo(repo))
	// Recently synced permissions, so the forge is not asked again.
	now := time.Now().Unix()
	require.NoError(t, s.PermUpsert(&model.Perm{UserID: alice.ID, RepoID: repo.ID, Pull: true, Push: true, Synced: now}))
	require.NoError(t, s.PermUpsert(&model.Perm{UserID: bob.ID, RepoID: repo.ID, Synced: now}))

	manager := manager_mocks.NewMockManager(t)
	manager.On("ForgeFromRepo", mock.Anything).Return(forge_mocks.NewMockForge(t), nil).Maybe()
	previous := server.Config.Services.Manager
	server.Config.Services.Manager = manager
	t.Cleanup(func() { server.Config.Services.Manager = previous })

	repoPath := "/api/repos/" + strconv.FormatInt(repo.ID, 10)
	recentPath := "/api/gaudium/user/repos/recent"
	insightsPath := "/api/gaudium/repos/" + strconv.FormatInt(repo.ID, 10) + "/insights"
	workflowStatesPath := "/api/gaudium/repos/" + strconv.FormatInt(repo.ID, 10) + "/pipelines/workflow-states?numbers=1"

	get := func(user *model.User, path string) *httptest.ResponseRecorder {
		e := gin.New()
		e.Use(func(c *gin.Context) {
			store.ToContext(c, s)
			if user != nil {
				c.Set("user", user)
			}
			c.Next()
		})
		apiRoutes(e.Group(""))
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		return rec
	}

	t.Run("without session", func(t *testing.T) {
		assert.Equal(t, http.StatusUnauthorized, get(nil, recentPath).Code)
		assert.Equal(t, http.StatusUnauthorized, get(nil, insightsPath).Code)
		assert.Equal(t, http.StatusUnauthorized, get(nil, workflowStatesPath).Code)
	})

	t.Run("user without access to a private repository gets what GET /api/repos/:repo_id gives", func(t *testing.T) {
		upstream := get(bob, repoPath).Code
		assert.Equal(t, http.StatusNotFound, upstream)
		assert.Equal(t, upstream, get(bob, insightsPath).Code)
		assert.Equal(t, upstream, get(bob, workflowStatesPath).Code)
	})

	t.Run("user with access", func(t *testing.T) {
		recent := get(alice, recentPath)
		require.Equal(t, http.StatusOK, recent.Code, recent.Body.String())
		assert.JSONEq(t, `[{"repo_id": `+strconv.FormatInt(repo.ID, 10)+`, "pipelines": [], "median_success_duration": null}]`, recent.Body.String())

		insights := get(alice, insightsPath)
		require.Equal(t, http.StatusOK, insights.Code, insights.Body.String())
		assert.Contains(t, insights.Body.String(), `"sample":0`)

		workflowStates := get(alice, workflowStatesPath)
		require.Equal(t, http.StatusOK, workflowStates.Code, workflowStates.Body.String())
		assert.JSONEq(t, `{}`, workflowStates.Body.String())
	})
}
