# GitHub integration

## Status: Planned / Not Implemented

There is no GitHub OAuth/App flow, account link, repository browser, code search, issue/PR view, branch/write operation, webhook endpoint, Actions viewer, release/artifact client or GitHub token storage in the app or Backend. GitHub Actions in this repository build this repository; they are not the requested user integration.

## Proposed least-privilege model

Prefer a GitHub App installed only on repositories selected by an organization/user for server-to-server operations, or OAuth with narrowly requested user-granted permissions for user-facing reads. Request repository selection and scopes explicitly. Use installation/user tokens server-side, encrypt stored refresh/private-key material with managed key support, redact values, rotate/revoke, and never put a token in Android, Admin frontend, logs or Git.

Begin with read-only repository contents, branch, commit, issue and pull-request metadata. Separate write permissions from read grants. Creating a branch, committing changes or opening a PR must show the repository, base/head branch, file diff and intended action; require fresh user approval, then record actor, grant, request ID and provider response. Do not grant write access to all repositories by default.

## Planned API surface (not part of current OpenAPI)

Design future versioned routes only after the GitHub App/OAuth registration, redirect, webhook and scope choices are approved. No endpoint names or payloads are committed here. Webhooks must verify GitHub's signature against the raw body, reject stale/replayed delivery IDs, enforce body limits, and process idempotently.

## Tests and operational setup

Before calling the integration tested: configure a dedicated GitHub App/OAuth test installation; verify user/repository isolation, revoked/expired grants, unavailable repository, rate limits, pagination, webhook signature/replay, and failures. Use disposable test repositories for branch/commit/PR write tests. Test doubles may cover deterministic edge cases but do not replace an authorized live GitHub integration check.

Required operator setup includes GitHub App/OAuth client registration, HTTPS callback URLs, webhook secret, selected repository permissions, key rotation/revocation procedures, and GitHub API rate-limit monitoring. No credentials are currently configured.
