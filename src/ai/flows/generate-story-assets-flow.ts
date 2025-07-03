'use server';
/**
 * @fileOverview An AI agent that orchestrates the generation of all assets for a story.
 *
 * - generateStoryAssets - The main orchestration function.
 */

import {ai} from '@/ai/genkit';

import {generateEducationalScript} from './generate-educational-script';
import {generateSceneImage} from './generate-scene-image-flow';
import {generateVoiceOver} from './generate-voice-over-flow';
import {
  GenerateEducationalScriptInputSchema,
  GenerateStoryAssetsOutputSchema,
  type GenerateStoryAssetsInput,
  type GenerateStoryAssetsOutput,
} from '@/ai/schemas';

export async function generateStoryAssets(
  input: GenerateStoryAssetsInput
): Promise<GenerateStoryAssetsOutput> {
  return generateStoryAssetsFlow(input);
}

const generateStoryAssetsFlow = ai.defineFlow(
  {
    name: 'generateStoryAssetsFlow',
    inputSchema: GenerateEducationalScriptInputSchema,
    outputSchema: GenerateStoryAssetsOutputSchema,
  },
  async (input) => {
    try {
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
          // Ensure scene object remains compatible with SceneSchema
          return { ...scene, imageDataUri: imageResult.imageDataUri };
        } catch (e) {
          const errorMessage = e instanceof Error ? e.message : JSON.stringify(e);
          console.error(`Failed to generate image for scene ${scene.sceneNumber}. Error: ${errorMessage}`);
          return { ...scene, imageDataUri: 'https://placehold.co/1080x1920.png' }; // Fallback
        }
      });

      const allDialogueLines = scriptResult.scenes.flatMap(scene => scene.dialogueAndNarratorLines);
      const voiceOverPromise = (allDialogueLines.length > 0)
        ? generateVoiceOver({
            dialogueLines: allDialogueLines,
            languageCode: input.languageCode,
          })
        : Promise.resolve(null);
      
      const scenesWithImageUris = await Promise.all(imagePromises);
      
      let audioDataUri: string | null = null;
      let useSubtitles = false;
      let message = 'Story assets generated successfully.';

      try {
        const voiceOverResult = await voiceOverPromise;
        if(voiceOverResult) {
            audioDataUri = voiceOverResult.audioDataUri;
        }
      } catch (error) {
        console.warn('Voice-over generation failed. Falling back to subtitles.', error);
        useSubtitles = true;
        message = 'Voice-over failed, but you can still view the story with subtitles.';
      }

      // Step 4: Return all generated assets
      console.log('Returning all generated assets to the client.');
      return {
        script: scriptResult,
        scenesWithImages: scenesWithImageUris,
        audioDataUri: audioDataUri,
        useSubtitles: useSubtitles,
        message: message,
      };

    } catch (error) {
        console.error("An error occurred in the generateStoryAssetsFlow:", error);
        const errorMessage = error instanceof Error ? error.message : "An unexpected error occurred during asset generation.";
        throw new Error(errorMessage);
    }
  }
);
