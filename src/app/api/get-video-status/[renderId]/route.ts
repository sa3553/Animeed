/**
 * @fileOverview This API route is deprecated.
 * The video generation logic has been moved to an in-app StoryPlayer component
 * to improve reliability and remove external dependencies.
 */
import { NextResponse } from 'next/server';

export async function GET() {
    return NextResponse.json(
        { message: 'This endpoint is deprecated.' },
        { status: 410 }
    );
}
