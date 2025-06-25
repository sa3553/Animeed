
'use server';
/**
 * @fileOverview An AI agent that generates multi-speaker voice-over from structured dialogue.
 *
 * - generateVoiceOver - A function that handles the voice-over generation process.
 */

import {ai} from '@/ai/genkit';
import {googleAI} from '@genkit-ai/googleai';
import wav from 'wav';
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

const PREBUILT_VOICES = ['Algenib', 'Achernar', 'Antares', 'Arcturus', 'Canopus', 'Capella', 'Deneb', 'Fomalhaut', 'Pollux', 'Regulus'];

async function toWav( pcmData: Buffer, channels = 1, rate = 24000, sampleWidth = 2 ): Promise<string> {
  return new Promise((resolve, reject) => {
    const writer = new wav.Writer({
      channels,
      sampleRate: rate,
      bitDepth: sampleWidth * 8,
    });

    const bufs: Buffer[] = [];
    writer.on('error', reject);
    writer.on('data', (d) => {
      bufs.push(d);
    });
    writer.on('end', () => {
      resolve(Buffer.concat(bufs).toString('base64'));
    });

    writer.write(pcmData);
    writer.end();
  });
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

    const characterNames = Array.from(new Set(dialogueLines.map(d => d.characterName)));
    let ttsPrompt: string;
    // Using 'any' to accommodate both single and multi-speaker config structures
    let speechConfig: any; 

    if (characterNames.length <= 1) {
        // Handle single speaker: Use a simpler config and prompt format.
        ttsPrompt = dialogueLines.map(dialogue => dialogue.line).join('\n');
        speechConfig = {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: PREBUILT_VOICES[0] } },
        };
    } else {
        // Handle multi-speaker: The API requires exactly 2 voices for this mode.
        // We map the first character to Speaker1, second to Speaker2, and alternate for any additional characters.
        const voiceMap = new Map<string, string>();
        
        const speakerVoiceConfigs = [
            {
                speaker: 'Speaker1',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: PREBUILT_VOICES[0] } },
            },
            {
                speaker: 'Speaker2',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: PREBUILT_VOICES[1] } },
            }
        ];

        // Map each unique character name to either Speaker1 or Speaker2.
        characterNames.forEach((name, index) => {
            const speakerTag = `Speaker${(index % 2) + 1}`; // e.g. index 0 -> Speaker1, index 1 -> Speaker2, index 2 -> Speaker1
            voiceMap.set(name, speakerTag);
        });

        ttsPrompt = dialogueLines
            .map(dialogue => {
                const speakerTag = voiceMap.get(dialogue.characterName);
                if (!speakerTag) {
                    console.warn(`Could not find speaker tag for character: ${dialogue.characterName}. Defaulting to Speaker1.`);
                    return `Speaker1: ${dialogue.line}`;
                }
                return `${speakerTag}: ${dialogue.line}`;
            })
            .join('\n');
        
        speechConfig = {
            multiSpeakerVoiceConfig: { speakerVoiceConfigs },
        };
    }

    // Call the Gemini TTS model with the dynamically created config.
    let media;
    try {
        const result = await ai.generate({
            model: googleAI.model('gemini-2.5-flash-preview-tts'),
            config: {
                responseModalities: ['AUDIO'],
                speechConfig,
                // Note: Gemini TTS models may not support all language codes.
                // The 'languageCode' from the input is noted, but the API may default to English if the code is unsupported.
            },
            prompt: ttsPrompt,
        });
        media = result.media;
    } catch (error) {
        if (error instanceof Error && (error.message.includes('429') || error.message.includes('Too Many Requests') || error.message.includes('quota'))) {
            throw new Error('Text-to-Speech quota exceeded. You may have hit the free tier daily limit. Please check your API plan and billing details with the cloud provider.');
        }
        // Re-throw other types of errors
        console.error("Error during TTS generation:", error);
        throw new Error('An unexpected error occurred during voice-over generation.');
    }

    if (!media) {
      throw new Error('TTS generation failed: no media was returned.');
    }

    // Convert the returned PCM audio data to WAV format
    const audioBuffer = Buffer.from(
      media.url.substring(media.url.indexOf(',') + 1),
      'base64'
    );
    const wavBase64 = await toWav(audioBuffer);

    return {
      audioDataUri: `data:audio/wav;base64,${wavBase64}`,
      progress: `Voice-over for language '${languageCode}' generated successfully.`,
    };
  }
);
