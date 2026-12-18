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
	"strings"

	"github.com/gin-gonic/gin"

	"go.woodpecker-ci.org/woodpecker/v3/server/router/middleware/session"
	"go.woodpecker-ci.org/woodpecker/v3/server/store"
)

const gaudiumWorkflowStatesMax = 50

// GetGaudiumWorkflowStates
//
//	@Summary		Get the workflow states of several pipelines
//	@Description	For each requested pipeline number of the repository, the name and state of its workflows ordered by pid. Numbers without a pipeline are left out. The pipeline list of the upstream API carries no workflows.
//	@Router			/gaudium/repos/{repo_id}/pipelines/workflow-states [get]
//	@Produce		json
//	@Success		200	{object}	map[string][]WorkflowState
//	@Tags			Gaudium
//	@Param			Authorization	header	string	true	"Insert your personal access token"	default(Bearer <personal access token>)
//	@Param			repo_id			path	int		true	"the repository id"
//	@Param			numbers			query	string	true	"comma separated pipeline numbers, from 1 to 50"
func GetGaudiumWorkflowStates(c *gin.Context) {
	numbers, ok := parseGaudiumNumbers(c.Query("numbers"))
	if !ok {
		c.String(http.StatusBadRequest, "numbers must be a comma separated list of 1 to %d pipeline numbers", gaudiumWorkflowStatesMax)
		return
	}

	gaudiumStore, ok := store.GaudiumFromContext(c)
	if !ok {
		c.String(http.StatusInternalServerError, gaudiumStoreUnsupported)
		return
	}

	states, err := gaudiumStore.PipelineWorkflowStates(session.Repo(c).ID, numbers)
	if err != nil {
		c.String(http.StatusInternalServerError, "Error fetching the workflow states. %s", err)
		return
	}
	c.JSON(http.StatusOK, states)
}

func parseGaudiumNumbers(raw string) ([]int64, bool) {
	if raw == "" {
		return nil, false
	}
	parts := strings.Split(raw, ",")
	if len(parts) > gaudiumWorkflowStatesMax {
		return nil, false
	}
	numbers := make([]int64, 0, len(parts))
	for _, part := range parts {
		n, err := strconv.ParseInt(strings.TrimSpace(part), 10, 64)
		if err != nil {
			return nil, false
		}
		numbers = append(numbers, n)
	}
	return numbers, true
}
