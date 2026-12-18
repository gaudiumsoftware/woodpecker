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

package store_test

import (
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"

	"go.woodpecker-ci.org/woodpecker/v3/server/model"
	"go.woodpecker-ci.org/woodpecker/v3/server/store"
	store_mocks "go.woodpecker-ci.org/woodpecker/v3/server/store/mocks"
)

// gaudiumCapableStore is an upstream store that also answers the aggregate queries.
type gaudiumCapableStore struct {
	*store_mocks.MockStore
}

func (gaudiumCapableStore) RecentPipelineStatuses([]int64, int) (map[int64]*model.RepoRecent, error) {
	return nil, nil
}

func (gaudiumCapableStore) RepoInsights(int64) (*model.RepoInsights, error) {
	return nil, nil
}

func (gaudiumCapableStore) PipelineWorkflowStates(int64, []int64) (map[int64][]model.WorkflowState, error) {
	return nil, nil
}

func contextWithStore(s store.Store) *gin.Context {
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	store.ToContext(c, s)
	return c
}

func TestGaudiumFromContext(t *testing.T) {
	t.Run("upstream mock does not implement the aggregate queries", func(t *testing.T) {
		_, ok := store.GaudiumFromContext(contextWithStore(store_mocks.NewMockStore(t)))
		assert.False(t, ok)
	})

	t.Run("store that implements them", func(t *testing.T) {
		capable := gaudiumCapableStore{store_mocks.NewMockStore(t)}
		got, ok := store.GaudiumFromContext(contextWithStore(capable))
		assert.True(t, ok)
		assert.Equal(t, capable, got)
	})

	t.Run("no store in the context", func(t *testing.T) {
		gin.SetMode(gin.TestMode)
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		_, ok := store.GaudiumFromContext(c)
		assert.False(t, ok)
	})
}
