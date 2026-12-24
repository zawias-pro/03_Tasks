# deployment Specification

## Purpose
Keep the self-hosted deployment reproducible, private and verifiable from the tag that built it.

## Requirements

### Requirement: Release artifacts
The project SHALL publish four container images named 03-tasks-frontend, 03-tasks-pocketbase, 03-tasks-mcp and 03-tasks-worker to GitHub Container Registry. A release SHALL be identified by a semantic version tag; the publish workflow SHALL run lint, specs check, integration tests, build and Cypress E2E before publishing images with that tag.

#### Scenario: Version tag publishes images
- **WHEN** a semver tag is pushed
- **THEN** the check job passes and all four images are published with the matching tag

#### Scenario: Non-semver tag is refused
- **WHEN** a non-semver tag is pushed
- **THEN** the publish job refuses the tag before building images

### Requirement: Private runtime topology
The production stack SHALL run on 02-ovh as a Podman Compose project named 03-tasks with PocketBase data stored in /srv/03-tasks/pb_data. The frontend SHALL be the only published service and SHALL listen only on the NetBird address 10.250.0.102:8085, serving the app and proxying /api, /_/ and /mcp. Operators SHALL reach it only through the private NetBird route 03-tasks.apps.zawias.pro; no public listener SHALL be created.

#### Scenario: Private route serves the app
- **WHEN** an operator in the NetBird Admin group opens https://03-tasks.apps.zawias.pro
- **THEN** the frontend returns the app and /api/health returns HTTP 200 without any public listener

#### Scenario: Data survives redeploy
- **WHEN** the stack is redeployed with a new image tag
- **THEN** PocketBase keeps its data in /srv/03-tasks/pb_data

### Requirement: Deployment proof
A deployment SHALL be considered healthy only when all four containers report healthy with zero restarts, the startup logs show the stack up, and the HTTPS root and /api/health return HTTP 200. The deployed image tags SHALL match the release version recorded in zepec.

#### Scenario: Healthy release
- **WHEN** a release is rolled out with tasks_version 0.2.0
- **THEN** all four containers run healthy with restarts equal to 0 and use the 0.2.0 images

#### Scenario: Restart loop is not healthy
- **WHEN** a container exits and restarts repeatedly after deployment
- **THEN** the deployment is reported as failed even if the container briefly shows running

### Requirement: Secret handling
Secrets including VAPID keys, PocketBase superuser credentials and the GHCR token SHALL be supplied from Ansible Vault and SHALL NOT be committed to the repository or placed in chat, command arguments or URLs. The worker SHALL authenticate to PocketBase with the superuser credentials supplied by the deployment.

#### Scenario: Worker starts with Vault credentials
- **WHEN** the stack starts on 02-ovh
- **THEN** the worker reads POCKETBASE credentials from the deployment environment and passes its health check

#### Scenario: Repository contains no secrets
- **WHEN** the repository is inspected
- **THEN** no VAPID private key, PocketBase password or owner password is stored in tracked files
