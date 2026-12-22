# Terminal and Developer Console security

## Status: Not Implemented

The repository has no Terminal UI, shell endpoint, file workspace, command runner, Developer Console, Server Manager, environment editor, API tester, or database inspector. Android's current tool catalogue does not execute commands. No shell is run inside Fastify.

## Non-negotiable design boundary

Any future Terminal must send a narrowly typed job from the Backend to a separate Worker/sandbox service. It must never execute commands on the Android device, Fastify host, Docker host, or repository server. The web/Android UI cannot invoke service-management commands directly.

## Required isolation before implementation

- A per-job or per-user isolated runtime with no root, no host filesystem mounts, no Docker socket, no inherited environment, and no ambient cloud credentials.
- Workspace files separated by user and workspace ID. Validate paths after canonicalization; prevent symlink/path traversal and cross-user reads.
- Network disabled by default. If a task requires network access, use explicit destination allowlists and block private/link-local/metadata addresses.
- Enforced CPU, memory, wall-time, process, output, file-size, workspace-storage and concurrency quotas outside the child process.
- Read-only base image, disposable writable workspace, cleanup on completion/timeout/cancellation, and a tested escape-resistant sandbox. Containers alone are not accepted as a complete isolation claim.
- Command allowlists or constrained task APIs; never concatenate user/model text into a shell command. Deny destructive commands and host/service administration by default.
- Secrets are not mounted into jobs. Redact output and logs; handle attempts to print environment variables as a security event.
- Every request checks user, group, action permission, quota and confirmation token server-side. Sensitive operations require a confirmation bound to command summary, workspace, target and expiry.
- Audit actor, job ID, image/version, policy decision, timestamps, exit state and bounded/redacted output metadata. Do not record secrets or unrestricted private file contents.

## Planned Developer Console areas

Terminal, code editor, file explorer, authorized Server Manager, bounded logs, secret-safe environment configuration, API tester, read-only scoped database inspector, and deployment UI. Service start/stop/restart and deployment actions require a separate admin permission, re-authentication where appropriate, explicit target and audit event.

## Required tests before launch

Test command injection, path traversal/symlink escape, cross-user workspace access, process fork bombs, CPU/RAM/disk/time/output exhaustion, network egress to private/metadata addresses, secret output, cancellation races, worker crash/retry, cleanup, policy denial and confirmation replay. Run tests against the chosen sandbox implementation and deployment environment. Until those tests pass, execution remains unavailable.

## Cost and open decision

E2B is a hosted paid option; local/Pyodide or custom sandboxes shift isolation, patching, capacity and abuse-response responsibility to the operator. The project has selected no sandbox product, image, worker protocol, or Railway-compatible isolation guarantee.
