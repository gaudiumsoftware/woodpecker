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

package pipeline

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"go.woodpecker-ci.org/woodpecker/v3/pipeline/frontend/builder"
	"go.woodpecker-ci.org/woodpecker/v3/pipeline/frontend/yaml/constraint"
	"go.woodpecker-ci.org/woodpecker/v3/server/model"
)

// Spec edge case: a failed workflow that is no longer in the pipeline config
// is skipped and the rest still runs.
func TestWorkflowSelectionSkipsFailedWorkflowRemovedFromConfig(t *testing.T) {
	t.Parallel()

	old := ran(1,
		&model.Workflow{ID: 10, Name: "build", State: model.StatusSuccess},
		&model.Workflow{ID: 11, Name: "unit", State: model.StatusFailure, DependsOn: []string{"build"}},
		&model.Workflow{ID: 12, Name: "e2e", State: model.StatusFailure, DependsOn: []string{"build"}},
		&model.Workflow{ID: 13, Name: "deploy", State: model.StatusSkipped, DependsOn: []string{"unit", "e2e"}},
	)
	s := selectFailedWorkflows(old, model.StatusFailure)
	require.NotNil(t, s)

	item := func(name string, deps ...string) *builder.Item {
		var dependsOn constraint.DependsOn
		for _, dep := range deps {
			dependsOn = append(dependsOn, constraint.Dependency{Name: dep})
		}
		return &builder.Item{Workflow: &builder.Workflow{Name: name}, DependsOn: dependsOn}
	}
	// The new config dropped the e2e workflow.
	kept := s.filterItems([]*builder.Item{
		item("build"),
		item("unit", "build"),
		item("deploy", "unit"),
	})

	names := make([]string, 0, len(kept))
	for _, it := range kept {
		names = append(names, it.Workflow.Name)
	}
	assert.Equal(t, []string{"unit", "deploy"}, names,
		"the failed workflow still in the config and its dependent run; the removed one does not")
}

// When every failed workflow left the config, nothing is left to run.
func TestWorkflowSelectionNothingLeftWhenAllFailedWorkflowsRemoved(t *testing.T) {
	t.Parallel()

	old := ran(1,
		&model.Workflow{ID: 10, Name: "build", State: model.StatusSuccess},
		&model.Workflow{ID: 11, Name: "e2e", State: model.StatusFailure, DependsOn: []string{"build"}},
	)
	s := selectFailedWorkflows(old, model.StatusFailure)
	require.NotNil(t, s)

	kept := s.filterItems([]*builder.Item{{Workflow: &builder.Workflow{Name: "build"}}})
	assert.Empty(t, kept, "a workflow that passed is not rerun on its own")
}

func dependsOnItem(name string, deps ...string) *builder.Item {
	var dependsOn constraint.DependsOn
	for _, dep := range deps {
		dependsOn = append(dependsOn, constraint.Dependency{Name: dep})
	}
	return &builder.Item{Workflow: &builder.Workflow{Name: name}, DependsOn: dependsOn}
}

func itemNames(items []*builder.Item) []string {
	names := make([]string, 0, len(items))
	for _, it := range items {
		names = append(names, it.Workflow.Name)
	}
	return names
}

// Spec RF-01 AC3: the dependents of a failed workflow run again, transitively,
// also through a workflow that passed (one with `runs_on: failure`). The
// workflows are declared in reverse order, so one pass over them is not enough.
func TestWorkflowSelectionRerunsDependentsThroughAWorkflowThatPassed(t *testing.T) {
	t.Parallel()

	old := ran(1,
		&model.Workflow{ID: 14, Name: "d", State: model.StatusSuccess, DependsOn: []string{"c"}},
		&model.Workflow{ID: 13, Name: "c", State: model.StatusSuccess, DependsOn: []string{"b"}},
		&model.Workflow{ID: 12, Name: "b", State: model.StatusSuccess, DependsOn: []string{"a"}},
		&model.Workflow{ID: 11, Name: "a", State: model.StatusFailure},
		&model.Workflow{ID: 15, Name: "e", State: model.StatusSuccess},
	)
	s := selectFailedWorkflows(old, model.StatusFailure)
	require.NotNil(t, s)

	for _, name := range []string{"a", "b", "c", "d"} {
		assert.True(t, s.rerun(name, nil), "%s runs again", name)
	}
	assert.False(t, s.rerun("e", nil), "e does not depend on a")
	assert.Equal(t, map[string]int64{"e": 1}, s.reused(), "only e is reported as reused")

	kept := s.filterItems([]*builder.Item{
		dependsOnItem("d", "c"),
		dependsOnItem("c", "b"),
		dependsOnItem("b", "a"),
		dependsOnItem("a"),
		dependsOnItem("e"),
	})
	assert.Equal(t, []string{"d", "c", "b", "a"}, itemNames(kept))
}

// The config that runs now may add dependencies the old pipeline did not
// have: a workflow that passed and now depends on a rerun one runs again, and
// so does whatever depends on it, whatever the order they are declared in.
func TestWorkflowSelectionRerunsNewDependentsOfTheConfigThatRunsNow(t *testing.T) {
	t.Parallel()

	old := ran(1,
		&model.Workflow{ID: 11, Name: "a", State: model.StatusFailure},
		&model.Workflow{ID: 12, Name: "e", State: model.StatusSuccess},
		&model.Workflow{ID: 13, Name: "h", State: model.StatusSuccess},
		&model.Workflow{ID: 14, Name: "z", State: model.StatusSuccess},
	)
	s := selectFailedWorkflows(old, model.StatusFailure)
	require.NotNil(t, s)

	kept := s.filterItems([]*builder.Item{
		dependsOnItem("h", "e"),
		dependsOnItem("e", "a"),
		dependsOnItem("a"),
		dependsOnItem("z"),
	})
	assert.Equal(t, []string{"h", "e", "a"}, itemNames(kept))
}

// A pipeline canceled while a workflow ran ends killed, not canceled. When that workflow
// still passed, only skipped workflows are left, and they run again.
func TestWorkflowSelectionRerunsTheSkippedWorkflowsOfAKilledPipeline(t *testing.T) {
	t.Parallel()

	old := ran(1,
		&model.Workflow{ID: 10, Name: "build", State: model.StatusSuccess},
		&model.Workflow{ID: 11, Name: "lint", State: model.StatusSkipped},
	)
	s := selectFailedWorkflows(old, model.StatusKilled)
	require.NotNil(t, s, "a killed pipeline can be restarted")

	assert.True(t, s.rerun("lint", nil))
	assert.False(t, s.rerun("build", nil))
	assert.Equal(t, map[string]int64{"build": 1}, s.reused())
}
