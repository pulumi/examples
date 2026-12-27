<!-- FOR AI AGENTS - Human readability is a side effect, not a goal -->
<!-- Managed by agent: keep sections and order; edit content, not structure -->
<!-- Last updated: 2026-12-26 -->

# Pulumi Examples

**Precedence:** the **closest `AGENTS.md`** to the files you're changing wins. Root holds global defaults only.

Collection of 300+ Pulumi infrastructure-as-code examples spanning AWS, Azure, GCP, Kubernetes, and DigitalOcean in TypeScript, Python, Go, C#, F#, Java, and YAML. Each example is a standalone Pulumi project that users clone and deploy.

## Start here
- `CONTRIBUTING.md` — folder naming convention and README structure rules
- `Makefile` — test, format, and validation targets
- `misc/test/` — Go integration test harness (all examples are tested here)
- `example-readme-template.md.txt` — canonical README template for new examples
- `.github/workflows/pull-request.yml` — PR CI: runs integration tests for changed examples only
- `.github/workflows/test-examples.yml` — nightly full sweep across every example
- `scripts/changed-examples.sh` — decides which examples and test sets a PR needs
- `scripts/pr-preview-changed.sh` — local-only preview validation (not used by CI)

## Index of scoped AGENTS.md

| Directory | Focus |
|-----------|-------|
| [`misc/test/`](./misc/test/AGENTS.md) | Integration test harness — test naming, build tags, cloud-specific base helpers |

> **Agents**: When you read or edit files in a listed directory, you **must** load its AGENTS.md first. It contains directory-specific conventions that override this root file.

## Commands
> Source: `Makefile` + `.github/workflows/test-examples.yml`

| Task | Command | Notes |
|------|---------|-------|
| Format Python | `make format` | Black, line-length 100 |
| Check Python formatting | `make check_python_formatting` | CI gate |
| Install test deps | `make ensure` | Go modules + npm |
| Run all integration tests | `make only_test` | ~4h, 40 parallel |
| Run one test | `make test_example.TestAccAwsPyS3Folder` | |
| Run cloud+lang set | `make specific_test_set TestSet=AwsTs` | |
| Show what CI will run for a PR | `make changed_examples` | Same selection as `pull-request.yml` |
| PR preview (changed only) | `make pr_preview` | Local aid only; CI does not use it |
| Lint TypeScript | `make lint_ts` | CI gate; run `npm ci` first |

## Repository Structure
- `<cloud>-<lang>-<name>/` — individual Pulumi examples (300+ directories)
- `misc/test/` — Go integration tests that deploy/destroy each example
- `testing-unit-*/` — language-specific unit test examples
- `testing-integration*/` — integration testing examples
- `policy-packs/` — Pulumi policy-as-code examples
- `scripts/` — CI helper scripts
- `.github/` — CI workflows and setup action

## Naming Convention
Every example directory follows: `<cloud>-<language>-<descriptive-name>`

| Prefix | Meaning |
|---|---|
| `aws`, `azure`, `gcp`, `kubernetes`, `digitalocean` | Cloud provider |
| `ts`, `js`, `py`, `go`, `cs`, `fs`, `java`, `yaml`, `hcl` | Language |
| `classic-azure-*` | Uses the older `pulumi-azure` (not `azure-native`) |

## Example Structure
Every example directory must contain:
- `Pulumi.yaml` — project definition with `runtime:` field (nodejs/python/go/dotnet/yaml/hcl)
- `README.md` — follows `example-readme-template.md.txt` structure
- Language-specific entry point (`index.ts`, `__main__.py`, `main.go`, `Program.cs`, `Pulumi.yaml`)
- Language-specific dependency file (`package.json`, `requirements.txt`, `go.mod`, `*.csproj`)

Optional: `www/` (static content), `images/` (screenshots/recordings)

### README conventions
Every example is one of three types, and the README structure follows the type:

| Type | What it is | Button | `template:` | Sections |
|---|---|:---:|:---:|---|
| **A — Deployable** | Single Pulumi project run with `pulumi up` (most examples) | Yes | Yes | Prerequisites → Deploying the example → Cleaning up → Summary |
| **B — Non-deployable** | `testing-*`, `policy-packs/*` — run via a test/lint command | No | No | Prerequisites (optional) → Running the tests / Using this policy pack → Learn more |
| **C — Multi-project index** | Directory of sub-projects or variants | On the deployable sub-project | On sub-projects | Intro + linked sub-project list |

