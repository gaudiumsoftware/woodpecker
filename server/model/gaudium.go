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

package model

// PipelineStatus is the slice of a pipeline that the repository lists need to draw
// a status strip.
type PipelineStatus struct {
	Number   int64        `json:"number"`
	Status   StatusValue  `json:"status"`
	Event    WebhookEvent `json:"event"`
	Created  int64        `json:"created"`
	Started  int64        `json:"started"`
	Finished int64        `json:"finished"`
} //	@name	PipelineStatus

// RepoRecent holds the last pipelines of a repository, newest first, and the
// median duration in seconds of the successful ones among them (nil without any).
type RepoRecent struct {
	RepoID                int64            `json:"repo_id"`
	Pipelines             []PipelineStatus `json:"pipelines"`
	MedianSuccessDuration *int64           `json:"median_success_duration"`
} //	@name	RepoRecent

// WorkflowState is the slice of a workflow that a pipeline list needs to draw the
// strip of its workflows.
type WorkflowState struct {
	Name  string      `json:"name"`
	State StatusValue `json:"state"`
} //	@name	WorkflowState

// StepFailures counts how often a step failed among the runs it had.
type StepFailures struct {
	Name     string `json:"name"`
	Failures int64  `json:"failures"`
	Runs     int64  `json:"runs"`
} //	@name	StepFailures

// RepoInsights holds the health metrics of a repository: rates and medians over
// its last 50 pipelines and the failing steps over its last 20 finished ones.
// Durations are in seconds; a metric without data is nil.
type RepoInsights struct {
	Sample                int64          `json:"sample"`
	SuccessRate           *float64       `json:"success_rate"`
	FailedCount           int64          `json:"failed_count"`
	MedianSuccessDuration *int64         `json:"median_success_duration"`
	SampleSuccess         int64          `json:"sample_success"`
	MedianQueueWait       *int64         `json:"median_queue_wait"`
	FailingSteps          []StepFailures `json:"failing_steps"`
	UnstableStep          *StepFailures  `json:"unstable_step"`
} //	@name	RepoInsights
