import { eq } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { speakers } from '@/lib/db/schema'
import { auth } from '@/lib/auth'

export function isValidId(id: string): boolean {
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id)
}

/**
 * Authorization check for AAC mutation operations (POST, PUT, DELETE).
 * Verifies that the authenticated user is the parent of the speaker being modified.
 *
 * @param req - The incoming request object
 * @param speakerId - The ID of the speaker being modified
 * @returns Object with userId if authorized, or NextResponse error if not authorized
 *
 * Checks:
 * - Session exists (401 if missing)
 * - Speaker exists (404 if not found)
 * - User is the parent of the speaker (403 if not authorized)
 *
 * Addresses G22 IDOR prevention: Always verify speaker ownership before allowing mutations.
 */
export async function aacMutationAuthCheck(
  req: NextRequest,
  speakerId: string,
): Promise<{ userId: string } | NextResponse> {
  // Check session exists
  const session = await auth.api.getSession({ headers: req.headers })
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Validate ID format before querying
  if (!isValidId(speakerId)) {
    return NextResponse.json(
      { error: 'Invalid speaker ID format' },
      { status: 400 },
    )
  }

  // Check speaker exists
  const [speaker] = await db
    .select({ parentId: speakers.parentId })
    .from(speakers)
    .where(eq(speakers._id, speakerId))

  if (!speaker) {
    return NextResponse.json({ error: 'Speaker not found' }, { status: 404 })
  }

  // Check user is parent (caregiver) of the speaker
  if (speaker.parentId !== session.user.id) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  }

  return { userId: session.user.id }
}
