import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, preferences, newId } from '@/lib/db/schema'
import { getDefaultPreferences } from '@/lib/aac/default-preferences'
import { auth } from '@/lib/auth'
import { GET, POST } from './route'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('GET /api/aac/preferences', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)
  })

  afterEach(() => {
    mockGetSession.mockClear()
  })

  it('returns default preferences when no custom prefs exist', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const url = `http://localhost/api/aac/preferences?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    const defaults = getDefaultPreferences(speakerId)
    expect(data.speakerId).toBe(defaults.speakerId)
    expect(data.speechRate).toBe(1)
    expect(data.speechPitch).toBe(1)
    expect(data.mobileGridColumns).toBe(3)
  })

  it('returns stored preferences when custom prefs exist', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const customPrefs = {
      speakerId,
      speechRate: 1.5,
      speechPitch: 0.8,
      mobileGridColumns: 4,
      updatedAt: new Date(),
    }

    await db.insert(preferences).values(customPrefs)

    const url = `http://localhost/api/aac/preferences?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.speechRate).toBe(1.5)
    expect(data.speechPitch).toBe(0.8)
    expect(data.mobileGridColumns).toBe(4)
  })

  it('returns 400 when speakerId parameter missing', async () => {
    const req = new NextRequest('http://localhost/api/aac/preferences', {
      method: 'GET',
    })

    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 when speakerId format invalid', async () => {
    const url = 'http://localhost/api/aac/preferences?speakerId=bad-format'
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(400)
  })

  it('returns 401 when not authenticated', async () => {
    mockGetSession.mockResolvedValue(null)
    const speakerId = newId()
    const url = `http://localhost/api/aac/preferences?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(401)
  })

  it('returns 404 when speaker not found', async () => {
    const speakerId = newId()
    const url = `http://localhost/api/aac/preferences?speakerId=${speakerId}`
    const req = new NextRequest(url, { method: 'GET' })

    const res = await GET(req)
    expect(res.status).toBe(404)
  })
})

describe('POST /api/aac/preferences', () => {
  let mockGetSession: any

  beforeEach(async () => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)
  })

  afterEach(() => {
    mockGetSession.mockClear()
  })

  it('creates preferences with 200 status', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const req = new NextRequest('http://localhost/api/aac/preferences', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        speechRate: 1.2,
        speechPitch: 0.9,
        speakOnSymbolTap: true,
        phraseTapBehavior: 'speak',
        symbolSource: 'mulberry',
        symbolLabelPosition: 'below',
        mobileGridColumns: '3',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.speechRate).toBe(1.2)
    expect(data.speechPitch).toBe(0.9)
  })

  it('updates existing preferences', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    await db.insert(preferences).values({
      speakerId,
      speechRate: 1,
      speechPitch: 1,
      updatedAt: new Date(),
    })

    const req = new NextRequest('http://localhost/api/aac/preferences', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        speechRate: 1.5,
        speechPitch: 0.8,
        speakOnSymbolTap: false,
        phraseTapBehavior: 'append',
        symbolSource: 'arasaac',
        symbolLabelPosition: 'above',
        mobileGridColumns: '4',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.speechRate).toBe(1.5)
    expect(data.speechPitch).toBe(0.8)
    expect(data.phraseTapBehavior).toBe('append')
  })

  it('sets updatedAt server-side', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const beforeTime = new Date()

    const req = new NextRequest('http://localhost/api/aac/preferences', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        speechRate: 1,
        speechPitch: 1,
        speakOnSymbolTap: true,
        phraseTapBehavior: 'speak',
        symbolSource: 'mulberry',
        symbolLabelPosition: 'below',
        mobileGridColumns: '3',
      }),
    })

    const res = await POST(req)
    const afterTime = new Date()

    expect(res.status).toBe(200)
    const data = await res.json()
    const updatedAtTime = new Date(data.updatedAt)
    expect(updatedAtTime.getTime()).toBeGreaterThanOrEqual(beforeTime.getTime())
    expect(updatedAtTime.getTime()).toBeLessThanOrEqual(afterTime.getTime())
  })

  it('returns 400 on validation error', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'user123',
    })

    const req = new NextRequest('http://localhost/api/aac/preferences', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        speechRate: 3,
        speechPitch: 1,
        speakOnSymbolTap: true,
        phraseTapBehavior: 'speak',
        symbolSource: 'mulberry',
        symbolLabelPosition: 'below',
        mobileGridColumns: '3',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('returns 401 when not authenticated', async () => {
    mockGetSession.mockResolvedValue(null)
    const speakerId = newId()

    const req = new NextRequest('http://localhost/api/aac/preferences', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        speechRate: 1,
        speechPitch: 1,
        speakOnSymbolTap: true,
        phraseTapBehavior: 'speak',
        symbolSource: 'mulberry',
        symbolLabelPosition: 'below',
        mobileGridColumns: '3',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(401)
  })

  it('returns 403 when user not authorized', async () => {
    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Speaker',
      parentId: 'different-user',
    })

    const req = new NextRequest('http://localhost/api/aac/preferences', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        speechRate: 1,
        speechPitch: 1,
        speakOnSymbolTap: true,
        phraseTapBehavior: 'speak',
        symbolSource: 'mulberry',
        symbolLabelPosition: 'below',
        mobileGridColumns: '3',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(403)
  })

  it('returns 404 when speaker not found', async () => {
    const speakerId = newId()

    const req = new NextRequest('http://localhost/api/aac/preferences', {
      method: 'POST',
      body: JSON.stringify({
        speakerId,
        speechRate: 1,
        speechPitch: 1,
        speakOnSymbolTap: true,
        phraseTapBehavior: 'speak',
        symbolSource: 'mulberry',
        symbolLabelPosition: 'below',
        mobileGridColumns: '3',
      }),
    })

    const res = await POST(req)
    expect(res.status).toBe(404)
  })
})
