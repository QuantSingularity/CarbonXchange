# CI/CD Pipeline

CarbonXchange uses a single GitHub Actions workflow, [`cicd.yml`](../workflows/cicd.yml), to validate every change. It contains nine jobs: one formatting gate followed by eight jobs that run in parallel and cover the smart contracts, backend, AI models, web app, mobile app, documentation, infrastructure, and shell scripts. See the [root README](../../README.md) for the project overview.

## Triggers

| Trigger             | Scope                          | Purpose                                         |
| :------------------ | :----------------------------- | :---------------------------------------------- |
| `push`              | `main` and `develop`           | Validate every commit that lands on a main line |
| `pull_request`      | Targeting `main` and `develop` | Block merges that fail any check                |
| `workflow_dispatch` | Any branch, run manually       | On-demand execution                             |

## Pipeline Overview

```mermaid
flowchart LR
    cq["1. Code Quality Checks"] --> sc["2. Smart Contract Tests"]
    cq --> be["3. Backend Test & Build"]
    cq --> ai["4. AI Models Test & Validation"]
    cq --> web["5. Web-Frontend Test & Build"]
    cq --> mob["6. Mobile-Frontend Test & Build"]
    cq --> docs["7. Docs Validation"]
    cq --> infra["8. Infrastructure Validation"]
    cq --> scripts["9. Scripts Validation"]
```

| #   | Job ID                        | Display name                 | Depends on     | Timeout    | Runtime                              |
| :-- | :---------------------------- | :--------------------------- | :------------- | :--------- | :----------------------------------- |
| 1   | `code_quality`                | Code Quality Checks          | None           | Default    | Python 3.11, Node 20                 |
| 2   | `contracts_test`              | Smart Contract Tests         | `code_quality` | Default    | Node 20                              |
| 3   | `backend_test_build`          | Backend Test & Build         | `code_quality` | Default    | Python 3.11, Docker                  |
| 4   | `ai_models_test`              | AI Models Test & Validation  | `code_quality` | 45 minutes | Python 3.11                          |
| 5   | `web-frontend_test_and_build` | Web-Frontend Test & Build    | `code_quality` | Default    | Node 20                              |
| 6   | `mobile_frontend`             | Mobile-Frontend Test & Build | `code_quality` | Default    | Node 20                              |
| 7   | `docs_validation`             | Docs Validation              | `code_quality` | 10 minutes | Node 20, Python 3.11                 |
| 8   | `infrastructure_validation`   | Infrastructure Validation    | `code_quality` | 30 minutes | Python 3.11, Terraform, Helm, Docker |
| 9   | `scripts_validation`          | Scripts Validation           | `code_quality` | 10 minutes | Python 3.11                          |

If Code Quality Checks fails, none of the other eight jobs start, so formatting problems fail the run before any heavy dependencies are installed.

## Job 1: Code Quality Checks

| Stage                 | Control area          | Detail                                                                                               |
| :-------------------- | :-------------------- | :--------------------------------------------------------------------------------------------------- |
| Source integrity      | Checkout              | Full repository checkout with complete Git history (`fetch-depth: 0`)                                |
| Python runtime        | Standardization       | Python 3.11 with `autoflake` and `black==25.11.0` (pinned so a new release cannot change formatting) |
| Python hygiene        | Unused code           | `autoflake --remove-all-unused-imports --remove-unused-variables --recursive --check .`              |
| Python style          | Formatting            | `black . --check` across the whole repository                                                        |
| Node runtime          | Standardization       | Node.js 20 with `prettier` and `prettier-plugin-solidity` installed globally                         |
| Repository formatting | Prettier              | Checks `js`, `jsx`, `ts`, `tsx`, `json`, `html`, `css`, `md`, `sol`, `yml`, and `yaml` files         |
| Compliance gate       | Fail on any deviation | Both checks are non-mutating, so a formatting difference fails the job instead of rewriting code     |

## Job 2: Smart Contract Tests

