import { eq } from 'drizzle-orm'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, cards, newId } from '@/lib/db/schema'
import { handleDatabaseOperation, listCards } from './cards'
import { speakerAuthCheck } from './speakers'
import { auth } from './auth'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

const TEST_KIND = 'foods'

describe('lib/cards', () => {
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

  async function insertItem(speakerId: string, overrides = {}) {
    const [result] = await db
      .insert(cards)
      .values({ kind: TEST_KIND, name: 'Apple', speakerId, ...overrides })
      .returning()
    return result._id
  }

  describe('speakerAuthCheck', () => {
    it('returns a 404 response when the speaker does not exist', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const req = new NextRequest('http://localhost/api/test')

      const result = await speakerAuthCheck(req, newId())

      expect(result).toBeDefined()
      expect(result).toHaveProperty('status', 404)
    })

    it('returns a 404 response when there is no session', async () => {
      mockGetSession.mockResolvedValue(null)
      const speakerId = await insertSpeaker()
      const req = new NextRequest('http://localhost/api/test')

      const result = await speakerAuthCheck(req, speakerId)

      expect(result).toHaveProperty('status', 404)
    })

    it('returns a 404 response when the user is neither parent nor villager', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'someone-else' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      const req = new NextRequest('http://localhost/api/test')

      const result = await speakerAuthCheck(req, speakerId)

      expect(result).toHaveProperty('status', 404)
    })

    it('returns undefined (authorized) when the user is the parent', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      const req = new NextRequest('http://localhost/api/test')

      const result = await speakerAuthCheck(req, speakerId)

      expect(result).toBeUndefined()
    })

    it('returns undefined (authorized) when the user is a villager', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'villager-user' } })
      const speakerId = await insertSpeaker({
        parentId: 'owner-user',
        villagerIds: ['villager-user'],
      })
      const req = new NextRequest('http://localhost/api/test')

      const result = await speakerAuthCheck(req, speakerId)

      expect(result).toBeUndefined()
    })
  })

  describe('listCards', () => {
    it('returns 401 when there is no session', async () => {
      mockGetSession.mockResolvedValue(null)
      const req = new NextRequest(
        'http://localhost/api/test?speakerId=anything',
      )

      const res = await listCards(req, TEST_KIND)

      expect(res.status).toBe(401)
    })

    it("blocks access to a speaker the user doesn't own", async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      await insertItem(speakerId)
      const req = new NextRequest(
        `http://localhost/api/test?speakerId=${speakerId}`,
      )

      const res = await listCards(req, TEST_KIND)

      expect(res.status).toBe(404)
    })

    it('returns items scoped to the authorized speaker', async () => {
      mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
      const speakerId = await insertSpeaker({ parentId: 'owner-user' })
      await insertItem(speakerId, { name: 'Apple' })
      const otherSpeakerId = await insertSpeaker({ parentId: 'other-user' })
      await insertItem(otherSpeakerId, { name: 'Banana' })

      const req = new NextRequest(
        `http://localhost/api/test?speakerId=${speakerId}`,
      )
      const res = await listCards(req, TEST_KIND)
      const data = await res.json()

      expect(res.status).toBe(200)
      expect(data).toHaveLength(1)
      expect(data[0].name).toBe('Apple')
    })
  })

  describe('handleDatabaseOperation', () => {
    describe('GET', () => {
      it('returns 401 when there is no session', async () => {
        mockGetSession.mockResolvedValue(null)
        const req = new NextRequest(`http://localhost/api/test?id=${newId()}`)

        const res = await handleDatabaseOperation(req, TEST_KIND, 'GET')

        expect(res.status).toBe(401)
      })

      it('returns 400 when id is missing', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const req = new NextRequest('http://localhost/api/test')

        const res = await handleDatabaseOperation(req, TEST_KIND, 'GET')

        expect(res.status).toBe(400)
      })

      it('returns 404 when the item does not exist', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const req = new NextRequest(`http://localhost/api/test?id=${newId()}`)

        const res = await handleDatabaseOperation(req, TEST_KIND, 'GET')

        expect(res.status).toBe(404)
      })

      it("blocks reading an item that belongs to a speaker the user doesn't own", async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
        const speakerId = await insertSpeaker({ parentId: 'owner-user' })
        const itemId = await insertItem(speakerId)
        const req = new NextRequest(`http://localhost/api/test?id=${itemId}`)

        const res = await handleDatabaseOperation(req, TEST_KIND, 'GET')

        expect(res.status).toBe(404)
      })

      it('returns the item when the user owns the speaker', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const speakerId = await insertSpeaker({ parentId: 'owner-user' })
        const itemId = await insertItem(speakerId, { name: 'Apple' })
        const req = new NextRequest(`http://localhost/api/test?id=${itemId}`)

        const res = await handleDatabaseOperation(req, TEST_KIND, 'GET')
        const data = await res.json()

        expect(res.status).toBe(200)
        expect(data.name).toBe('Apple')
      })
    })

    describe('POST', () => {
      it('keeps the stored speaker and card kind on updates', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const speakerId = await insertSpeaker()
        const otherId = await insertSpeaker({ parentId: 'someone-else' })
        const id = await insertItem(speakerId)
        const req = new NextRequest(`http://localhost/api/food?id=${id}`, {
          method: 'POST',
          body: JSON.stringify({
            name: 'Pear',
            speakerId: otherId,
            kind: 'places',
          }),
        })
        const response = await handleDatabaseOperation(req, 'foods', 'POST')
        expect(response.status).toBe(200)
        const [row] = await db.select().from(cards).where(eq(cards._id, id))
        expect(row).toMatchObject({ name: 'Pear', speakerId, kind: 'foods' })
        expect(
          (await handleDatabaseOperation(req, 'places', 'GET')).status,
        ).toBe(404)
      })

      it('creates a new item scoped to the given speakerId', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const speakerId = await insertSpeaker({ parentId: 'owner-user' })
        const req = new NextRequest('http://localhost/api/test', {
          method: 'POST',
          body: JSON.stringify({
            name: 'Apple',
            speakerId,
          }),
        })

        const res = await handleDatabaseOperation(req, TEST_KIND, 'POST')
        const data = await res.json()

        expect(res.status).toBe(200)
        expect(data.success).toBe(true)
        expect(data.updatedItem.lastUpdatedBy).toBe('owner-user')
      })

      it("blocks creating an item under a speaker the user doesn't own", async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
        const speakerId = await insertSpeaker({ parentId: 'owner-user' })
        const req = new NextRequest('http://localhost/api/test', {
          method: 'POST',
          body: JSON.stringify({
            name: 'Apple',
            speakerId,
          }),
        })

        const res = await handleDatabaseOperation(req, TEST_KIND, 'POST')

        expect(res.status).toBe(404)
      })

      it('updates an existing item when id is provided', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const speakerId = await insertSpeaker({ parentId: 'owner-user' })
        const itemId = await insertItem(speakerId, { name: 'Apple' })
        const req = new NextRequest(`http://localhost/api/test?id=${itemId}`, {
          method: 'POST',
          body: JSON.stringify({
            name: 'Green Apple',
            speakerId,
          }),
        })

        const res = await handleDatabaseOperation(req, TEST_KIND, 'POST')
        const data = await res.json()

        expect(res.status).toBe(200)
        expect(data.updatedItem.name).toBe('Green Apple')
      })

      it("blocks updating an item that belongs to a speaker the user doesn't own", async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
        const speakerId = await insertSpeaker({ parentId: 'owner-user' })
        const itemId = await insertItem(speakerId, { name: 'Apple' })
        const req = new NextRequest(`http://localhost/api/test?id=${itemId}`, {
          method: 'POST',
          body: JSON.stringify({
            name: 'Hijacked',
            speakerId,
          }),
        })

        const res = await handleDatabaseOperation(req, TEST_KIND, 'POST')

        expect(res.status).toBe(404)

        const [item] = await db
          .select()
          .from(cards)
          .where(eq(cards._id, itemId))
        expect(item?.name).toBe('Apple')
      })
    })

    describe('DELETE', () => {
      it('returns 400 when id is missing', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const req = new NextRequest('http://localhost/api/test', {
          method: 'DELETE',
        })

        const res = await handleDatabaseOperation(req, TEST_KIND, 'DELETE')

        expect(res.status).toBe(400)
      })

      it('returns 404 when the item does not exist', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const req = new NextRequest(`http://localhost/api/test?id=${newId()}`, {
          method: 'DELETE',
        })

        const res = await handleDatabaseOperation(req, TEST_KIND, 'DELETE')

        expect(res.status).toBe(404)
      })

      it("blocks deleting an item that belongs to a speaker the user doesn't own", async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'attacker' } })
        const speakerId = await insertSpeaker({ parentId: 'owner-user' })
        const itemId = await insertItem(speakerId)
        const req = new NextRequest(`http://localhost/api/test?id=${itemId}`, {
          method: 'DELETE',
        })

        const res = await handleDatabaseOperation(req, TEST_KIND, 'DELETE')

        expect(res.status).toBe(404)

        const [item] = await db
          .select()
          .from(cards)
          .where(eq(cards._id, itemId))
        expect(item).toBeDefined()
      })

      it('deletes the item when the user owns the speaker', async () => {
        mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
        const speakerId = await insertSpeaker({ parentId: 'owner-user' })
        const itemId = await insertItem(speakerId)
        const req = new NextRequest(`http://localhost/api/test?id=${itemId}`, {
          method: 'DELETE',
        })

        const res = await handleDatabaseOperation(req, TEST_KIND, 'DELETE')
        const data = await res.json()

        expect(res.status).toBe(200)
        expect(data.deletedCount).toBe(1)

        const [item] = await db
          .select()
          .from(cards)
          .where(eq(cards._id, itemId))
        expect(item).toBeUndefined()
      })
    })
  })
})
