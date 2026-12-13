import { eq } from 'drizzle-orm'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, newId } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { GET, POST, DELETE } from './route'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('/api/speaker', () => {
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

  describe('GET', () => {
    it('returns 401 when unauthenticated', async () => {
      mockGetSession.mockResolvedValue(null)
      const req = new NextRequest(`http://localhost/api/speaker?id=${newId()}`)

      const res = await GET(req)

      expect(res.status).toBe(401)
    })

    it('returns 400 when id is missing', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const req = new NextRequest('http://localhost/api/speaker')

      const res = await GET(req)

      expect(res.status).toBe(400)
    })

    it('allows the parent to read their own speaker, even when not a villager', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker({
        parentId: 'owner-user',
        villagerIds: [],
      })
      const req = new NextRequest(
        `http://localhost/api/speaker?id=${speakerId}`,
      )

      const res = await GET(req)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data.name).toBe('Test Speaker')
    })

    it('allows a villager to read the speaker', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'villager-user' } })
      const speakerId = await insertSpeaker({
        parentId: 'owner-user',
        villagerIds: ['villager-user'],
      })
      const req = new NextRequest(
        `http://localhost/api/speaker?id=${speakerId}`,
      )

      const res = await GET(req)

      expect(res.status).toBe(200)
    })

    it('blocks a user who is neither parent nor villager', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      const req = new NextRequest(
        `http://localhost/api/speaker?id=${speakerId}`,
      )

      const res = await GET(req)

      expect(res.status).toBe(404)
    })
  })

  describe('POST', () => {
    it('creates a new speaker owned by the requesting user when no id is given', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const req = new NextRequest('http://localhost/api/speaker', {
        method: 'POST',
        body: JSON.stringify({ name: 'New Speaker' }),
      })

      const res = await POST(req)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data.updatedSpeaker.parentId).toBe('owner-user')
    })

    it('allows the parent to update their own speaker', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      const req = new NextRequest(
        `http://localhost/api/speaker?id=${speakerId}`,
        {
          method: 'POST',
          body: JSON.stringify({ name: 'Renamed Speaker' }),
        },
      )

      const res = await POST(req)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data.updatedSpeaker.name).toBe('Renamed Speaker')
    })

    it("blocks updating a speaker the user doesn't own", async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      const req = new NextRequest(
        `http://localhost/api/speaker?id=${speakerId}`,
        {
          method: 'POST',
          body: JSON.stringify({ name: 'Hijacked Speaker' }),
        },
      )

      const res = await POST(req)
      expect(res.status).toBe(404)

      const [speaker] = await db
        .select()
        .from(speakers)
        .where(eq(speakers._id, speakerId))
      expect(speaker?.name).toBe('Test Speaker')
    })
  })

  describe('DELETE', () => {
    it('returns 404 when the speaker does not exist', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const req = new NextRequest(
        `http://localhost/api/speaker?id=${newId()}`,
        { method: 'DELETE' },
      )

      const res = await DELETE(req)

      expect(res.status).toBe(404)
    })

    it("blocks deleting a speaker the user doesn't own", async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      const req = new NextRequest(
        `http://localhost/api/speaker?id=${speakerId}`,
        { method: 'DELETE' },
      )

      const res = await DELETE(req)

      expect(res.status).toBe(404)

      const [speaker] = await db
        .select()
        .from(speakers)
        .where(eq(speakers._id, speakerId))
      expect(speaker).toBeDefined()
    })

    it('allows the parent to delete their own speaker', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      const req = new NextRequest(
        `http://localhost/api/speaker?id=${speakerId}`,
        { method: 'DELETE' },
      )

      const res = await DELETE(req)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data.deletedCount).toBe(1)
    })
  })
})
