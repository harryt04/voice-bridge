import { eq, sql } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { phrases } from '@/lib/db/schema'
import { speakerAuthCheck } from '@/lib/speakers'
import { auth } from '@/lib/auth'
import { isValidId } from '@/lib/aac/aac-auth'

/**
 * GET /api/aac/phrases?speakerId=<speakerId>
 * List all phrases for a speaker, sorted by sortOrder then createdAt.
 * Auth: speakerAuthCheck (parent and villagers can read)
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: req.headers })
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const speakerId = new URL(req.url).searchParams.get('speakerId')
    if (!speakerId) {
      return NextResponse.json(
        { error: 'Missing speakerId parameter' },
        { status: 400 },
      )
    }

    if (!isValidId(speakerId)) {
      return NextResponse.json(
        { error: 'Invalid speakerId format' },
        { status: 400 },
      )
    }

    // Authorization check using speakerAuthCheck
    const authCheckResult = await speakerAuthCheck(req, speakerId)
    if (authCheckResult instanceof NextResponse) {
      return authCheckResult
    }

    const rows = await db
      .select()
      .from(phrases)
      .where(eq(phrases.speakerId, speakerId))
      .orderBy(sql`${phrases.sortOrder} asc nulls first`, phrases.createdAt)
    return NextResponse.json(rows)
  } catch {
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    )
  }
}
