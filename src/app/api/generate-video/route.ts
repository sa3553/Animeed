/**
 * @fileOverview This API route is deprecated.
 * The video generation logic has been replaced with a client-side story player
 * to improve reliability and remove external dependencies.
 */
import { NextResponse } from 'next/server';

export async function POST() {
    return NextResponse.json(
        { message: 'This API route is deprecated and no longer in use.' },
        { status: 410 } // 410 Gone
    );
}
