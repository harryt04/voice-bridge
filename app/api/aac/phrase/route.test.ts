import { eq } from 'drizzle-orm'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, phrases, newId } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { GET, POST, PUT, DELETE } from './route'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('POST /api/aac/phrase', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)
  })

  afterEach(() => {
    mockGetSession.mockClear()
  })

  it('creates phrase with 201 status', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const req = new NextRequest('http://localhost/api/aac/phrase', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        text: 'Hello',
        category: 'greetings',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data).toHaveProperty('insertedId')
  })

  it('sets createdAt, updatedAt, lastUpdatedBy server-side', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const req = new NextRequest('http://localhost/api/aac/phrase', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        text: 'Test',
      }),
    })

    const res = await POST(req)
    const data = await res.json()
    const [inserted] = await db
      .select()
      .from(phrases)
      .where(eq(phrases._id, data.insertedId))

    expect(inserted).toHaveProperty('createdAt')
    expect(inserted).toHaveProperty('updatedAt')
    expect(inserted.lastUpdatedBy).toBe('user123')
  })

  it('returns 400 on validation error', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const req = new NextRequest('http://localhost/api/aac/phrase', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        text: '',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('returns 401 when not authenticated', async () => {
    mockGetSession.mockResolvedValue(null)
    const speakerId = newId()

    const req = new NextRequest('http://localhost/api/aac/phrase', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        text: 'Hello',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
  })

  it('returns 403 when user is not parent of speaker', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'different-user',
    })

    const req = new NextRequest('http://localhost/api/aac/phrase', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        text: 'Hello',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(403)
  })

  it('returns 404 when speaker not found', async () => {
    const speakerId = newId()

    const req = new NextRequest('http://localhost/api/aac/phrase', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        text: 'Hello',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(404)
  })
})

describe('PUT /api/aac/phrase', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)
  })

  afterEach(() => {
    mockGetSession.mockClear()
  })

  it('updates phrase with 200 status', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const phraseId = newId()
    await db.insert(phrases).values({
      _id: phraseId,
      speakerId,
      text: 'Original',
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, {
      method: 'PUT',
      body: JSON.stringify({
        speakerId,
        text: 'Updated',
      }),
    })

    const res = await PUT(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.updated).toBe(true)
  })

  it('IDOR prevention: returns 403 when phrase belongs to different speaker', async () => {
    const speaker1 = newId()
    const speaker2 = newId()

    await db.insert(speakers).values([
      { _id: speaker1, name: 'Speaker1', parentId: 'user123' },
      { _id: speaker2, name: 'Speaker2', parentId: 'user456' },
    ])

    const phraseId = newId()
    await db.insert(phrases).values({
      _id: phraseId,
      speakerId: speaker1,
      text: 'Speaker1 phrase',
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })

    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, {
      method: 'PUT',
      body: JSON.stringify({
        speakerId: speaker2,
        text: 'Updated',
      }),
    })

    const res = await PUT(req)
    expect(res.status).toBe(403)
  })

  it('returns 404 when phrase not found', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const phraseId = newId()
    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, {
      method: 'PUT',
      body: JSON.stringify({
        speakerId,
        text: 'Hello',
      }),
    })

    const res = await PUT(req)
    expect(res.status).toBe(404)
  })

  it('returns 400 when missing phrase ID', async () => {
    const req = new NextRequest('http://localhost/api/aac/phrase', {
      method: 'PUT',
      body: JSON.stringify({
        speakerId: newId(),
        text: 'Hello',
      }),
    })

    const res = await PUT(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 when phrase ID format invalid', async () => {
    const url = 'http://localhost/api/aac/phrase?id=bad-id'
    const req = new NextRequest(url, {
      method: 'PUT',
      body: JSON.stringify({
        speakerId: newId(),
        text: 'Hello',
      }),
    })

    const res = await PUT(req)
    expect(res.status).toBe(400)
  })
})

describe('DELETE /api/aac/phrase', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)
  })

  afterEach(() => {
    mockGetSession.mockClear()
  })

  it('deletes phrase with 200 status', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const phraseId = newId()
    await db.insert(phrases).values({
      _id: phraseId,
      speakerId,
      text: 'To delete',
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, {
      method: 'DELETE',
    })

    const res = await DELETE(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.deleted).toBe(true)
    expect(data.deletedCount).toBe(1)
  })

  it('returns 404 when phrase not found (before auth check)', async () => {
    const phraseId = newId()
    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, {
      method: 'DELETE',
    })

    const res = await DELETE(req)
    expect(res.status).toBe(404)
  })

  it('returns 403 when user not authorized', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'different-user',
    })

    const phraseId = newId()
    await db.insert(phrases).values({
      _id: phraseId,
      speakerId,
      text: 'To delete',
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, {
      method: 'DELETE',
    })

    const res = await DELETE(req)
    expect(res.status).toBe(403)
  })
})

describe('GET /api/aac/phrase', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)
  })

  afterEach(() => {
    mockGetSession.mockClear()
  })

  it('retrieves phrase by ID', async () => {
    const phraseId = newId()
    const speakerId = newId()
    await db
      .insert(speakers)
      .values({ _id: speakerId, name: 'Speaker', parentId: 'user123' })
    await db.insert(phrases).values({
      _id: phraseId,
      speakerId,
      text: 'Hello',
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.text).toBe('Hello')
    mockGetSession.mockResolvedValue({ user: { id: 'other-user' } })
    expect((await GET(req)).status).toBe(404)
  })

  it('returns 404 when phrase not found', async () => {
    const phraseId = newId()
    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(404)
  })

  it('returns 400 when missing phrase ID', async () => {
    const req = new NextRequest('http://localhost/api/aac/phrase', {
      method: 'GET',
    })

    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 when phrase ID format invalid', async () => {
    const url = 'http://localhost/api/aac/phrase?id=bad-format'
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it('returns 401 when not authenticated', async () => {
    mockGetSession.mockResolvedValue(null)
    const phraseId = newId()
    const url = `http://localhost/api/aac/phrase?id=${phraseId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(401)
  })
})
