import { NextResponse, type NextRequest } from 'next/server';

// This API route is no longer in use as video rendering has been moved
// to a client-side player for better reliability and performance.

export async function GET(
  request: NextRequest,
  { params }: { params: { renderId: string } }
) {
  return NextResponse.json({ message: 'This endpoint is no longer in use.' }, { status: 404 });
}
