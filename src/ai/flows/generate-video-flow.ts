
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

    // Step 3: Generate Audio (with fallback to subtitles)
    console.log('Attempting to generate voice-over...');
    const allDialogueLines = scenesWithImageUris.flatMap(scene => scene.dialogueAndNarratorLines);
    
    let audioUrl: string | null = null;
    let useSubtitles = false;

    if (allDialogueLines.length > 0) {
        try {
            const voiceResult = await generateVoiceOver({
                dialogueLines: allDialogueLines,
                languageCode: input.languageCode,
            });
            audioUrl = voiceResult.audioDataUri;
        } catch (error) {
            if (error instanceof Error && error.message.includes('quota')) {
                console.warn('Voice-over quota exceeded. Falling back to video with subtitles.');
                useSubtitles = true;
            } else {
                // For other errors, re-throw to fail the process
                throw error;
            }
        }
    } else {
        console.log('No dialogue found in script. Video will be generated without audio or subtitles.');
    }

    // Step 4: Assemble and Render Video
    console.log('Assembling and rendering video...');
    
    const sceneDurations = scenesWithImageUris.map(scene => 
        typeof scene.durationInSeconds === 'number' && scene.durationInSeconds > 0 ? scene.durationInSeconds : 5
    );
    const totalSceneDuration = sceneDurations.reduce((total, duration) => total + duration, 0);
    const finalDuration = TITLE_CARD_DURATION_SECONDS + totalSceneDuration;

    const createTransition = (style?: string) => {
      const duration = 1.0; // 1 second for the transition
      if (!style || style === 'None') {
        return undefined;
      }

      switch (style) {
        case 'Fade':
          return new Creatomate.Fade({ duration });
        case 'Wipe Left':
          return new Creatomate.Wipe({ duration, direction: 'left' });
        case 'Wipe Right':
          return new Creatomate.Wipe({ duration, direction: 'right' });
        case 'Circular Crop':
          return new Creatomate.CircularWipe({ duration });
        default:
          return undefined;
      }
    };

    const elements: (Creatomate.Image | Creatomate.Audio | Creatomate.Text | Creatomate.Rectangle)[] = [];

    if (audioUrl && !useSubtitles) {
        elements.push(new Creatomate.Audio({
            source: audioUrl,
            duration: finalDuration,
        }));
    }

    // Add scene images
    let sceneStartTime = TITLE_CARD_DURATION_SECONDS;
    scenesWithImageUris.forEach((scene, sceneIndex) => {
        const duration = sceneDurations[sceneIndex];
        elements.push(new Creatomate.Image({
            track: 1,
            time: sceneStartTime,
            duration: duration,
            source: scene.imageUrl || 'https://placehold.co/1080x1920.png',
            transition: createTransition(input.transitionStyle),
            animations: [
              new Creatomate.Scale({
                startScale: '100%',
                endScale: '110%',
                easing: 'linear',
              }),
            ],
        }));
        sceneStartTime += duration;
    });

    // Add title card elements with a fade out effect
    const titleCardFadeOut = new Creatomate.Fade({
        easing: 'linear',
        duration: 1,
        fadeType: 'out',
        time: 'end-1', // Start the fade out 1 second before the elements end
    });

    elements.push(new Creatomate.Image({
        track: 2,
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        source: scenesWithImageUris[0]?.imageUrl || 'https://placehold.co/1080x1920.png',
        animations: [titleCardFadeOut],
    }));
    elements.push(new Creatomate.Rectangle({
        track: 3,
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        width: '100%',
        height: '100%',
        fillColor: 'rgba(0,0,0,0.6)',
        animations: [titleCardFadeOut],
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
        animations: [titleCardFadeOut],
    }));
    
    // Add subtitles if fallback is active
    if (useSubtitles) {
      console.log('Adding subtitles to video...');
      let sceneStartTimeForSubtitles = TITLE_CARD_DURATION_SECONDS;
      scenesWithImageUris.forEach((scene, sceneIndex) => {
        const sceneDuration = sceneDurations[sceneIndex];
        const validDialogueLines = scene.dialogueAndNarratorLines.filter(d => d.line && d.line.trim() !== '');

        if (validDialogueLines.length > 0) {
          const timePerLine = sceneDuration / validDialogueLines.length;
          validDialogueLines.forEach((dialogue, lineIndex) => {
            const subtitleText = dialogue.characterName === 'Narrator' 
              ? dialogue.line 
              : `${dialogue.characterName}: ${dialogue.line}`;
            
            const lineStartTime = sceneStartTimeForSubtitles + (lineIndex * timePerLine);

            elements.push(new Creatomate.Text({
              track: 5, 
              time: lineStartTime,
              duration: timePerLine,
              text: subtitleText,
              fontFamily: 'Arial', 
              fontWeight: '700', 
              y: '85%',
              x: '50%',
              width: '90%',
              height: '15%',
              xAlignment: '50%',
              yAlignment: '50%',
              fillColor: '#ffffff',
            }));
          });
        }
        sceneStartTimeForSubtitles += sceneDuration;
      });
    }

    if (input.watermarkText && input.watermarkText.trim() !== '') {
        elements.push(new Creatomate.Text({
            track: 6, // High track number to be on top
            time: 0,
            duration: finalDuration,
            text: input.watermarkText,
            fontFamily: 'Poppins',
            fontWeight: '400',
            x: '98%',
            y: '98%',
            width: '90%',
            height: '10%',
            xAlignment: '100%', // right align
            yAlignment: '100%', // bottom align
            fillColor: 'rgba(255, 255, 255, 0.7)',
        }));
    }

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
          message: useSubtitles 
            ? 'TTS quota hit. Rendering video with subtitles instead.' 
            : 'Video rendering started successfully.',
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
