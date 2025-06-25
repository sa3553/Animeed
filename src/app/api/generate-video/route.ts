
import { NextResponse, type NextRequest } from 'next/server';
import Creatomate from 'creatomate';

const TITLE_CARD_DURATION_SECONDS = 7;

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.CREATOMATE_API_KEY;
    if (!apiKey) {
      throw new Error('CREATOMATE_API_KEY is not set in the environment variables.');
    }

    const body = await request.json();
    const { scenes, audioDataUri, storyTitle } = body;

    if (!scenes || !Array.isArray(scenes) || scenes.length === 0 || !audioDataUri) {
      return NextResponse.json({ message: 'Missing required data: scenes and audioDataUri are required.' }, { status: 400 });
    }

    const client = new Creatomate.Client(apiKey);

    const scenesDuration = scenes.reduce((total, scene) => total + (scene.durationInSeconds || 0), 0);
    if (scenesDuration < 1) {
      throw new Error('The AI did not provide valid scene durations for the video.');
    }
    
    const elements: (Creatomate.Image | Creatomate.Audio | Creatomate.Text | Creatomate.Rectangle)[] = [
      // Full audio track, its duration will be stretched to the final video duration.
      new Creatomate.Audio({
        source: audioDataUri,
      }),
    ];

    let currentTime = TITLE_CARD_DURATION_SECONDS;
    scenes.forEach((scene) => {
        // Ensure duration is a valid number, default to 5 seconds if not.
        const duration = typeof scene.durationInSeconds === 'number' && scene.durationInSeconds > 0 ? scene.durationInSeconds : 5;
      
        elements.push(new Creatomate.Image({
            track: 1, // Base image track for all main scenes
            time: currentTime,
            duration: duration,
            source: scene.imageDataUri || 'https://placehold.co/1080x1920.png?text=Missing+Image',
            animations: [
              new Creatomate.Scale({
                startScale: '100%',
                endScale: '110%',
                easing: 'linear',
              }),
            ],
        }));
        currentTime += duration;
    });

    // Add Title Card elements on top tracks (higher track number = more on top)
    elements.push(new Creatomate.Image({
        track: 2, // Above main scenes
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        source: scenes[0]?.imageDataUri || 'https://placehold.co/1080x1920.png?text=Title+Background',
    }));
    
    elements.push(new Creatomate.Rectangle({
        track: 3, // Above title background
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        width: '100%',
        height: '100%',
        fillColor: 'rgba(0,0,0,0.6)',
    }));

    elements.push(new Creatomate.Text({
        track: 4, // On the very top
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        text: storyTitle || "My Awesome Video",
        fontFamily: 'Poppins',
        fontWeight: '700',
        y: '50%',
        width: '90%',
        x: '50%',
        height: '80%',
        xAlignment: '50%',
        yAlignment: '50%',
        fillColor: '#ffffff',
    }));
    
    // Recalculate duration based on the actual durations used, for safety.
    const finalDuration = TITLE_CARD_DURATION_SECONDS + scenes.reduce((total, scene) => {
        const duration = typeof scene.durationInSeconds === 'number' && scene.durationInSeconds > 0 ? scene.durationInSeconds : 5;
        return total + duration;
    }, 0);

    const source = new Creatomate.Source({
      outputFormat: 'mp4',
      width: 1080,
      height: 1920,
      duration: finalDuration,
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
