import { eq } from 'drizzle-orm'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, cards, newId } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { GET, POST, DELETE } from './route'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('/api/place', () => {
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

  async function insertPlace(speakerId: string, overrides = {}) {
    const [result] = await db
      .insert(cards)
      .values({ kind: 'places', name: 'Park', speakerId, ...overrides })
      .returning()
    return result._id
  }

  describe('GET', () => {
    it('returns 401 when unauthenticated', async () => {
      mockGetSession.mockResolvedValue(null)
      const req = new NextRequest(`http://localhost/api/place?id=${newId()}`)

      const res = await GET(req)

      expect(res.status).toBe(401)
    })

    it('returns 404 when the place does not exist', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const req = new NextRequest(`http://localhost/api/place?id=${newId()}`)

      const res = await GET(req)

      expect(res.status).toBe(404)
    })

    it("blocks reading a place that belongs to a speaker the user doesn't own", async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
      const speakerId = await insertSpeaker()
      const placeId = await insertPlace(speakerId)
      const req = new NextRequest(`http://localhost/api/place?id=${placeId}`)

      const res = await GET(req)

      expect(res.status).toBe(404)
    })

    it('returns the place when the user owns the speaker', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker()
      const placeId = await insertPlace(speakerId, { name: 'Park' })
      const req = new NextRequest(`http://localhost/api/place?id=${placeId}`)

      const res = await GET(req)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data.name).toBe('Park')
    })
  })

  describe('POST', () => {
    it('creates a new place scoped to the given speakerId', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker()
      const req = new NextRequest('http://localhost/api/place', {
        method: 'POST',
        body: JSON.stringify({ name: 'Zoo', speakerId }),
      })

      const res = await POST(req)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data.updatedPlace.name).toBe('Zoo')
    })

    it("blocks creating a place under a speaker the user doesn't own", async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
      const speakerId = await insertSpeaker()
      const req = new NextRequest('http://localhost/api/place', {
        method: 'POST',
        body: JSON.stringify({ name: 'Zoo', speakerId }),
      })

      const res = await POST(req)

      expect(res.status).toBe(404)
    })

    it('allows updating an existing place the user owns', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker()
      const placeId = await insertPlace(speakerId, { name: 'Park' })
      const req = new NextRequest(`http://localhost/api/place?id=${placeId}`, {
        method: 'POST',
        body: JSON.stringify({
          name: 'Big Park',
          speakerId,
        }),
      })

      const res = await POST(req)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data.updatedPlace.name).toBe('Big Park')
    })

    it("blocks updating a place that belongs to a speaker the user doesn't own", async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
      const speakerId = await insertSpeaker()
      const placeId = await insertPlace(speakerId, { name: 'Park' })
      const req = new NextRequest(`http://localhost/api/place?id=${placeId}`, {
        method: 'POST',
        body: JSON.stringify({
          name: 'Hijacked',
          speakerId,
        }),
      })

      const res = await POST(req)

      expect(res.status).toBe(404)

      const [place] = await db
        .select()
        .from(cards)
        .where(eq(cards._id, placeId))
      expect(place?.name).toBe('Park')
    })
  })

  describe('DELETE', () => {
    it('returns 404 when the place does not exist', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const req = new NextRequest(`http://localhost/api/place?id=${newId()}`, {
        method: 'DELETE',
      })

      const res = await DELETE(req)

      expect(res.status).toBe(404)
    })

    it("blocks deleting a place that belongs to a speaker the user doesn't own", async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
      const speakerId = await insertSpeaker()
      const placeId = await insertPlace(speakerId)
      const req = new NextRequest(`http://localhost/api/place?id=${placeId}`, {
        method: 'DELETE',
      })

      const res = await DELETE(req)

      expect(res.status).toBe(404)

      const [place] = await db
        .select()
        .from(cards)
        .where(eq(cards._id, placeId))
      expect(place).toBeDefined()
    })

    it('deletes the place when the user owns the speaker', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker()
      const placeId = await insertPlace(speakerId)
      const req = new NextRequest(`http://localhost/api/place?id=${placeId}`, {
        method: 'DELETE',
      })

      const res = await DELETE(req)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data.deletedCount).toBe(1)
    })
  })
})
