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
	"strconv"

	"github.com/gin-gonic/gin"

	"go.woodpecker-ci.org/woodpecker/v3/server/model"
	"go.woodpecker-ci.org/woodpecker/v3/server/router/middleware/session"
	"go.woodpecker-ci.org/woodpecker/v3/server/store"
)

const (
	gaudiumRecentDefault = 10
	gaudiumRecentMax     = 20
)

const gaudiumStoreUnsupported = "the store does not support the aggregate queries"

// GetGaudiumRecentRepos
//
//	@Summary		Get the last pipelines of the user's repositories
//	@Description	For each active repository of GET /user/repos, its last n pipelines (newest first) and the median duration in seconds of the successful ones.
//	@Router			/gaudium/user/repos/recent [get]
//	@Produce		json
//	@Success		200	{array}	RepoRecent
//	@Tags			Gaudium
//	@Param			Authorization	header	string	true	"Insert your personal access token"			default(Bearer <personal access token>)
//	@Param			n				query	int		false	"pipelines per repository, from 1 to 20"	default(10)
func GetGaudiumRecentRepos(c *gin.Context) {
	n := gaudiumRecentDefault
	if raw := c.Query("n"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > gaudiumRecentMax {
			c.String(http.StatusBadRequest, "n must be between 1 and %d", gaudiumRecentMax)
			return
		}
		n = parsed
	}

	gaudiumStore, ok := store.GaudiumFromContext(c)
	if !ok {
		c.String(http.StatusInternalServerError, gaudiumStoreUnsupported)
		return
	}

	// The same repositories as GetRepos without "all".
	repos, err := store.FromContext(c).RepoList(session.User(c), true, true, &model.RepoFilter{})
	if err != nil {
		c.String(http.StatusInternalServerError, "Error fetching repository list. %s", err)
		return
	}

	repoIDs := make([]int64, len(repos))
	for i, repo := range repos {
		repoIDs[i] = repo.ID
	}

	recent, err := gaudiumStore.RecentPipelineStatuses(repoIDs, n)
	if err != nil {
		c.String(http.StatusInternalServerError, "Error fetching the last pipelines. %s", err)
		return
	}

	result := make([]*model.RepoRecent, 0, len(repos))
	for _, id := range repoIDs {
		result = append(result, recent[id])
	}
	c.JSON(http.StatusOK, result)
}

// GetGaudiumRepoInsights
//
//	@Summary		Get the health metrics of a repository
//	@Description	Success rate, median duration of the successful pipelines and median queue wait over the last 50 pipelines, and the steps that failed the most over the last 20 finished ones. Durations are in seconds; a metric without data is null.
//	@Router			/gaudium/repos/{repo_id}/insights [get]
//	@Produce		json
//	@Success		200	{object}	RepoInsights
//	@Tags			Gaudium
//	@Param			Authorization	header	string	true	"Insert your personal access token"	default(Bearer <personal access token>)
//	@Param			repo_id			path	int		true	"the repository id"
func GetGaudiumRepoInsights(c *gin.Context) {
	gaudiumStore, ok := store.GaudiumFromContext(c)
	if !ok {
		c.String(http.StatusInternalServerError, gaudiumStoreUnsupported)
		return
	}

	insights, err := gaudiumStore.RepoInsights(session.Repo(c).ID)
	if err != nil {
		c.String(http.StatusInternalServerError, "Error fetching the repository insights. %s", err)
		return
	}
	c.JSON(http.StatusOK, insights)
}
