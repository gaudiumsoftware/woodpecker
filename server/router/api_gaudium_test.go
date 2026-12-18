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

package router

import (
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"

	"go.woodpecker-ci.org/woodpecker/v3/server"
	forge_mocks "go.woodpecker-ci.org/woodpecker/v3/server/forge/mocks"
	"go.woodpecker-ci.org/woodpecker/v3/server/model"
	manager_mocks "go.woodpecker-ci.org/woodpecker/v3/server/services/mocks"
	store_mocks "go.woodpecker-ci.org/woodpecker/v3/server/store/mocks"
)

// The web UI and the CLI post to this path to restart only the failed workflows
// (G-005, port of upstream #7354).
func TestRestartFailedRoute(t *testing.T) {
	gin.SetMode(gin.TestMode)
	e := gin.New()
	apiRoutes(e.Group(""))

	handlers := make(map[string]string)
	for _, route := range e.Routes() {
		handlers[route.Method+" "+route.Path] = route.Handler
	}

	assert.Equal(t,
		"go.woodpecker-ci.org/woodpecker/v3/server/api.PostPipelineRestartFailed",
		handlers["POST /api/repos/:repo_id/pipelines/:pipeline_number/restart-failed"])
}

// Restarting only the failed workflows asks for the same push permission as a full
// restart, also on a public repo that anyone can read.
func TestRestartFailedNeedsPushPermission(t *testing.T) {
	gin.SetMode(gin.TestMode)

	repo := &model.Repo{ID: 1, FullName: "acme/app", ForgeID: 1, Visibility: model.VisibilityPublic}
	reader := &model.User{ID: 2, Login: "alice", ForgeID: 1}

	_store := store_mocks.NewMockStore(t)
	_store.On("GetRepo", repo.ID).Return(repo, nil)
	_store.On("PermFind", reader, repo).Return(&model.Perm{Pull: true, Synced: time.Now().Unix()}, nil).Maybe()
	// Reached only past the permission check.
	_store.On("GetPipelineNumber", repo, int64(5)).Return(nil, errors.New("past the permission check")).Maybe()

	manager := manager_mocks.NewMockManager(t)
	manager.On("ForgeFromRepo", repo).Return(forge_mocks.NewMockForge(t), nil)
	previous := server.Config.Services.Manager
	server.Config.Services.Manager = manager
	t.Cleanup(func() { server.Config.Services.Manager = previous })

	for _, tc := range []struct {
		name   string
		user   *model.User
		status int
	}{
		{name: "guest", user: nil, status: http.StatusUnauthorized},
		{name: "user without push", user: reader, status: http.StatusNotFound},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := gin.New()
			e.Use(func(c *gin.Context) {
				c.Set("store", _store)
				if tc.user != nil {
					c.Set("user", tc.user)
				}
				c.Next()
			})
			apiRoutes(e.Group(""))

			for _, path := range []string{"/api/repos/1/pipelines/5", "/api/repos/1/pipelines/5/restart-failed"} {
				rec := httptest.NewRecorder()
				e.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, nil))
				assert.Equal(t, tc.status, rec.Code, path)
			}
		})
	}
}

// A user with push gets through the route to the handler with the pipeline loaded, where a
// blocked pipeline is refused.
func TestRestartFailedReachesTheHandlerWithThePipeline(t *testing.T) {
	gin.SetMode(gin.TestMode)

	repo := &model.Repo{ID: 1, UserID: 3, FullName: "acme/app", ForgeID: 1, Visibility: model.VisibilityPublic}
	writer := &model.User{ID: 2, Login: "alice", ForgeID: 1}
	owner := &model.User{ID: 3, Login: "acme", ForgeID: 1}

	_store := store_mocks.NewMockStore(t)
	_store.On("GetRepo", repo.ID).Return(repo, nil)
	_store.On("PermFind", writer, repo).Return(&model.Perm{Pull: true, Push: true, Synced: time.Now().Unix()}, nil)
	_store.On("GetPipelineNumber", repo, int64(5)).Return(&model.Pipeline{ID: 50, RepoID: repo.ID, Number: 5, Status: model.StatusBlocked}, nil)
	_store.On("GetUser", repo.UserID).Return(owner, nil)

	_forge := forge_mocks.NewMockForge(t)
	manager := manager_mocks.NewMockManager(t)
	manager.On("ForgeFromRepo", repo).Return(_forge, nil)
	manager.On("ForgeFromUser", owner).Return(_forge, nil)
	previous := server.Config.Services.Manager
	server.Config.Services.Manager = manager
	t.Cleanup(func() { server.Config.Services.Manager = previous })

	e := gin.New()
	e.Use(gin.RecoveryWithWriter(io.Discard))
	e.Use(func(c *gin.Context) {
		c.Set("store", _store)
		c.Set("user", writer)
		c.Next()
	})
	apiRoutes(e.Group(""))

	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/repos/1/pipelines/5/restart-failed", nil))

	assert.Equal(t, http.StatusBadRequest, rec.Code)
	assert.Contains(t, rec.Body.String(), "cannot restart a pipeline with status blocked")
}
