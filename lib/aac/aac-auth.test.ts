import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { speakers, newId } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { isValidId, aacMutationAuthCheck } from './aac-auth'

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}))

describe('isValidId', () => {
  it('validates a valid Id', () => {
    const validId = newId()
    expect(isValidId(validId)).toBe(true)
  })

  it('rejects an invalid Id', () => {
    expect(isValidId('not-an-id')).toBe(false)
  })

  it('rejects empty string', () => {
    expect(isValidId('')).toBe(false)
  })

  it('rejects null', () => {
    expect(isValidId(null as any)).toBe(false)
  })
})

describe('aacMutationAuthCheck', () => {
  let mockGetSession: any

  beforeEach(() => {
    mockGetSession = vi.mocked(auth.api.getSession)
    mockGetSession.mockClear()
  })

  it('returns 401 when no session exists', async () => {
    mockGetSession.mockResolvedValue(null)

    const req = new NextRequest('http://localhost/api/test')
    const result = await aacMutationAuthCheck(req, 'speaker123')

    expect(result).toHaveProperty('status', 401)
    expect(mockGetSession).toHaveBeenCalled()
  })

  it('returns 400 when speakerId format is invalid', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })

    const req = new NextRequest('http://localhost/api/test')
    const result = await aacMutationAuthCheck(req, 'invalid-id')

    expect(result).toHaveProperty('status', 400)
  })

  it('returns 404 when speaker not found', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)

    const validId = newId()
    const req = new NextRequest('http://localhost/api/test')
    const result = await aacMutationAuthCheck(req, validId)

    expect(result).toHaveProperty('status', 404)
  })

  it('returns 403 when user is not parent of speaker', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)

    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Test Speaker',
      parentId: 'different-user',
    })

    const req = new NextRequest('http://localhost/api/test')
    const result = await aacMutationAuthCheck(req, speakerId)

    expect(result).toHaveProperty('status', 403)
  })

  it('returns {userId} when authorization succeeds', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })
    await db.delete(speakers)

    const speakerId = newId()
    await db.insert(speakers).values({
      _id: speakerId,
      name: 'Test Speaker',
      parentId: 'user123',
    })

    const req = new NextRequest('http://localhost/api/test')
    const result = await aacMutationAuthCheck(req, speakerId)

    expect(result).toEqual({ userId: 'user123' })
  })

  it('checks format before querying database', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user123' } })

    const req = new NextRequest('http://localhost/api/test')
    const result = await aacMutationAuthCheck(req, 'bad-format')

    expect(result).toHaveProperty('status', 400)
  })
})
