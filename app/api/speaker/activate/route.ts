import { and, arrayContains, eq, not, sql } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { speakers } from '@/lib/db/schema'
import { speakerNotFound } from '@/lib/speakers'

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers })
  if (!session)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const { speakerId } = await req.json()
    const userId = session.user.id
    const match = eq(speakers._id, speakerId)
    const updated = await db
      .update(speakers)
      .set({
        villagerIds: sql`array_append(${speakers.villagerIds}, ${userId})`,
      })
      .where(and(match, not(arrayContains(speakers.villagerIds, [userId]))))
      .returning({ _id: speakers._id })
    if (!updated.length) {
      const [existing] = await db
        .select({ _id: speakers._id })
        .from(speakers)
        .where(match)
      if (!existing) return speakerNotFound()
    }
    return NextResponse.json({
      acknowledged: true,
      matchedCount: 1,
      modifiedCount: updated.length,
    })
  } catch {
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    )
  }
}
