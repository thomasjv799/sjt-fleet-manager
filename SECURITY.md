# Security boundary

Report issues privately to the repository owner. Never attach live exports, credentials or session tokens to issues or public test runs.

The API is a single-business trust boundary. Only an active Google-backed admin can perform administrative actions or authorize a read-only MCP client. Static driver sign-in uses database bcrypt and an eight-attempt window per code. Add network-level rate limits and monitoring before launch. Do not log request bodies or SQL bind parameters. Session token hashes expire after eight hours for web sessions or thirty minutes for MCP. Reset and disable actions delete the affected driver's sessions.

Before release, run CI, dependency review, an independent authorized security review on isolated staging, secret scanning, API isolation tests, Google enrollment and denial tests, PKCE and callback checks, revocation checks, browser compatibility and backup restoration. Review browser security headers and the role grants. No live security assessment or certification is represented by this repository.
