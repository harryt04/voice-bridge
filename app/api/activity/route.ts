import { NextRequest } from 'next/server'
import { handleDatabaseOperation } from '@/lib/cards'

export async function GET(req: NextRequest) {
  return handleDatabaseOperation(req, 'activities', 'GET')
}

export async function POST(req: NextRequest) {
  return handleDatabaseOperation(req, 'activities', 'POST')
}

export async function DELETE(req: NextRequest) {
  return handleDatabaseOperation(req, 'activities', 'DELETE')
}
