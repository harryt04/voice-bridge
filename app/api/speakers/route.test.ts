import { eq } from 'drizzle-orm'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { GET } from './route'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('/api/speakers', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockReset()

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }),
    )

    await db.delete(speakers)
  })

  it('returns 401 when unauthenticated', async () => {
    mockGetSession.mockResolvedValue(null)
    const req = new NextRequest('http://localhost/api/speakers')

    const res = await GET(req)

    expect(res.status).toBe(401)
  })

  it('creates a default speaker when the user has none', async () => {
    mockGetSession.mockResolvedValue({
      user: { id: 'owner-user', email: 'owner@example.com' },
    })
    const req = new NextRequest('http://localhost/api/speakers')

    const res = await GET(req)
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data).toHaveLength(1)
    expect(data[0].name).toBe('Default')

    const [stored] = await db
      .select()
      .from(speakers)
      .where(eq(speakers.parentId, 'owner-user'))
    expect(stored).toBeDefined()
  })

  it('returns existing, non-archived speakers the user owns or is a villager of', async () => {
    mockGetSession.mockResolvedValue({
      user: { id: 'owner-user', email: 'owner@example.com' },
    })

    await db.insert(speakers).values([
      { name: 'Active Speaker', parentId: 'owner-user', isArchived: false },
      { name: 'Archived Speaker', parentId: 'owner-user', isArchived: true },
      { name: 'Someone Elses', parentId: 'other-user' },
      {
        name: 'Villager Speaker',
        parentId: 'other-user',
        villagerIds: ['owner-user'],
      },
    ])

    const req = new NextRequest('http://localhost/api/speakers')
    const res = await GET(req)
    const data = await res.json()

    expect(res.status).toBe(200)
    const names = data.map((s: any) => s.name).sort()
    expect(names).toEqual(['Active Speaker', 'Villager Speaker'])
  })
})
