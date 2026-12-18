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
	"errors"
	"slices"

	"xorm.io/builder"

	"go.woodpecker-ci.org/woodpecker/v3/server/model"
	"go.woodpecker-ci.org/woodpecker/v3/server/store"
)

var _ store.GaudiumStore = new(storage)

type gaudiumPipelineRow struct {
	RepoID   int64              `xorm:"repo_id"`
	Number   int64              `xorm:"number"`
	Status   model.StatusValue  `xorm:"status"`
	Event    model.WebhookEvent `xorm:"event"`
	Created  int64              `xorm:"created"`
	Started  int64              `xorm:"started"`
	Finished int64              `xorm:"finished"`
}

func (r *gaudiumPipelineRow) status() model.PipelineStatus {
	return model.PipelineStatus{
		Number:   r.Number,
		Status:   r.Status,
		Event:    r.Event,
		Created:  r.Created,
		Started:  r.Started,
		Finished: r.Finished,
	}
}

// RecentPipelineStatuses returns the last n pipelines of each repository, newest
// first, with one query for all of them. Numbering by repository may have gaps
// (deleted pipelines), so the window counts rows instead of numbers.
func (s storage) RecentPipelineStatuses(repoIDs []int64, n int) (map[int64]*model.RepoRecent, error) {
	recent := make(map[int64]*model.RepoRecent, len(repoIDs))
	for _, id := range repoIDs {
		recent[id] = &model.RepoRecent{RepoID: id, Pipelines: []model.PipelineStatus{}}
	}
	if len(repoIDs) == 0 || n <= 0 {
		return recent, nil
	}

	inRepos, args, err := builder.ToSQL(builder.In("repo_id", repoIDs))
	if err != nil {
		return nil, err
	}
	query := "SELECT repo_id, number, status, event, created, started, finished FROM (" +
		"SELECT repo_id, number, status, event, created, started, finished, " +
		"ROW_NUMBER() OVER (PARTITION BY repo_id ORDER BY number DESC) AS rn " +
		"FROM pipelines WHERE " + inRepos +
		") latest WHERE rn <= ? ORDER BY repo_id, number DESC"

	rows := make([]*gaudiumPipelineRow, 0, len(repoIDs)*n)
	if err := s.engine.SQL(query, append(args, n)...).Find(&rows); err != nil {
		return nil, err
	}

	durations := make(map[int64][]int64, len(repoIDs))
	for _, row := range rows {
		r, ok := recent[row.RepoID]
		if !ok {
			continue
		}
		r.Pipelines = append(r.Pipelines, row.status())
		if d, ok := successDuration(row); ok {
			durations[row.RepoID] = append(durations[row.RepoID], d)
		}
	}
	for id, r := range recent {
		r.MedianSuccessDuration = median(durations[id])
	}

	return recent, nil
}

// RepoInsights is not implemented yet.
func (s storage) RepoInsights(int64) (*model.RepoInsights, error) {
	return nil, errors.New("repository insights are not implemented yet")
}

// successDuration is how long a successful pipeline ran.
func successDuration(p *gaudiumPipelineRow) (int64, bool) {
	if p.Status != model.StatusSuccess || p.Started <= 0 || p.Finished < p.Started {
		return 0, false
	}
	return p.Finished - p.Started, true
}

// median of the values, rounded down, or nil without values.
func median(values []int64) *int64 {
	if len(values) == 0 {
		return nil
	}
	sorted := slices.Clone(values)
	slices.Sort(sorted)
	mid := len(sorted) / 2
	m := sorted[mid]
	if len(sorted)%2 == 0 {
		m = (sorted[mid-1] + sorted[mid]) / 2
	}
	return &m
}