- **Headings are sentence case** (Pulumi brand rule): capitalize only the first word and proper nouns / product names (AWS, Amazon S3, Azure App Service, Cosmos DB, Kubernetes, Pulumi, API Gateway, etc.); no trailing punctuation. Action-section headings use the `-ing` gerund form (`Deploying the example`, `Cleaning up`); step text uses imperative verbs.
- **Type A `Pulumi.yaml` must include a `template:` block** declaring the config the program reads: the cloud region/location plus any key read via `config.require/get` (mark secrets `secret: true`, no default). This backs the deploy button.
- **Prerequisites list and the install step match the `runtime:`**: nodejs→`npm install`; python+virtualenv→`python3 -m venv venv` + `source venv/bin/activate` + `pip install -r requirements.txt`; python+poetry→`poetry install`; go→`go mod download`; dotnet/java→omit the install step (build happens on `pulumi up`); yaml/hcl→omit the language prereq line and install step.
- **Use these canonical prerequisite links (exact URLs, link text in sentence case):**
  - `[Install Pulumi](https://www.pulumi.com/docs/install/)`
  - `[Configure <Cloud> credentials](https://www.pulumi.com/registry/packages/<package>/installation-configuration/)` — `<package>` is the provider's Registry package: `aws`, `azure-native`, `gcp`, `kubernetes`, `digitalocean`, etc.; write it as `[Configure AWS credentials]`, `[Configure Azure credentials]`, `[Configure GCP credentials]`, `[Configure Kubernetes]` (lowercase "credentials")
  - Language: `[Install Node.js](https://www.pulumi.com/docs/iac/languages-sdks/javascript/)`, `[Install Python](https://www.pulumi.com/docs/iac/languages-sdks/python/)`, `[Install Go](https://www.pulumi.com/docs/iac/languages-sdks/go/)`, `[Install .NET](https://www.pulumi.com/docs/iac/languages-sdks/dotnet/)`, `[Install Java](https://www.pulumi.com/docs/iac/languages-sdks/java/)`
  - Common extra tool: `[Install Docker](https://docs.docker.com/get-docker/)`
- Full spec: `CONTRIBUTING.md` and `example-readme-template.md.txt`.

## Code Conventions

### TypeScript copyright header (required)
All `.ts` files must start with: `// Copyright 2016-YYYY, Pulumi Corporation.  All rights reserved.` (two spaces before "All")
Enforced by the `header/header` rule in `eslint.config.mjs`. CI will fail without it.

### Python formatting
Black (line-length 100, skip string normalization). Config: `black.toml`. CI: `make check_python_formatting`.

### TypeScript style
Double quotes, trailing commas, semicolons. `prefer-const`, `no-var`, `sort-imports`. Full config: `eslint.config.mjs`.

### Indentation
TypeScript/JSON: 2 spaces | Python/C#: 4 spaces | Go: tabs | YAML: 2 spaces (`.editorconfig`)

### Forbidden Patterns
- `Pulumi.*.yaml` config files — gitignored, never commit stack configs
- Hardcoded cloud credentials or secrets in example code
- Examples that `import` from other example directories — each is standalone
- Editing `misc/test/` without running the corresponding test
- Committing `node_modules/`, `venv/`, `bin/`, `vendor/`, or build artifacts

## Adding a New Example

1. Create directory following `<cloud>-<lang>-<name>` naming
2. Add `Pulumi.yaml` with correct `runtime:` field
3. Write the infrastructure code with appropriate entry point
4. Add `README.md` using the template in `example-readme-template.md.txt`
5. Add an integration test in `misc/test/<cloud>_test.go`
6. Run `make test_example.TestAcc<YourTestName>` to verify
7. If Python: run `make check_python_formatting`
8. If TypeScript: ensure copyright header is present

## If you change...

| What changed | Run |
|---|---|
| Any Python file | `make check_python_formatting` |
| Any TypeScript file | `npx eslint <file>` (check copyright header) |
| A specific example | `make test_example.TestAcc<TestName>` |
| `misc/test/*.go` | `cd misc/test && go build -tags all ./...` |
| `misc/test/helpers/` | `cd misc/test && go test ./helpers/...` |
| `Makefile` | Verify the changed target runs successfully |
| `scripts/changed-examples.sh` | `make changed_examples` |
| `scripts/` | `make pr_preview` (with DRY_LIST=1 for a dry run) |

## How PR CI picks what to run

`pull-request.yml` runs the real integration tests, but only for the examples the PR
touched. Two things do the narrowing, and both have to stay correct:

1. `scripts/changed-examples.sh` turns the diff into a `<Cloud><Lang>` job matrix, so
   untouched clouds and languages never start a job.
2. `PULUMI_CHANGED_PATHS` narrows the run *within* a job. `make specific_test_set` filters
   on an unanchored `TestAcc<Set>` prefix, which would otherwise deploy every example in
   the set.

Changes to shared paths (`misc/test/**`, `.github/**`, `scripts/**`, `Makefile`, root
`package.json`) fall back to the full sweep, since they can affect any example.
`test-examples.yml` always runs every example, nightly.

Both workflows take the list of test sets from the same place: `all_test_sets()` in
`scripts/changed-examples.sh`. The nightly matrix reads it via
`bash scripts/changed-examples.sh --all-test-sets`. Add a set there only once a
`TestAcc<Set>` runner exists — `go test --run=` on a set with no runner matches nothing
and exits 0, so the job reports green having tested nothing.

## Escalate immediately if
- Changing `misc/test/examples_test.go` or test helpers (affects all tests)
- Adding a new cloud provider prefix not in the naming table
- Modifying `.github/workflows/` or `.github/actions/` (affects CI for all examples)
- Changing `Makefile` targets (affects CI pipeline)
- An example requires new external dependencies or cloud services not already used
- Tests fail after two debugging attempts

## When instructions conflict
The nearest `AGENTS.md` wins. Explicit user prompts override files.
