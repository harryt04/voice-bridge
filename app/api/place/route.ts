import { NextRequest } from 'next/server'
import { handleDatabaseOperation } from '@/lib/cards'

export async function GET(req: NextRequest) {
  return handleDatabaseOperation(req, 'places', 'GET')
}

export async function POST(req: NextRequest) {
  return handleDatabaseOperation(req, 'places', 'POST')
}

export async function DELETE(req: NextRequest) {
  return handleDatabaseOperation(req, 'places', 'DELETE')
}
