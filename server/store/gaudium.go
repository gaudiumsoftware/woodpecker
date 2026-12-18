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

package store

import (
	"context"

	"go.woodpecker-ci.org/woodpecker/v3/server/model"
)

// GaudiumStore holds the aggregate queries of the Gaudium screens. It stays apart
// from Store so the upstream interface and its generated mocks are left untouched;
// the datastore implements both.
type GaudiumStore interface {
	// RecentPipelineStatuses returns, for every requested repository, its last n
	// pipelines newest first and the median duration of the successful ones.
	//
	// SPEC_DEVIATION: the design returns map[int64][]PipelineStatus.
	// Reason: the median of each repository travels with its pipelines.
	RecentPipelineStatuses(repoIDs []int64, n int) (map[int64]*model.RepoRecent, error)
	// RepoInsights returns the health metrics of a repository.
	RepoInsights(repoID int64) (*model.RepoInsights, error)
	// PipelineWorkflowStates returns the workflows of the requested pipelines of a
	// repository, by pipeline number and ordered by pid. Numbers without a
	// pipeline are left out.
	PipelineWorkflowStates(repoID int64, numbers []int64) (map[int64][]model.WorkflowState, error)
}

// GaudiumFromContext returns the store of the context as a GaudiumStore, and false
// when there is no store or it does not implement the aggregate queries.
func GaudiumFromContext(c context.Context) (GaudiumStore, bool) {
	s, ok := FromContext(c).(GaudiumStore)
	return s, ok
}
