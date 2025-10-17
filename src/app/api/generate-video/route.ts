
import { NextResponse, type NextRequest } from 'next/server';

const SCENE_DURATION_SECONDS = 5;

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.CREATOMATE_API_KEY;
    if (!apiKey) {
      throw new Error('CREATOMATE_API_KEY is not set in the environment variables. Please add it to your .env file.');
    }

    const body = await request.json();
    const { scenes, audioDataUri, storyTitle } = body;

    if (!scenes || !Array.isArray(scenes) || scenes.length === 0 || !audioDataUri) {
      return NextResponse.json({ message: 'Missing required data: scenes and audioDataUri are required.' }, { status: 400 });
    }
    
    const titleCardBackgroundImage = scenes[0].imageDataUri;
    const totalDuration = (scenes.length + 1) * SCENE_DURATION_SECONDS;

    const source = {
      output_format: 'mp4',
      width: 1080,
      height: 1920,
      duration: totalDuration,
      elements: [
        {
          type: 'audio',
          source: audioDataUri,
          duration: totalDuration,
        },
        {
            type: 'composition',
            time: 0,
            duration: SCENE_DURATION_SECONDS,
            elements: [
                {
                    type: 'image',
                    source: titleCardBackgroundImage,
                    animations: [{ type: 'blur', blur: '10px' }],
                },
                {
                    type: 'rectangle',
                    width: '100%',
                    height: '100%',
                    fill_color: 'rgba(0,0,0,0.5)',
                },
                {
                    type: 'text',
                    text: storyTitle,
                    font_family: 'Poppins',
                    font_weight: '700',
                    y: '50%',
                    width: '90%',
                    x: '50%',
                    height: '80%',
                    x_alignment: '50%',
                    y_alignment: '50%',
                    fill_color: '#ffffff',
                },
            ]
        },
        ...scenes.map((scene, index) => ({
          type: 'image',
          track: 1,
          time: (index + 1) * SCENE_DURATION_SECONDS,
          duration: SCENE_DURATION_SECONDS,
          source: scene.imageDataUri,
          animations: [
            {
              type: 'scale',
              start_scale: '100%',
              end_scale: '110%',
              easing: 'linear',
            },
          ],
        })),
        ...scenes.flatMap((scene, index) => {
            const dialogueText = scene.dialogueAndNarratorLines.map((line: { line: string }) => line.line).join(' ');
            if (!dialogueText) return [];

            return [{
                type: 'text',
                track: 2,
                time: (index + 1) * SCENE_DURATION_SECONDS,
                duration: SCENE_DURATION_SECONDS,
                x: '50%',
                y: '85%',
                width: '90%',
                height: '20%',
                fill_color: '#ffffff',
                background_color: 'rgba(0,0,0,0.5)',
                text: dialogueText,
                font_family: 'Poppins',
                font_weight: '500',
                animations: [
                    {
                        type: 'fade-in',
                        duration: 0.5,
                    },
                    {
                        type: 'fade-out',
                        duration: 0.5,
                        time: SCENE_DURATION_SECONDS - 0.5,
                    }
                ]
            }];
        })
      ],
    };

    const response = await fetch('https://api.creatomate.com/v1/renders', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ source }),
    });

    if (!response.ok) {
        const errorBody = await response.json();
        console.error("Creatomate API Error:", errorBody);
        throw new Error(`Creatomate API failed with status ${response.status}: ${errorBody.message || 'Unknown error'}`);
    }

    const renders = await response.json();
    const renderId = renders[0].id;

    console.log(`Started video render with ID: ${renderId}`);
    
    return NextResponse.json({ renderId, message: 'Video rendering started successfully.' });

  } catch (error) {
    console.error("Error in /api/generate-video:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return NextResponse.json({ message: `Failed to process video: ${errorMessage}` }, { status: 500 });
  }
}