| Stage        | Control area   | Detail                                                                                                                                       |
| :----------- | :------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment  | Node runtime   | Node.js 20 with npm caching keyed on `code/blockchain/package-lock.json`, running in `code/blockchain`                                       |
| Dependencies | Install        | `npm install`                                                                                                                                |
| Compile      | Truffle        | `npx truffle compile`                                                                                                                        |
| Local chain  | Ganache        | Starts Ganache on `127.0.0.1:8545` with 10 accounts, a 10000 ETH default balance, and a 30,000,000 block gas limit, logging to `ganache.log` |
| Local chain  | Readiness gate | Polls `eth_chainId` (up to 30 attempts, 1 second apart) and prints the Ganache log if it never answers                                       |
| Tests        | Contract suite | `npx truffle test` with the `mocha-junit-reporter` writing `test-results/contracts-junit.xml`                                                |
| Reporting    | Test results   | Uploads `contract-test-results` on every run, kept for 30 days                                                                               |
| Reporting    | Build output   | Uploads `contract-build-artifacts` (`code/blockchain/build/contracts/`) on success, and `ganache-log` on every run, both kept for 7 days     |

## Job 3: Backend Test & Build

| Stage                | Control area   | Detail                                                                                                                                                                                                                                                    |
| :------------------- | :------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment          | Dependencies   | Python 3.11 with pip caching keyed on `code/backend/requirements.txt`; installs `pytest`, `pytest-cov`, and `pytest-asyncio` separately                                                                                                                   |
| Tests                | Backend suite  | `pytest tests/ --tb=short --strict-markers -v --cov=. --cov-report=xml:coverage.xml` from `code/backend`                                                                                                                                                  |
| Reporting            | Coverage       | Uploads `backend-coverage-report` (`coverage.xml`) on every run, even when tests fail, kept for 30 days                                                                                                                                                   |
| Image build          | Backend image  | Builds `code/backend/Dockerfile` with `code` as the context (so `ai_models` is bundled), tagged `carbonxchange-backend:ci`, with a GitHub Actions layer cache                                                                                             |
| Image verification   | Contents       | Imports `ai_models`, `gevent`, and `gunicorn` inside the image and prints the `ai_models` version                                                                                                                                                         |
| Image verification   | Writable paths | Checks that `/app/ai_models/models` and `/app/logs` are writable by the image's runtime user                                                                                                                                                              |
| Runtime verification | Smoke test     | Starts the image in production mode with freshly generated secrets and signing key, a temporary SQLite database, and placeholder contract addresses, then polls `/api/health` (up to 60 attempts, 2 seconds apart) and stops early if the container exits |
| Runtime verification | Forecast API   | Requests `/api/forecast/status` without a token and requires a `401`, which proves the forecast routes are registered and protected                                                                                                                       |
| Cleanup              | Container      | Prints container logs and the app error log when a step fails, and always removes the smoke test container                                                                                                                                                |

## Job 4: AI Models Test & Validation

| Stage             | Control area         | Detail                                                                                                                                                                                                                                                                                        |
| :---------------- | :------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment       | Import path          | `PYTHONPATH` points at `code/`, because `ai_models` is imported as a top-level package                                                                                                                                                                                                        |
| Dependencies      | Pinned requirements  | Installs `code/ai_models/requirements.txt` plus `pytest` and `pytest-cov`, with pip caching                                                                                                                                                                                                   |
| Static validation | Byte-compile         | `python -m compileall -q code/ai_models` over forecasting, demand, preprocessing, training, training scripts, and tests                                                                                                                                                                       |
| Static validation | Import verification  | Resolves every name in `ai_models.__all__` and imports the `config`, `exceptions`, `data_io`, `demand`, `evaluation`, `forecasting`, `persistence`, `preprocessing`, and `training` modules                                                                                                   |
| Tests             | Unit and integration | `pytest tests/` from `code/ai_models` with `--cov=ai_models`, a terminal report that skips fully covered files, and an XML report. The integration tests drive the training command-line tools on synthetic data in temporary directories, so they need no network, GPU, or external services |
| Reporting         | Coverage             | Uploads `ai-models-coverage-report` on every run (a missing file is tolerated), kept for 30 days                                                                                                                                                                                              |

