import { and, arrayContains, eq, or } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { speakers } from '@/lib/db/schema'

export function speakerAccess(userId: string) {
  return or(
    eq(speakers.parentId, userId),
    arrayContains(speakers.villagerIds, [userId]),
  )
}

export function speakerNotFound() {
  return NextResponse.json(
    { error: 'Speaker not found or unauthorized' },
    { status: 404 },
  )
}

export async function speakerAuthCheck(req: NextRequest, speakerId: string) {
  const session = await auth.api.getSession({ headers: req.headers })
  if (!session || !speakerId) return speakerNotFound()
  const [speaker] = await db
    .select({ _id: speakers._id })
    .from(speakers)
    .where(and(eq(speakers._id, speakerId), speakerAccess(session.user.id)))
  if (!speaker) return speakerNotFound()
}
