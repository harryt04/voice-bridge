import { NextRequest } from 'next/server'
import { listCards } from '@/lib/cards'

export async function GET(req: NextRequest) {
  return listCards(req, 'activities')
}
