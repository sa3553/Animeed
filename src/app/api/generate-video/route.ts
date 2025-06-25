import { NextResponse, type NextRequest } from 'next/server';
import Creatomate from 'creatomate';

// This API route starts the video generation process using Creatomate.
// It creates a video composition from the provided scenes and audio,
// then starts a render and returns the render ID to the frontend.

const TITLE_CARD_DURATION_SECONDS = 7;

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.NEXT_PUBLIC_CREATOMATE_API_KEY;
    if (!apiKey) {
      throw new Error('CREATOMATE_API_KEY is not set in the environment variables.');
    }

    const body = await request.json();
    const { scenes, audioDataUri, storyTitle } = body;

    if (!scenes || !Array.isArray(scenes) || scenes.length === 0 || !audioDataUri) {
      return NextResponse.json({ message: 'Missing required data: scenes and audioDataUri are required.' }, { status: 400 });
    }

    const client = new Creatomate.Client(apiKey);

    // Calculate total duration from the AI-provided scene durations
    const scenesDuration = scenes.reduce((total, scene) => total + (scene.durationInSeconds || 0), 0);
    if (scenesDuration < 1) {
      throw new Error('The AI did not provide valid scene durations for the video.');
    }
    const videoDuration = TITLE_CARD_DURATION_SECONDS + scenesDuration;


    // Build the element list for the video timeline
    const elements: (Creatomate.Image | Creatomate.Audio | Creatomate.Text | Creatomate.Rectangle)[] = [
      // Full audio track, stretched or compressed to match the total calculated duration to ensure sync
      new Creatomate.Audio({
        source: audioDataUri,
        duration: videoDuration,
      }),

      // Title Card: Background Image (Track 1)
      new Creatomate.Image({
        track: 1,
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        source: scenes[0].imageDataUri, // Use first scene image as background
      }),
      // Title Card: Darkening Overlay (Track 2)
      new Creatomate.Rectangle({
        track: 2,
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        width: '100%',
        height: '100%',
        fillColor: 'rgba(0,0,0,0.6)',
      }),
      // Title Card: Text (Track 3)
      new Creatomate.Text({
        track: 3,
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        text: storyTitle,
        fontFamily: 'Poppins',
        fontWeight: '700',
        y: '50%',
        width: '90%',
        x: '50%',
        height: '80%',
        xAlignment: '50%',
        yAlignment: '50%',
        fillColor: '#ffffff',
      }),
    ];

    // Add subsequent scene images to the main image track (Track 1)
    let currentTime = TITLE_CARD_DURATION_SECONDS;
    // We start from the first scene image again for the main content, after the title card.
    scenes.forEach((scene) => {
      elements.push(new Creatomate.Image({
        track: 1,
        time: currentTime,
        duration: scene.durationInSeconds,
        source: scene.imageDataUri,
        // Simple zoom-in animation for engagement
        animations: [
          new Creatomate.Scale({
            startScale: '100%',
            endScale: '110%',
            easing: 'linear',
          }),
        ],
      }));
      currentTime += scene.durationInSeconds;
    });
    
    const source = new Creatomate.Source({
      outputFormat: 'mp4',
      width: 1080,
      height: 1920, // Vertical video format
      duration: videoDuration,
      elements: elements,
    });

    const renders = await client.render({ source });
    const renderId = renders[0].id;

    console.log(`Started video render with ID: ${renderId}`);
    
    return NextResponse.json({ renderId, message: 'Video rendering started successfully.' });

  } catch (error) {
    console.error("Error in /api/generate-video:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return NextResponse.json({ message: `Failed to process video: ${errorMessage}` }, { status: 500 });
  }
}
