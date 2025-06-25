
'use server';
/**
 * @fileOverview An AI agent that orchestrates the entire video generation process.
 *
 * - generateVideo - The main orchestration function.
 */

import {ai} from '@/ai/genkit';
import Creatomate from 'creatomate';

import {generateEducationalScript} from './generate-educational-script';
import {generateSceneImage} from './generate-scene-image-flow';
import {generateVoiceOver} from './generate-voice-over-flow';
import {
  GenerateEducationalScriptInputSchema,
  GenerateVideoOutputSchema,
  type GenerateVideoInput,
  type GenerateVideoOutput,
  type Scene,
} from '@/ai/schemas';

interface SceneWithImageUrl extends Scene {
  imageUrl?: string;
}

const TITLE_CARD_DURATION_SECONDS = 7;

export async function generateVideo(
  input: GenerateVideoInput
): Promise<GenerateVideoOutput> {
  return generateVideoFlow(input);
}

const generateVideoFlow = ai.defineFlow(
  {
    name: 'generateVideoFlow',
    inputSchema: GenerateEducationalScriptInputSchema,
    outputSchema: GenerateVideoOutputSchema,
  },
  async (input) => {
    // Step 0: Initialize Creatomate Client
    const apiKey = process.env.CREATOMATE_API_KEY;
    if (!apiKey) {
      throw new Error('CREATOMATE_API_KEY is not set in the environment variables.');
    }
    const client = new Creatomate.Client(apiKey);
    
    // Step 1: Generate Script
    console.log('Generating script...');
    const scriptResult = await generateEducationalScript(input);
    if (!scriptResult || !scriptResult.scenes || scriptResult.scenes.length === 0) {
      throw new Error('Script generation failed or produced no scenes.');
    }

    // Step 2: Generate Images
    console.log(`Generating ${scriptResult.scenes.length} scene images...`);
    const scenesWithImageUris: SceneWithImageUrl[] = await Promise.all(
      scriptResult.scenes.map(async (scene) => {
        try {
          const imageResult = await generateSceneImage({ imagePrompt: scene.imagePrompt });
          // Use the generated data URI directly instead of uploading
          return { ...scene, imageUrl: imageResult.imageDataUri };
        } catch (e) {
          const errorMessage = e instanceof Error ? e.message : JSON.stringify(e);
          console.error(`Failed to generate image for scene ${scene.sceneNumber}. Error: ${errorMessage}`);
          // Use a placeholder URL on failure
          return { ...scene, imageUrl: 'https://placehold.co/1080x1920.png' };
        }
      })
    );

    // Step 3: Generate Audio
    console.log('Generating voice-over...');
    const allDialogueLines = scenesWithImageUris.flatMap(scene => scene.dialogueAndNarratorLines);
    if (allDialogueLines.length === 0) {
      throw new Error('Cannot generate a video without any dialogue or narration.');
    }
    const voiceResult = await generateVoiceOver({
      dialogueLines: allDialogueLines,
      languageCode: input.languageCode,
    });
    
    // Use the generated audio data URI directly
    const audioUrl = voiceResult.audioDataUri;


    // Step 4: Assemble and Render Video with Creatomate using data URIs
    console.log('Assembling and rendering video with asset data URIs...');
    
    const finalDuration = TITLE_CARD_DURATION_SECONDS + scenesWithImageUris.reduce((total, scene) => {
        const duration = typeof scene.durationInSeconds === 'number' && scene.durationInSeconds > 0 ? scene.durationInSeconds : 5;
        return total + duration;
    }, 0);

    const elements: (Creatomate.Image | Creatomate.Audio | Creatomate.Text | Creatomate.Rectangle)[] = [
      new Creatomate.Audio({
        source: audioUrl,
        duration: finalDuration,
      }),
    ];

    let currentTime = TITLE_CARD_DURATION_SECONDS;
    scenesWithImageUris.forEach((scene) => {
        const duration = typeof scene.durationInSeconds === 'number' && scene.durationInSeconds > 0 ? scene.durationInSeconds : 5;
        elements.push(new Creatomate.Image({
            track: 1,
            time: currentTime,
            duration: duration,
            source: scene.imageUrl || 'https://placehold.co/1080x1920.png',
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

    elements.push(new Creatomate.Image({
        track: 2,
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        source: scenesWithImageUris[0]?.imageUrl || 'https://placehold.co/1080x1920.png',
    }));
    
    elements.push(new Creatomate.Rectangle({
        track: 3,
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        width: '100%',
        height: '100%',
        fillColor: 'rgba(0,0,0,0.6)',
    }));

    elements.push(new Creatomate.Text({
        track: 4,
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        text: scriptResult.storyTitle || "My Awesome Video",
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
    
    const source = new Creatomate.Source({
      outputFormat: 'mp4',
      width: 1080,
      height: 1920,
      duration: finalDuration,
      elements: elements,
    });

    try {
        const renders = await client.render({ source });
        return {
          renderId: renders[0].id,
          message: 'Video rendering started successfully.',
        };
    } catch (error) {
        console.error("Error calling Creatomate render API:", JSON.stringify(error, null, 2));
        let errorMessage = "An unknown error occurred during video rendering.";
        if (error instanceof Error) {
            errorMessage = error.message;
        } else if (typeof error === 'object' && error !== null) {
            const errObj = error as any;
             if (Array.isArray(errObj) && errObj[0]?.message) {
                errorMessage = errObj[0].message;
            } else {
                errorMessage = errObj.message || errObj.hint || JSON.stringify(errObj);
            }
        }
        throw new Error(`Video rendering failed: ${errorMessage}`);
    }
  }
);
