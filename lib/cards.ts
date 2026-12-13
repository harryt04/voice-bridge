import { and, eq } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { cards, type CardKind } from '@/lib/db/schema'
import { speakerAuthCheck } from '@/lib/speakers'

// Vocabulary clients use both "word" and the generic card field "name".
function toCard({ kind, ...card }: typeof cards.$inferSelect) {
  return kind === 'vocabWords' ? { ...card, word: card.name } : card
}

/** The route chooses the card kind. An update cannot move a card to another speaker. */
export async function handleDatabaseOperation(
  req: NextRequest,
  kind: CardKind,
  operation: 'GET' | 'POST' | 'DELETE',
) {
  const session = await auth.api.getSession({ headers: req.headers })
  if (!session)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = req.nextUrl.searchParams.get('id')
  if (!id && operation !== 'POST')
    return NextResponse.json({ error: 'Missing ID' }, { status: 400 })
  try {
    const match = and(eq(cards.kind, kind), eq(cards._id, id ?? ''))
    const [item] = id ? await db.select().from(cards).where(match) : []
    if (!item && operation !== 'POST')
      return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    const body = operation === 'POST' ? await req.json() : null
    const speakerId = item?.speakerId ?? body?.speakerId
    const denied = await speakerAuthCheck(req, speakerId)
    if (denied) return denied
    if (operation === 'GET') return NextResponse.json(toCard(item))
    if (operation === 'DELETE') {
      const result = await db
        .delete(cards)
        .where(match)
        .returning({ _id: cards._id })
      return NextResponse.json({ success: true, deletedCount: result.length })
    }
    const name = body.name ?? (kind === 'vocabWords' ? body.word : undefined)
    const { description, imageUrl, imageBase64, address, dictationUrl } = body
    const values = {
      name,
      description,
      imageUrl,
      imageBase64,
      address,
      dictationUrl,
      lastUpdatedBy: session.user.id,
      updatedAt: new Date(),
    }
    const [saved] = item
      ? await db.update(cards).set(values).where(match).returning()
      : await db
          .insert(cards)
          .values({ ...values, kind, speakerId })
          .returning()
    if (kind === 'places')
      return NextResponse.json({
        success: true,
        updatedCount: 1,
        updatedPlace: toCard(saved),
      })
    return NextResponse.json({
      success: true,
      modifiedCount: item ? 1 : undefined,
      updatedItem: toCard(saved),
    })
  } catch {
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    )
  }
}

export async function listCards(req: NextRequest, kind: CardKind) {
  const session = await auth.api.getSession({ headers: req.headers })
  if (!session)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const speakerId = req.nextUrl.searchParams.get('speakerId')
  if (!speakerId)
    return NextResponse.json({ error: 'Missing speakerId' }, { status: 400 })
  try {
    const denied = await speakerAuthCheck(req, speakerId)
    if (denied) return denied
    const items = await db
      .select()
      .from(cards)
      .where(and(eq(cards.speakerId, speakerId), eq(cards.kind, kind)))
      .orderBy(cards.createdAt)
    return NextResponse.json(items.map(toCard))
  } catch {
    return NextResponse.json(
      { error: 'Internal Server Error' },
      { status: 500 },
    )
  }
}
