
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
  type GenerateVoiceOverOutput,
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
    try {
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

      // Step 2 & 3: Generate Images and Audio in Parallel
      console.log(`Generating ${scriptResult.scenes.length} scene images and voice-over in parallel...`);
      
      const imagePromises = scriptResult.scenes.map(async (scene) => {
        try {
          const imageResult = await generateSceneImage({ imagePrompt: scene.imagePrompt });
          return { ...scene, imageUrl: imageResult.imageDataUri };
        } catch (e) {
          const errorMessage = e instanceof Error ? e.message : JSON.stringify(e);
          console.error(`Failed to generate image for scene ${scene.sceneNumber}. Error: ${errorMessage}`);
          return { ...scene, imageUrl: 'https://placehold.co/1080x1920.png' };
        }
      });

      const allDialogueLines = scriptResult.scenes.flatMap(scene => scene.dialogueAndNarratorLines);
      const voiceOverPromise = (allDialogueLines.length > 0)
        ? generateVoiceOver({
            dialogueLines: allDialogueLines,
            languageCode: input.languageCode,
          }).catch(error => {
            console.warn('Voice-over generation failed. Will attempt to fall back to subtitles.', error);
            return { error: error }; // Return an error object for graceful handling
          })
        : Promise.resolve(null);
      
      const [scenesWithImageUris, voiceOverResult] = await Promise.all([
          Promise.all(imagePromises),
          voiceOverPromise,
      ]);

      let audioUrl: string | null = null;
      let useSubtitles = false;

      if (!voiceOverResult) {
        console.log('No dialogue found in script. Video will be generated without audio or subtitles.');
      } else if (voiceOverResult.error) {
        const error = voiceOverResult.error as Error;
        if (error.message && error.message.includes('quota')) {
            console.warn('Voice-over quota exceeded. Falling back to video with subtitles.');
            useSubtitles = true;
        } else {
            // For other, unexpected errors, re-throw a new, clean error to fail the whole process safely.
            const errorMessage = error instanceof Error ? error.message : 'Voice-over generation failed with an unknown error.';
            throw new Error(errorMessage);
        }
      } else {
        const successfulVoiceResult = voiceOverResult as GenerateVoiceOverOutput;
        audioUrl = successfulVoiceResult.audioDataUri;
      }

      // Step 4: Assemble and Render Video
      console.log('Assembling and rendering video...');
      
      const sceneDurations = scenesWithImageUris.map(scene => 
          typeof scene.durationInSeconds === 'number' && scene.durationInSeconds > 0 ? scene.durationInSeconds : 5
      );
      const totalSceneDuration = sceneDurations.reduce((total, duration) => total + duration, 0);
      const finalDuration = TITLE_CARD_DURATION_SECONDS + totalSceneDuration;

      const elements: (Creatomate.Image | Creatomate.Audio | Creatomate.Text | Creatomate.Composition)[] = [];

      if (audioUrl && !useSubtitles) {
          elements.push(new Creatomate.Audio({
              source: audioUrl,
              duration: finalDuration,
          }));
      }

      // Create a self-contained composition for the title card
      const titleCardComposition = new Creatomate.Composition({
        track: 1, // Place title card on the main track
        time: 0,
        duration: TITLE_CARD_DURATION_SECONDS,
        elements: [
            // Background image for the title card
            new Creatomate.Image({
                source: scenesWithImageUris[0]?.imageUrl || 'https://placehold.co/1080x1920.png',
            }),
            // Darkening overlay
            new Creatomate.Rectangle({
                width: '100%',
                height: '100%',
                fillColor: 'rgba(0,0,0,0.6)',
            }),
            // Title text
            new Creatomate.Text({
                text: scriptResult.storyTitle || "My Awesome Video",
                fontFamily: 'Noto Sans',
                fontWeight: '700',
                y: '50%',
                width: '90%',
                x: '50%',
                height: '80%',
                xAlignment: '50%',
                yAlignment: '50%',
                fillColor: '#ffffff',
            }),
        ],
      });
      elements.push(titleCardComposition);


      // Add scene images, starting after the title card
      let sceneStartTime = TITLE_CARD_DURATION_SECONDS;
      scenesWithImageUris.forEach((scene, sceneIndex) => {
          const duration = sceneDurations[sceneIndex];
          elements.push(new Creatomate.Image({
              track: 1, // Place scenes on the same main track, sequentially after the title
              time: sceneStartTime,
              duration: duration,
              source: scene.imageUrl || 'https://placehold.co/1080x1920.png',
          }));
          sceneStartTime += duration;
      });
      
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
                track: 2, // Subtitles on a higher track to appear over scenes
                time: lineStartTime,
                duration: timePerLine,
                text: subtitleText,
                fontFamily: 'Noto Sans',
                fontWeight: '700', 
                y: '85%',
                x: '50%',
                width: '90%',
                height: '15%',
                xAlignment: '50%',
                yAlignment: '50%',
                fillColor: '#ffffff',
                backgroundColor: 'rgba(0, 0, 0, 0.5)', // Add background for readability
              }));
            });
          }
          sceneStartTimeForSubtitles += sceneDuration;
        });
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
          
          let extractedMessage = "";
          if (error instanceof Error) {
              extractedMessage = error.message;
          } else if (typeof error === 'object' && error !== null) {
              const errObj = error as any;
              if (Array.isArray(errObj) && errObj[0]?.message) {
                  extractedMessage = errObj[0].message;
              } else if (errObj.message) {
                  extractedMessage = errObj.message;
              } else if (errObj.hint) {
                  extractedMessage = errObj.hint;
              }
          }

          let finalMessage = extractedMessage;
          if (!finalMessage || finalMessage.trim() === '{}' || finalMessage.trim() === '') {
              finalMessage = 'The rendering service returned an unspecified error. This can be caused by very long scripts creating too many scenes or assets. Please try generating a shorter video.';
          }
          
          throw new Error(`Video rendering failed: ${finalMessage}`);
      }
    } catch (error) {
        console.error("An error occurred in the generateVideoFlow:", error);

        const errorMessage = error instanceof Error ? error.message : "An unexpected error occurred during video generation.";
        
        // Throw a new, clean error that the Genkit/Next.js framework can safely serialize.
        throw new Error(errorMessage);
    }
  }
);
