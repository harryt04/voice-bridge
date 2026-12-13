import { and, eq } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { speakers } from '@/lib/db/schema'
import { speakerAccess, speakerNotFound } from '@/lib/speakers'

async function speakerRequest(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers })
  if (!session)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = req.nextUrl.searchParams.get('id')
  if (!id && req.method !== 'POST')
    return NextResponse.json({ error: 'Missing ID' }, { status: 400 })
  const userId = session.user.id
  const match = and(eq(speakers._id, id ?? ''), speakerAccess(userId))
  try {
    if (req.method === 'GET') {
      const [speaker] = await db.select().from(speakers).where(match)
      return speaker ? NextResponse.json(speaker) : speakerNotFound()
    }
    if (req.method === 'DELETE') {
      const deleted = await db
        .delete(speakers)
        .where(match)
        .returning({ _id: speakers._id })
      if (!deleted.length) return speakerNotFound()
      return NextResponse.json({ success: true, deletedCount: deleted.length })
    }
    const { name, villagerIds, isArchived } = await req.json()
    const fields = {
      name,
      villagerIds,
      isArchived,
      lastUpdatedBy: userId,
      updatedAt: new Date(),
    }
    const [updatedSpeaker] = id
      ? await db.update(speakers).set(fields).where(match).returning()
      : await db
          .insert(speakers)
          .values({ ...fields, parentId: userId })
          .returning()
    if (!updatedSpeaker) return speakerNotFound()
    return NextResponse.json({ success: true, updatedCount: 1, updatedSpeaker })
  } catch {
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    )
  }
}

export {
  speakerRequest as GET,
  speakerRequest as POST,
  speakerRequest as DELETE,
}
