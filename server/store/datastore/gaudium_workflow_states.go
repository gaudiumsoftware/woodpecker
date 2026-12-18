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
	"xorm.io/builder"

	"go.woodpecker-ci.org/woodpecker/v3/server/model"
)

type gaudiumWorkflowRow struct {
	Number int64             `xorm:"number"`
	Name   string            `xorm:"name"`
	State  model.StatusValue `xorm:"state"`
}

// PipelineWorkflowStates returns the workflows of the requested pipelines of a
// repository with one query, joining workflows to pipelines by the unique
// (repo_id, number) index.
func (s storage) PipelineWorkflowStates(repoID int64, numbers []int64) (map[int64][]model.WorkflowState, error) {
	states := make(map[int64][]model.WorkflowState, len(numbers))
	if len(numbers) == 0 {
		return states, nil
	}

	inNumbers, args, err := builder.ToSQL(builder.In("pipelines.number", numbers))
	if err != nil {
		return nil, err
	}
	query := "SELECT pipelines.number, workflows.name, workflows.state " +
		"FROM workflows INNER JOIN pipelines ON pipelines.id = workflows.pipeline_id " +
		"WHERE pipelines.repo_id = ? AND " + inNumbers + " " +
		"ORDER BY pipelines.number DESC, workflows.pid"

	rows := make([]*gaudiumWorkflowRow, 0, len(numbers))
	if err := s.engine.SQL(query, append([]any{repoID}, args...)...).Find(&rows); err != nil {
		return nil, err
	}

	for _, row := range rows {
		states[row.Number] = append(states[row.Number], model.WorkflowState{Name: row.Name, State: row.State})
	}
	return states, nil
}