## Job 5: Web-Frontend Test & Build

| Stage        | Control area   | Detail                                                                                                              |
| :----------- | :------------- | :------------------------------------------------------------------------------------------------------------------ |
| Environment  | Node runtime   | Node.js 20 with npm caching keyed on `web-frontend/package-lock.json`, running in the `web-frontend` directory      |
| Dependencies | Locked install | `npm ci --legacy-peer-deps`, which installs exactly what the lock file pins and tolerates peer dependency conflicts |
| Tests        | Vitest         | `CI=true npm test`, which makes Vitest run once instead of watching                                                 |
| Build        | Production     | `CI=false npm run build` (`tsc -b` followed by `vite build`)                                                        |
| Reporting    | Artifact       | Uploads `frontend-dist` (`web-frontend/dist/`) on success, kept for 7 days                                          |

## Job 6: Mobile-Frontend Test & Build

| Stage        | Control area   | Detail                                                                          |
| :----------- | :------------- | :------------------------------------------------------------------------------ |
| Environment  | Node runtime   | Node.js 20 with npm caching keyed on `mobile-frontend/package-lock.json`        |
| Dependencies | Locked install | `npm ci --legacy-peer-deps` in `mobile-frontend`                                |
| Tests        | Jest           | `npm run test:ci` (coverage, no watch mode, forced exit)                        |
| Build        | Expo web       | `CI=false npm run build:web`, which runs `expo export --platform web`           |
| Reporting    | Artifact       | Uploads `mobile-web-dist` (`mobile-frontend/dist/`) on success, kept for 7 days |

## Job 7: Docs Validation

| Stage             | Control area             | Detail                                                                                                                                                                                                                                                                |
| :---------------- | :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Markdown linting  | markdownlint-cli2 0.24.0 | Lints `docs/**/*.md` and the root `README.md`. Line length (MD013) is left to Prettier, repeated headings are only errors between siblings (MD024), numbered-list numbering (MD029) is off, and a short list of inline HTML elements is allowed for badges and images |
| Link integrity    | lychee 0.24.2 (offline)  | Checks internal links and heading anchors in `docs/**/*.md`, `README.md`, `scripts/README.md`, `infrastructure/README.md`, and `.github/readme/README.md`                                                                                                             |
| Code samples      | Syntax validation        | Parses fenced `python` blocks with `ast`, checks `bash`, `sh`, and `shell` blocks with `bash -n`, and parses `json` blocks in `docs/` and the root `README.md`                                                                                                        |
| Script docs       | Consistency              | Every `*.sh` file under `scripts/` (searched recursively) must appear as a code span in `docs/CLI.md`, and every script documented there must exist                                                                                                                   |
| Docs index        | Consistency              | Every page in `docs/` and `docs/examples/` must be linked from `docs/README.md`                                                                                                                                                                                       |
| Repository weight | Size warning             | Warns (does not fail) about files in `docs/` larger than 5 MB, which currently includes the BMP hero image                                                                                                                                                            |
| External links    | Advisory                 | Checks external links with 2 retries and a 20 second timeout, accepting `2xx` and `429`; marked `continue-on-error`, so it never fails the job                                                                                                                        |

## Job 8: Infrastructure Validation

Tool versions are pinned in the job: Kubernetes schemas 1.28.0, kubeconform 0.8.0, Helm v3.16.2, hadolint 2.15.1, Terraform 1.6.6, and TFLint v0.65.0. Python tooling comes from `infrastructure/requirements-ci.txt`, and `ANSIBLE_CONFIG` points at `infrastructure/ansible/ansible.cfg`.

