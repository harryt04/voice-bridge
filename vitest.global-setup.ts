import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'

import type { TestProject } from 'vitest/node'

declare module 'vitest' {
  interface ProvidedContext {
    testDatabaseUrl: string
  }
}

export async function setup(project: TestProject) {
  const db = new PGlite()
  await migrate(drizzle(db), { migrationsFolder: './drizzle' })
  const server = new PGLiteSocketServer({ db, port: 0, maxConnections: 10 })
  await server.start()
  project.provide(
    'testDatabaseUrl',
    `postgres://postgres@${server.getServerConn()}/postgres`,
  )
  return async () => {
    await server.stop()
    await db.close()
  }
}
