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

describe('/api/food', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockReset()

    await db.delete(speakers)
  })

  async function insertSpeaker() {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Test Speaker',
      parentId: 'owner-user',
      villagerIds: [] as string[],
    })
    return speakerId
  }

  it('GET returns 401 when unauthenticated', async () => {
    mockGetSession.mockResolvedValue(null)
    const req = new NextRequest(`http://localhost/api/food?id=${newId()}`)

    const res = await GET(req)

    expect(res.status).toBe(401)
  })

  it('creates, reads, and deletes a food item scoped to the speaker', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'owner-user' } })
    const speakerId = await insertSpeaker()

    const createReq = new NextRequest('http://localhost/api/food', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Apple',
        speakerId,
      }),
    })
    const createRes = await POST(createReq)
    expect(createRes.status).toBe(200)
    const created = await createRes.json()
    expect(created.updatedItem.name).toBe('Apple')

    const [inserted] = await db
      .select()
      .from(cards)
      .where(eq(cards.speakerId, speakerId))
    expect(inserted).toBeDefined()

    const getReq = new NextRequest(
      `http://localhost/api/food?id=${inserted!._id}`,
    )
    const getRes = await GET(getReq)
    expect(getRes.status).toBe(200)
    const fetched = await getRes.json()
    expect(fetched.name).toBe('Apple')

    const deleteReq = new NextRequest(
      `http://localhost/api/food?id=${inserted!._id}`,
      { method: 'DELETE' },
    )
    const deleteRes = await DELETE(deleteReq)
    expect(deleteRes.status).toBe(200)

    const [afterDelete] = await db
      .select()
      .from(cards)
      .where(eq(cards._id, inserted!._id))
    expect(afterDelete).toBeUndefined()
  })
})
