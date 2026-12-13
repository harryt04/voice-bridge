import { inject } from 'vitest'

// Tests always use the temporary server, even when DATABASE_URL is set.
process.env.DATABASE_URL = inject('testDatabaseUrl')
