
'use server';
/**
 * @fileOverview An AI agent that generates voice-over from structured dialogue using a Coqui TTS server.
 *
 * - generateVoiceOver - A function that handles the voice-over generation process.
 */

import {ai} from '@/ai/genkit';
import {
  GenerateVoiceOverInputSchema,
  GenerateVoiceOverOutputSchema,
  type GenerateVoiceOverInput,
  type GenerateVoiceOverOutput,
} from '@/ai/schemas';

export async function generateVoiceOver(
  input: GenerateVoiceOverInput
): Promise<GenerateVoiceOverOutput> {
  return generateVoiceOverFlow(input);
}

const generateVoiceOverFlow = ai.defineFlow(
  {
    name: 'generateVoiceOverFlow',
    inputSchema: GenerateVoiceOverInputSchema,
    outputSchema: GenerateVoiceOverOutputSchema,
  },
  async ({ dialogueLines, languageCode }) => {
    if (!dialogueLines || dialogueLines.length === 0) {
        throw new Error("No dialogue lines provided for voice-over generation.");
    }

    const coquiTtsServerUrl = process.env.COQUI_TTS_SERVER_URL;
    if (!coquiTtsServerUrl) {
        throw new Error("Coqui TTS server URL is not configured. Please set COQUI_TTS_SERVER_URL in your environment variables.");
    }

    // Coqui TTS basic API doesn't support multi-speaker prompts directly.
    // We will concatenate all dialogue lines into a single text block.
    // This is a simplification from the previous multi-speaker implementation.
    const fullScript = dialogueLines
        .map(d => (d.characterName !== 'Narrator' ? `${d.characterName} says: ${d.line}` : d.line))
        .join('\n');

    try {
        const response = await fetch(`${coquiTtsServerUrl}/api/tts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'audio/wav',
            },
            body: JSON.stringify({
                text: fullScript,
                // Passing language code. The Coqui server must have a model that supports it.
                // You may need to configure speaker_id or model_name depending on your server setup.
                // This example uses a basic configuration.
                language_id: languageCode,
            }),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            throw new Error(`Coqui TTS server returned an error: ${response.status} ${response.statusText} - ${errorBody}`);
        }
        
        const audioBuffer = await response.arrayBuffer();
        const wavBase64 = Buffer.from(audioBuffer).toString('base64');

        return {
            audioDataUri: `data:audio/wav;base64,${wavBase64}`,
            progress: `Voice-over for language '${languageCode}' generated successfully using Coqui TTS.`,
        };

    } catch (error) {
        console.error("Error during Coqui TTS generation:", error);
        if (error instanceof Error) {
            throw new Error(`Failed to generate voice-over with Coqui TTS: ${error.message}`);
        }
        throw new Error('An unexpected error occurred during Coqui TTS voice-over generation.');
    }
  }
);
