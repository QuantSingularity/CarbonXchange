# CarbonXchange

[![CI/CD Status](https://img.shields.io/github/actions/workflow/status/quantsingularity/CarbonXchange/cicd.yml?branch=main&label=CI%2FCD&logo=github)](https://github.com/quantsingularity/CarbonXchange/actions/workflows/cicd.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![Node 20+](https://img.shields.io/badge/Node-20%2B-339933?logo=nodedotjs&logoColor=white)

CarbonXchange is a blockchain-based carbon credit trading platform: a Flask backend that registers and verifies offset projects, issues, transfers, and retires credits on-chain, and runs a marketplace, paired with a React web dashboard, a React Native (Expo) mobile app, Truffle smart contracts, and a scikit-learn forecasting package that the backend serves for price and demand forecasts.

<div align="center">
  <img src="docs/images/homepage.bmp" alt="CarbonXchange HomePage" width="100%">
</div>

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Feature Status](#feature-status)
- [Technology Stack](#technology-stack)
- [Installation and Setup](#installation-and-setup)
- [Running the Stack](#running-the-stack)
- [API Surface](#api-surface)
- [Testing](#testing)
- [CI/CD Pipeline](#cicd-pipeline)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

## Overview

| Topic       | Summary                                                                                                                                           |
| :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| Credit flow | Register and verify offset projects, issue credits, tokenize, transfer, and retire them, with a marketplace for listing and trading.              |
| On-chain    | The backend uses web3.py to sign and send transactions to the deployed contracts and reads back the resulting event logs.                         |
| Forecasting | Price and demand models in `code/ai_models` are trained offline and served by the backend under `/api/forecast`, which requires a signed-in user. |
| Clients     | A React web dashboard and a React Native mobile app, both talking to the same REST API.                                                           |
| Tests       | 205 backend, 31 AI model, 48 smart contract, 363 web, and 331 mobile tests. All five suites run in CI.                                            |

## Architecture

```mermaid
flowchart TD
    web["web-frontend (React, Vite)"] -->|"HTTP/JSON"| api
    mobile["mobile-frontend (React Native, Expo)"] -->|"HTTP/JSON"| api
    api["Flask backend: /api/* blueprints"] --> db[("PostgreSQL, SQLite for local dev")]
    api --> redis[("Redis: cache and rate limiting")]
    api -->|"web3.py"| chain["Truffle contracts: CarbonCreditToken, Marketplace, and advanced variants"]
    api -->|"in-process import"| ai["ai_models: price and demand forecasting"]
```

| Compose service | Image or build            | Host port | Role                                                                |
| :-------------- | :------------------------ | :-------- | :------------------------------------------------------------------ |
| `backend`       | `code/backend/Dockerfile` | 5000      | Flask API served by Gunicorn, with `ai_models` bundled in the image |
| `postgres`      | `postgres:15-alpine`      | 5432      | Primary database                                                    |
| `redis`         | `redis:7-alpine`          | 6379      | Cache and rate-limit storage (password protected)                   |
| `nginx`         | `nginx:1.25-alpine`       | 80        | Optional reverse proxy in front of the backend                      |

See [docs/architecture.md](docs/architecture.md) for detail.

## Project Structure

| Path              | Purpose                                                                |
| :---------------- | :--------------------------------------------------------------------- |
| `code/backend`    | Flask REST API: routes, services, models, security, and tests          |
| `code/blockchain` | Truffle project: Solidity contracts, migrations, and tests             |
| `code/ai_models`  | scikit-learn forecasting package: training CLIs, predictors, and tests |
| `web-frontend`    | React (Vite) dashboard                                                 |
| `mobile-frontend` | React Native (Expo) app                                                |
| `infrastructure`  | Docker, Kubernetes (Helm), Terraform, and Ansible configuration        |
| `scripts`         | Setup, orchestration, test, and deployment scripts                     |
| `docs`            | Project documentation                                                  |
| `.github`         | CI/CD workflow and its documentation                                   |

## Feature Status

| Component                | Details                                                                                                                                                                                                                                                      |
| :----------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **API**                  | Flask backend with eight blueprints under `/api`: auth, users, carbon credits, trading, market, compliance, forecast, and admin, plus a `/api/health` check.                                                                                                 |
| **Auth**                 | Password hashing, JWT access and refresh tokens (Flask-JWT-Extended), and TOTP-based MFA (pyotp). In production the app requires `SECRET_KEY`, `JWT_SECRET_KEY` (32 or more characters), and `DATABASE_URL` before it will start.                            |
| **On-chain integration** | A web3.py service that registers and verifies offset projects, issues, transfers, and retires credits, and places marketplace orders, then reads back the event logs. Controlled by `FEATURE_BLOCKCHAIN_INTEGRATION`.                                        |
| **Smart contracts**      | `CarbonCreditToken` (ERC20, burnable, owner-managed) and `Marketplace`, plus `AdvancedCarbonCreditToken` and `AdvancedMarketplace`, which add role-based access control and pausing. Built on OpenZeppelin and compiled with Solidity 0.8.24.                |
| **Forecasting**          | Price forecasts from an ensemble of Random Forest, Gradient Boosting, Elastic Net, SVR, and MLP regressors, and a Random Forest demand model. Served by `/api/forecast` and trained with command-line tools. Controlled by `FEATURE_AI_FORECASTING`.         |
| **Data layer**           | SQLAlchemy over PostgreSQL (SQLite in local development), with Redis for caching and rate limiting.                                                                                                                                                          |
| **Web dashboard**        | React and TypeScript app (Vite, Tailwind, shadcn/ui on Radix primitives) with Home, Dashboard, Marketplace, Trade, Portfolio, Orders, Transactions, Project Detail, Compliance, Admin, Profile, and authentication pages, plus AI model and forecast panels. |
| **Mobile app**           | React Native (Expo) app covering the same functional areas through React Navigation's tab and stack navigators, with Redux Toolkit for state. The web dashboard uses React Context instead of Redux.                                                         |

## Technology Stack

| Area              | Technology                                                                                               |
| :---------------- | :------------------------------------------------------------------------------------------------------- |
| Blockchain        | Solidity 0.8.24, OpenZeppelin 5, Truffle, Ganache                                                        |
| Backend API       | Python 3.11, Flask 3, Flask-SQLAlchemy, Flask-JWT-Extended, Flask-Limiter, Gunicorn                      |
| Auth              | passlib and bcrypt password hashing, PyJWT, pyotp (MFA)                                                  |
| Blockchain client | web3.py, eth-account                                                                                     |
| Data layer        | SQLAlchemy 2, PostgreSQL (SQLite for local development), Redis                                           |
| ML                | scikit-learn, pandas, NumPy, joblib                                                                      |
| Web frontend      | React 18, TypeScript, Vite 6, Tailwind CSS, shadcn/ui (Radix primitives), Recharts, React Hook Form, Zod |
| Mobile frontend   | React Native, Expo (SDK 52), React Navigation, Redux Toolkit                                             |
| Infrastructure    | Docker, Docker Compose, Kubernetes (Helm chart), Terraform (AWS modules), Ansible                        |
| CI/CD             | GitHub Actions                                                                                           |
| Testing           | pytest (backend and AI models), Truffle/Mocha on Ganache (contracts), Vitest (web), Jest (mobile)        |

## Installation and Setup

Prerequisites: Python 3.11+ and Node.js 20+. Docker is optional.

```bash
git clone https://github.com/quantsingularity/CarbonXchange.git
cd CarbonXchange

# Smart contracts
cd code/blockchain
npm install

# Backend and AI models
cd ../backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Web frontend
cd ../../web-frontend
npm install --legacy-peer-deps

# Mobile frontend
cd ../mobile-frontend
npm install --legacy-peer-deps
```

For an automated setup:

```bash
git clone https://github.com/quantsingularity/CarbonXchange.git
cd CarbonXchange
./scripts/dev_env/cx_setup_env.sh
./scripts/orchestration/cx_run_dev.sh
```

Full, environment-specific instructions are in [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Running the Stack

```bash
# 1) Local chain (from code/blockchain)
npx ganache --host 127.0.0.1 --port 8545

# 2) Deploy contracts to the local chain (from code/blockchain, second terminal)
npx truffle migrate --network development

# 3) Backend (from code/backend, venv active)
python src/main.py                 # http://0.0.0.0:5000, health check at /api/health

# 4) Web dashboard (from web-frontend)
npm run dev                        # http://localhost:5173

# 5) Mobile app (from mobile-frontend)
npm start                          # press w for web, a for Android, i for iOS
```

Local development uses SQLite, so no database is needed. To enable the on-chain features, set `WEB3_PROVIDER_URL`, `WEB3_PRIVATE_KEY`, and the three contract addresses (`CARBON_TOKEN_CONTRACT_ADDRESS`, `MARKETPLACE_CONTRACT_ADDRESS`, `PAYMENT_TOKEN_CONTRACT_ADDRESS`) in the backend environment.

To train the forecasting models (from `code/ai_models`):

```bash
make train
```

To run the backend with PostgreSQL and Redis in Docker, set the two required secrets first (32 or more characters each):

```bash
cd code/backend
export SECRET_KEY="$(openssl rand -hex 32)"
export JWT_SECRET_KEY="$(openssl rand -hex 32)"
docker compose up --build backend
```

The web dashboard reads the API address from `VITE_API_URL` and the mobile app from `API_BASE_URL`; both default to `http://localhost:5000/api`. See [docs/USAGE.md](docs/USAGE.md) and [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## API Surface

Base URL `http://localhost:5000`.

| Group          | Prefix                | Endpoints                                                                                                                                                 |
| :------------- | :-------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health         | `/api`                | `GET health`                                                                                                                                              |
| Auth           | `/api/auth`           | `POST register`, `login`, `refresh`, `logout`, `change-password`, `verify-email`, and `GET me`                                                            |
| Users          | `/api/users`          | List and create, `{id}` (GET, PUT, DELETE), `me`, `me/profile`                                                                                            |
| Carbon Credits | `/api/carbon-credits` | List and create, `{id}`, `{id}/retire`, `{id}/tokenize`, `{id}/verify-tx`, `projects` (and `projects/{id}`, `projects/{id}/credits`), `blockchain/status` |
| Trading        | `/api/trading`        | `orders` (GET, POST), `orders/{id}`, `orders/{id}/cancel`, `trades`, `portfolio`, `portfolio/holdings`                                                    |
| Market         | `/api/market`         | `data`, `ticker/{symbol}`, `prices`, `prices/{symbol}/ohlcv`, `summary`, `statistics`, `depth/{symbol}`, `trades/recent`, `health`                        |
| Compliance     | `/api/compliance`     | `records`, `reports`, `reports/{id}/submit`, `reports/{id}/approve`, `status`, `status/{user_id}`, `aml/summary`                                          |
| Forecast       | `/api/forecast`       | `GET status`, `GET price` and `price/{symbol}`, `POST demand`, `POST train`                                                                               |
| Admin          | `/api/admin`          | `users`, `users/{id}/status`, `users/{id}/unlock`, `system`                                                                                               |

Full request and response shapes are in [docs/API.md](docs/API.md).

## Testing

| Suite     | Directory         | Tests | Run locally                          |
| :-------- | :---------------- | :---- | :----------------------------------- |
| Backend   | `code/backend`    | 205   | `pytest tests/`                      |
| AI models | `code`            | 31    | `python -m pytest ai_models`         |
| Contracts | `code/blockchain` | 48    | `npx truffle test` (Ganache running) |
| Web       | `web-frontend`    | 363   | `npm run test:run`                   |
| Mobile    | `mobile-frontend` | 331   | `npm test`                           |

Run each command from the directory shown. All five suites run in CI. See [CI/CD Pipeline](#cicd-pipeline).

## CI/CD Pipeline

GitHub Actions (`.github/workflows/cicd.yml`) runs on pushes and pull requests to `main` and `develop`, and on manual dispatch. Every job after the first depends on **Code Quality Checks**, so the other eight run in parallel once formatting passes.

| #   | Job                          | Depends on          | What it does                                                                                                                                                    |
| :-- | :--------------------------- | :------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Code Quality Checks          | None                | `autoflake` and `black --check` on Python, plus a repository-wide Prettier check (JS, TS, JSON, HTML, CSS, Markdown, Solidity, YAML)                            |
| 2   | Smart Contract Tests         | Code Quality Checks | Compiles the contracts with Truffle, starts Ganache, runs the contract tests, and uploads test results, build artifacts, and the Ganache log                    |
| 3   | Backend Test & Build         | Code Quality Checks | Runs pytest with coverage, builds the backend image, verifies its contents, smoke tests `/api/health`, and checks that the forecast API is registered           |
| 4   | AI Models Test & Validation  | Code Quality Checks | Byte-compiles `ai_models`, verifies its public API and sub-packages import, and runs its unit and integration tests with coverage                               |
| 5   | Web-Frontend Test & Build    | Code Quality Checks | `npm ci`, the Vitest suite, the production Vite build, and a build upload                                                                                       |
| 6   | Mobile-Frontend Test & Build | Code Quality Checks | `npm ci`, the Jest suite with coverage, the Expo web export, and a bundle upload                                                                                |
| 7   | Docs Validation              | Code Quality Checks | markdownlint, offline link and anchor checks, code-sample syntax checks, docs and scripts consistency checks, and an advisory external link check               |
| 8   | Infrastructure Validation    | Code Quality Checks | Terraform, the Helm chart for all three environments, and Ansible validation, plus yamllint, Compose and Dockerfile checks, two image builds, and a secret scan |
| 9   | Scripts Validation           | Code Quality Checks | ShellCheck, syntax, shebang, and executable-bit checks on every shell script, plus a `--help` smoke test for the CLI scripts                                    |

Coverage reports and test results are kept for 30 days and build artifacts for 7 days. The step-by-step breakdown of each job is in [.github/readme/README.md](.github/readme/README.md).

## Documentation

| Document                                                                       | Contents                                            |
| :----------------------------------------------------------------------------- | :-------------------------------------------------- |
| [docs/README.md](docs/README.md)                                               | Documentation index                                 |
| [docs/architecture.md](docs/architecture.md)                                   | System architecture                                 |
| [docs/API.md](docs/API.md)                                                     | REST API reference                                  |
| [docs/INSTALLATION.md](docs/INSTALLATION.md)                                   | Setup for all components                            |
| [docs/CONFIGURATION.md](docs/CONFIGURATION.md)                                 | Environment variables and config                    |
| [docs/USAGE.md](docs/USAGE.md)                                                 | Running and using the platform                      |
| [docs/CLI.md](docs/CLI.md)                                                     | Helper scripts reference                            |
| [docs/FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md)                               | Feature status, implemented vs planned              |
| [docs/SMART_CONTRACTS.md](docs/SMART_CONTRACTS.md)                             | Contract architecture and interfaces                |
| [docs/troubleshooting.md](docs/troubleshooting.md)                             | Common issues and fixes                             |
| [docs/contributing.md](docs/contributing.md)                                   | Contribution guide                                  |
| [docs/examples/01-user-registration.md](docs/examples/01-user-registration.md) | Example: user registration and authentication       |
| [docs/examples/02-basic-trading.md](docs/examples/02-basic-trading.md)         | Example: basic trading operations                   |
| [docs/examples/03-advanced-trading.md](docs/examples/03-advanced-trading.md)   | Example: advanced trading strategies                |
| [code/ai_models/docs/model_card.md](code/ai_models/docs/model_card.md)         | Forecasting model card: intended use and evaluation |

## Contributing

See [docs/contributing.md](docs/contributing.md).

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
