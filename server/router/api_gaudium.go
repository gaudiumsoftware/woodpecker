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
	"github.com/gin-gonic/gin"

	"go.woodpecker-ci.org/woodpecker/v3/server/api"
	"go.woodpecker-ci.org/woodpecker/v3/server/router/middleware/session"
)

// gaudiumRoutes registers the aggregate endpoints of the Gaudium screens (G-007),
// with the same access rules as the upstream routes they summarize.
func gaudiumRoutes(apiBase *gin.RouterGroup) {
	gaudium := apiBase.Group("/gaudium")
	{
		gaudium.GET("/user/repos/recent", session.MustUser(), api.GetGaudiumRecentRepos)
		gaudium.GET("/repos/:repo_id/insights",
			session.SetRepo(),
			session.SetPerm(),
			session.MustPull,
			api.GetGaudiumRepoInsights)
		gaudium.GET("/repos/:repo_id/pipelines/workflow-states",
			session.SetRepo(),
			session.SetPerm(),
			session.MustPull,
			api.GetGaudiumWorkflowStates)
	}
}
