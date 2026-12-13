import { eq } from 'drizzle-orm'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, newId } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { POST } from './route'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('/api/speaker/activate', () => {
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
    const req = new NextRequest('http://localhost/api/speaker/activate', {
      method: 'POST',
      body: JSON.stringify({ speakerId: newId() }),
    })

    const res = await POST(req)

    expect(res.status).toBe(401)
  })

  it('returns 404 when the speaker does not exist', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'villager-user' } })
    const req = new NextRequest('http://localhost/api/speaker/activate', {
      method: 'POST',
      body: JSON.stringify({ speakerId: newId() }),
    })

    const res = await POST(req)

    expect(res.status).toBe(404)
  })

  it('adds the requesting user to villagerIds', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'villager-user' } })
    const speakerId = await insertSpeaker()
    const req = new NextRequest('http://localhost/api/speaker/activate', {
      method: 'POST',
      body: JSON.stringify({ speakerId }),
    })

    const res = await POST(req)
    expect(res.status).toBe(200)

    const [speaker] = await db
      .select()
      .from(speakers)
      .where(eq(speakers._id, speakerId))
    expect(speaker?.villagerIds).toContain('villager-user')
  })

  it('does not duplicate the user if they activate twice', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'villager-user' } })
    const speakerId = await insertSpeaker({ villagerIds: ['villager-user'] })
    const req = new NextRequest('http://localhost/api/speaker/activate', {
      method: 'POST',
      body: JSON.stringify({ speakerId }),
    })

    await POST(req)

    const [speaker] = await db
      .select()
      .from(speakers)
      .where(eq(speakers._id, speakerId))
    expect(
      speaker?.villagerIds.filter((v: string) => v === 'villager-user'),
    ).toHaveLength(1)
  })
})
