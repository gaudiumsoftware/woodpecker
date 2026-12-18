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
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/urfave/cli/v3"
)

// runPipelineStart runs `pipeline start` against a fake server and returns the
// requests it got and what the command printed. The command builds its own
// client from the flags, so the server stands in for the API.
func runPipelineStart(t *testing.T, args ...string) (requests []string, output string) {
	t.Helper()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests = append(requests, r.Method+" "+r.URL.Path+"?"+r.URL.RawQuery)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":8,"number":8}`))
	}))
	defer srv.Close()

	root := &cli.Command{
		Name: "woodpecker-cli",
		Flags: []cli.Flag{
			&cli.StringFlag{Name: "server"},
			&cli.StringFlag{Name: "token"},
			&cli.BoolFlag{Name: "skip-verify"},
			&cli.StringFlag{Name: "socks-proxy"},
			&cli.BoolFlag{Name: "socks-proxy-off"},
		},
		Commands: []*cli.Command{pipelineStartCmd},
	}

	stdout := os.Stdout
	read, write, err := os.Pipe()
	require.NoError(t, err)
	os.Stdout = write
	runErr := root.Run(context.Background(), append([]string{"woodpecker-cli", "--server", srv.URL, "--token", "x"}, args...))
	os.Stdout = stdout
	require.NoError(t, write.Close())
	printed, err := io.ReadAll(read)
	require.NoError(t, err)
	require.NoError(t, runErr)

	return requests, string(printed)
}

// Spec RF-05 AC1: `pipeline start --failed` asks the server to restart only the
// failed workflows, with the same parameters as a full restart.
func TestPipelineStartFailedRestartsOnlyTheFailedWorkflows(t *testing.T) {
	requests, output := runPipelineStart(t, "start", "--failed", "-p", "FOO=bar", "1", "7")

	assert.Equal(t, []string{"POST /api/repos/1/pipelines/7/restart-failed?FOO=bar"}, requests)
	assert.Equal(t, "Starting pipeline 1#8\n", output)
}

func TestPipelineStartWithoutFailedRestartsTheWholePipeline(t *testing.T) {
	requests, output := runPipelineStart(t, "start", "-p", "FOO=bar", "1", "7")

	assert.Equal(t, []string{"POST /api/repos/1/pipelines/7?FOO=bar"}, requests)
	assert.Equal(t, "Starting pipeline 1#8\n", output)
}
