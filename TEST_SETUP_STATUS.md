# VoiceBridge tests

Run `pnpm test` for the node and jsdom suites, or `pnpm run ci` for formatting, lint, build and tests. The build needs the environment in [.env.sample](.env.sample). CI supplies placeholders.

The [database guide](docs/07-database.md#tests) describes the disposable Postgres instance. Route tests supply a session through a mock. [The auth integration test](lib/auth.test.ts) exercises the real Better Auth adapter and password flow.
