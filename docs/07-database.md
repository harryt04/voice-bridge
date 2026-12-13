# Postgres and Drizzle

VoiceBridge uses a fresh Postgres database. The runtime opens a postgres.js pool through [lib/db/index.ts](../lib/db/index.ts). Set `DATABASE_URL` to the pooled Neon URL on Vercel. Use a local database for development.

## Schema

[The app schema](../lib/db/schema.ts) defines four tables.

| Table | Purpose |
| --- | --- |
| `speakers` | The parent ID, array of villager IDs, name and archive status. The parent and villager indexes support the speaker list. |
| `cards` | Images, labels, descriptions and addresses. The route fixes the kind to foods, places, activities, villagers or vocabWords. The list index covers speaker, kind and creation time. |
| `aac_phrases` | Custom speech phrases. Queries order by sort order, then creation time. |
| `aac_preferences` | One row per speaker. A unique constraint supports atomic updates. The API returns defaults until the first save. |

The API returns 24-character hexadecimal IDs as `_id`. Each card, phrase and preference references a speaker. Archiving a speaker hides it in the list. A physical DELETE cascades to those three tables.

Better Auth owns `user`, `account`, `session` and `verification`. Regenerate [its schema](../lib/db/auth-schema.ts) after changing auth models, then review the diff.

```sh
pnpm dlx auth@1.7.7 generate --config lib/auth.ts --output lib/db/auth-schema.ts
```

## Migrations

Export `DATABASE_URL` in the shell that runs Drizzle Kit. After a schema change, run `pnpm db:generate` and commit the SQL and metadata under `drizzle/`. Run `pnpm db:migrate` to apply pending migrations.

[The Vercel build](../vercel.json) runs migrations before the production build using `DATABASE_URL_UNPOOLED`, with a fallback to `DATABASE_URL`. A failed migration stops the build. Previews share production data and skip migrations. Use compatible schema changes and avoid test writes on previews.

## Tests

Vitest starts an in-memory Postgres instance with PGlite and runs the committed migrations. The application uses its normal postgres.js driver through a temporary loopback socket. Test files run serially and receive the test URL through Vitest. No Neon credentials are needed.
