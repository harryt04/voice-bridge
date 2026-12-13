import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, cards, newId } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { GET } from './route'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('/api/activities', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockReset()

    await db.delete(speakers)
  })

  async function insertSpeaker(overrides: Record<string, any> = {}) {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Test Speaker',
      parentId: 'owner-user',
      villagerIds: [] as string[],
      ...overrides,
    })
    return speakerId
  }

  it('returns 401 when unauthenticated', async () => {
    mockGetSession.mockResolvedValue(null)
    const req = new NextRequest('http://localhost/api/activities?speakerId=x')

    const res = await GET(req)

    expect(res.status).toBe(401)
  })

  it('returns only activities belonging to the requested speaker', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
    const speakerId = await insertSpeaker()
    const otherSpeakerId = await insertSpeaker({ parentId: 'other-user' })

    await db.insert(cards).values([
      { kind: 'activities', name: 'Swimming', speakerId },
      { kind: 'activities', name: 'Painting', speakerId: otherSpeakerId },
    ])

    const req = new NextRequest(
      `http://localhost/api/activities?speakerId=${speakerId}`,
    )
    const res = await GET(req)
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data).toHaveLength(1)
    expect(data[0].name).toBe('Swimming')
  })

  it("blocks listing activities for a speaker the user doesn't own", async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
    const speakerId = await insertSpeaker()

    const req = new NextRequest(
      `http://localhost/api/activities?speakerId=${speakerId}`,
    )
    const res = await GET(req)

    expect(res.status).toBe(404)
  })
})
