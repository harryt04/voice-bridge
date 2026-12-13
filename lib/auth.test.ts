import { expect, it } from 'vitest'
import { auth } from '@/lib/auth'

it('creates an account and reads a password session through Drizzle', async () => {
  const credentials = {
    email: `${crypto.randomUUID()}@example.test`,
    password: crypto.randomUUID(),
  }
  const { user } = await auth.api.signUpEmail({
    body: { ...credentials, name: 'Test' },
  })
  const result = await auth.api.signInEmail({
    body: credentials,
    asResponse: true,
  })
  expect(result.status).toBe(200)
  const headers = new Headers({
    cookie: result.headers.get('set-cookie')!.split(';')[0],
  })
  const session = await auth.api.getSession({ headers })
  expect(session?.user.id).toBe(user.id)
  await auth.api.signOut({ headers })
  expect(await auth.api.getSession({ headers })).toBeNull()
})
