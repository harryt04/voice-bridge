import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, phrases, newId } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { GET } from './route'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('GET /api/aac/phrases', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)
  })

  afterEach(() => {
    mockGetSession.mockClear()
  })

  it('returns empty array when no phrases exist', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const url = `http://localhost/api/aac/phrases?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toEqual([])
  })

  it('returns phrases sorted by sortOrder then createdAt', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const now = new Date()
    await db.insert(phrases).values([
      {
        speakerId,
        text: 'Second',
        sortOrder: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        speakerId,
        text: 'First',
        sortOrder: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        speakerId,
        text: 'Third',
        sortOrder: 3,
        createdAt: now,
        updatedAt: now,
      },
    ])

    const url = `http://localhost/api/aac/phrases?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toHaveLength(3)
    expect(data[0].text).toBe('First')
    expect(data[1].text).toBe('Second')
    expect(data[2].text).toBe('Third')
  })

  it('returns 400 when speakerId parameter missing', async () => {
    const req = new NextRequest('http://localhost/api/aac/phrases', {
      method: 'GET',
    })

    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 when speakerId format invalid', async () => {
    const url = 'http://localhost/api/aac/phrases?speakerId=bad-format'
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it('returns 401 when not authenticated', async () => {
    mockGetSession.mockResolvedValue(null)
    const speakerId = newId()
    const url = `http://localhost/api/aac/phrases?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(401)
  })

  it('returns 404 when speaker not found', async () => {
    const speakerId = newId()
    const url = `http://localhost/api/aac/phrases?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(404)
  })

  it('allows villager to read phrases (not just parent)', async () => {
    const speakerId = newId()

    mockGetSession.mockResolvedValue({ user: { id: 'villager123' } })

    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'parent-user',
      villagerIds: ['villager123'],
    })

    const url = `http://localhost/api/aac/phrases?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(Array.isArray(data)).toBe(true)
  })

  it('returns 404 when user is neither parent nor villager', async () => {
    const speakerId = newId()

    mockGetSession.mockResolvedValue({ user: { id: 'unauthorized-user' } })

    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'parent-user',
      villagerIds: [],
    })

    const url = `http://localhost/api/aac/phrases?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(404)
  })
})
