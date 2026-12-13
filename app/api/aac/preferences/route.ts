import { eq } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { preferences } from '@/lib/db/schema'
import { speakerAuthCheck } from '@/lib/speakers'
import { auth } from '@/lib/auth'
import { AacPreferencesInputSchema } from '@/lib/aac/aac-validators'
import { isValidId, aacMutationAuthCheck } from '@/lib/aac/aac-auth'
import { getDefaultPreferences } from '@/lib/aac/default-preferences'

/**
 * GET /api/aac/preferences?speakerId=<speakerId>
 * Fetch preferences for a speaker.
 * Auth: speakerAuthCheck (parent and villagers can read)
 * Returns: AacUserPreferences or DEFAULT_PREFERENCES if no custom prefs exist (not 404)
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

    const [prefs] = await db
      .select()
      .from(preferences)
      .where(eq(preferences.speakerId, speakerId))

    // Return default preferences if no custom prefs exist (not 404)
    if (!prefs) {
      return NextResponse.json(getDefaultPreferences(speakerId), {
        status: 200,
      })
    }

    return NextResponse.json(prefs, { status: 200 })
  } catch {
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    )
  }
}

/**
 * POST /api/aac/preferences
 * Upsert preferences for a speaker.
 * Auth: aacMutationAuthCheck (caregiver only)
 * Body: AacUserPreferencesInput
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    // Validate input against schema
    const validationResult = AacPreferencesInputSchema.safeParse(body)
    if (!validationResult.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: validationResult.error.issues },
        { status: 400 },
      )
    }

    const input = validationResult.data
    const speakerId = input.speakerId

    // Authorization check (caregiver only)
    const authResult = await aacMutationAuthCheck(req, speakerId)
    if (authResult instanceof NextResponse) {
      return authResult
    }

    const now = new Date()
    const updates = {
      ...input,
      updatedAt: now,
    }

    const [result] = await db
      .insert(preferences)
      .values(updates)
      .onConflictDoUpdate({ target: preferences.speakerId, set: updates })
      .returning()
    return NextResponse.json(result)
  } catch {
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    )
  }
}
