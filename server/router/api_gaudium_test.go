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
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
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