| Stage      | Control area        | Detail                                                                                                                                                                                                                                                                                      |
| :--------- | :------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Terraform  | Formatting          | `terraform fmt -check -recursive -diff` in `infrastructure/terraform`                                                                                                                                                                                                                       |
| Terraform  | Validation          | `terraform init -backend=false -input=false`, then `terraform validate`                                                                                                                                                                                                                     |
| Terraform  | Variable wiring     | Every variable declared in `variables.tf` must be used in `main.tf`, otherwise the job fails                                                                                                                                                                                                |
| Terraform  | Linting             | `tflint --recursive --minimum-failure-severity=error` fails on errors and prints warnings                                                                                                                                                                                                   |
| Kubernetes | Helm lint           | `helm lint` on the chart with the `dev`, `staging`, and `prod` values files, because the templates are Go templates and cannot be checked as plain YAML                                                                                                                                     |
| Kubernetes | Render and validate | `helm template` for each environment, then `kubeconform -strict` against the 1.28.0 schemas plus the CRDs catalog (kinds with no published schema are skipped)                                                                                                                              |
| Kubernetes | Static policies     | Validates `network-policies.yaml`, `pod-security-standards.yaml`, and `rbac.yaml`, which are applied with kubectl instead of Helm. The `legacy/` directory is skipped because PodSecurityPolicy was removed in Kubernetes 1.25                                                              |
| Kubernetes | Chart consistency   | `values.yaml` must mirror the `dev` values, environment files may only set keys `values.yaml` defines, every rendered resource must sit in the chart namespace and carry its environment label, and ConfigMap hosts (`API_URL`, `REDIS_HOST`, `DATABASE_HOST`) must match rendered Services |
| Kubernetes | Wiring checks       | Every Service must select a workload's pods, every workload selector must match its own pod template, and every Ingress backend must name an existing Service and one of its ports                                                                                                          |
| Kubernetes | Hardening checks    | Staging and production images must be pinned (no `latest` or missing tags) and set `requireMFA` to `"true"`, and production must not use a staging certificate issuer. The static policies must target the chart namespace                                                                  |
| Ansible    | Syntax              | Installs collections from `requirements.yml`, then `ansible-playbook --syntax-check playbooks/main.yml`, using the example inventory and example vault (and a placeholder vault password) when the real ones are not tracked                                                                |
| Ansible    | Host matching       | `ansible-playbook --list-hosts` must show at least one host for every play                                                                                                                                                                                                                  |
| Ansible    | Linting             | `ansible-lint --offline --profile min`, which requires content to load but does not enforce full style rules                                                                                                                                                                                |
| Ansible    | References          | Every `template` source and every `include_tasks` or `import_tasks` file named in a role must exist                                                                                                                                                                                         |
| Ansible    | Template rendering  | Renders the templates of every role that ships any, using the example vault and the role's own variables with Ansible's engine (which catches undefined variables), and requires each rendered file to be non-empty                                                                         |
| YAML       | yamllint            | Lints `kubernetes`, `ansible`, `docker-compose.yml`, and `docker-compose.prod.yml` with `infrastructure/.yamllint`                                                                                                                                                                          |
| Docker     | Compose validation  | Copies `.env.example` to `.env`, then runs `docker compose config --quiet` for the base file and for the base plus `docker-compose.prod.yml` override                                                                                                                                       |
| Docker     | Dockerfile linting  | `hadolint --failure-threshold error` on `infrastructure/docker/Dockerfile.backend`, `infrastructure/docker/Dockerfile.frontend`, and `code/backend/Dockerfile`                                                                                                                              |
| Docker     | Image builds        | Builds the infrastructure backend image (context `code`, tagged `carbonxchange/backend-infra:ci-<sha>`) and the frontend image (context is the repository root, tagged `carbonxchange/frontend:ci-<sha>`), neither pushed, each with its own layer cache                                    |
| Secrets    | Hard-coded secrets  | Scans `terraform`, `kubernetes`, and `ansible` for password, secret, API key, and private key patterns, ignoring `.example` files, placeholders, and comment lines                                                                                                                          |

## Job 9: Scripts Validation

