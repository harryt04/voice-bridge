import { NextRequest, NextResponse } from 'next/server'
import { and, eq, sql } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { speakers } from '@/lib/db/schema'
import { speakerAccess } from '@/lib/speakers'

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers })
  try {
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get email directly from session
    const email = session.user.email

    if (email) {
      fetch('https://harryt.dev/api/user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, usesApps: ['voicebridge'] }),
      }).catch(() => {
        // Ignore errors from this call
      })
    }

    const userId = session.user.id
    const visible = await db.transaction(async (tx) => {
      // Serialize first visits so concurrent requests create only one default.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`)
      const rows = await tx
        .select()
        .from(speakers)
        .where(and(speakerAccess(userId), eq(speakers.isArchived, false)))
        .orderBy(speakers.createdAt)
      if (rows.length) return rows
      return tx
        .insert(speakers)
        .values({ name: 'Default', parentId: userId })
        .returning()
    })
    return NextResponse.json(visible)
  } catch {
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    )
  }
}