| Stage        | Control area      | Detail                                                                                                                                                                                                                                      |
| :----------- | :---------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Static check | ShellCheck        | `shellcheck --severity=warning` on every tracked `*.sh` file; warnings and errors fail the job (`shellcheck-py==0.11.0.1`)                                                                                                                  |
| Static check | Stricter findings | Advisory: `shellcheck --severity=info`, marked `continue-on-error`                                                                                                                                                                          |
| Syntax       | `bash -n`         | Parses every tracked shell script and requires a `bash` or `sh` shebang on the first line                                                                                                                                                   |
| Repository   | Executable bit    | Every tracked `*.sh` file must be mode `100755` in Git; the error message shows the `git update-index --chmod=+x` fix                                                                                                                       |
| Runtime      | `--help` smoke    | Runs `--help` with a 30 second timeout on `cx_data_manager`, `cx_deploy`, `cx_env_manager`, `cx_docs_generator`, `cx_cleanup`, `cx_service_orchestrator`, `cx_test_runner`, and `cx_version`, and requires exit code 0 with a usage message |
| Safety       | Clean tree        | Fails if any `--help` run modifies the working tree                                                                                                                                                                                         |
| Scope note   | Excluded scripts  | `cx_run_dev`, `cx_setup_env`, and `cx_release` are not smoke tested, because they start services, run setup, or cut a release instead of printing usage                                                                                     |

## Artifacts

| Artifact                    | Produced by                  | Contents                           | Retention |
| :-------------------------- | :--------------------------- | :--------------------------------- | :-------- |
| `contract-test-results`     | Smart Contract Tests         | `code/blockchain/test-results/`    | 30 days   |
| `contract-build-artifacts`  | Smart Contract Tests         | `code/blockchain/build/contracts/` | 7 days    |
| `ganache-log`               | Smart Contract Tests         | `code/blockchain/ganache.log`      | 7 days    |
| `backend-coverage-report`   | Backend Test & Build         | `code/backend/coverage.xml`        | 30 days   |
| `ai-models-coverage-report` | AI Models Test & Validation  | `code/ai_models/coverage.xml`      | 30 days   |
| `frontend-dist`             | Web-Frontend Test & Build    | `web-frontend/dist/`               | 7 days    |
| `mobile-web-dist`           | Mobile-Frontend Test & Build | `mobile-frontend/dist/`            | 7 days    |

## Advisory Steps

These steps report problems without failing the pipeline (`continue-on-error: true`):

| Job                | Step                               |
| :----------------- | :--------------------------------- |
| Docs Validation    | External link check                |
| Scripts Validation | ShellCheck stricter style findings |

## Reproducing the Checks Locally

```bash
# Job 1: formatting (from the repository root)
pip install autoflake black==25.11.0
autoflake --remove-all-unused-imports --remove-unused-variables --recursive --check .
black . --check
npm install -g prettier prettier-plugin-solidity
prettier --plugin="$(npm root -g)/prettier-plugin-solidity/dist/index.js" \
  --check "**/*.{js,jsx,ts,tsx,json,html,css,md,sol,yml,yaml}"

# Job 2: smart contracts (from code/blockchain, with Ganache running on port 8545)
npm install && npx truffle compile && npx truffle test

# Job 3: backend tests (from code/backend)
pytest tests/ --tb=short --strict-markers --cov=.

# Job 4: AI model tests (from code/ai_models)
PYTHONPATH=.. pytest tests/ --cov=ai_models

# Job 5: web frontend (from web-frontend)
npm ci --legacy-peer-deps && CI=true npm test && npm run build

# Job 6: mobile frontend (from mobile-frontend)
npm ci --legacy-peer-deps && npm run test:ci && npm run build:web

# Job 8: Helm and Compose checks (from infrastructure)
(cd kubernetes && for env in dev staging prod; do helm lint . -f "environments/$env/values.yaml"; done)
cp .env.example .env
docker compose config --quiet

# Job 9: shell scripts (from the repository root)
git ls-files -z '*.sh' | xargs -0 shellcheck --severity=warning
```
