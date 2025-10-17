
'use server';
/**
 * @fileOverview An AI agent that generates voice-over from structured dialogue using Gemini TTS.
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
// 'wav' does not ship types; import with require to avoid type issues
// eslint-disable-next-line @typescript-eslint/no-var-requires
const wav = require('wav');

// Helper function to convert raw PCM audio data to WAV format
async function toWav(
  pcmData: Buffer,
  channels = 1,
  rate = 24000,
  sampleWidth = 2
): Promise<string> {
  return new Promise((resolve, reject) => {
    const writer = new wav.Writer({
      channels,
      sampleRate: rate,
      bitDepth: sampleWidth * 8,
    });

    const bufs: Buffer[] = [];
    writer.on('error', reject);
    writer.on('data', function (d: Buffer) {
      bufs.push(d);
    });
    writer.on('end', function () {
      resolve(Buffer.concat(bufs).toString('base64'));
    });

    writer.write(pcmData);
    writer.end();
  });
}

const PREBUILT_VOICES = [
    'Algenib', 'Achernar', 'Enif', 'Canopus', 'Spica', 'Antares', 
    'Procyon', 'Sirius', 'Arcturus', 'Capella', 'Rigel', 'Vega'
];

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
    
    const uniqueCharacters = [...new Set(dialogueLines.map(d => d.characterName))];
    let ttsPrompt: string;
    let speechConfig: any; // Using 'any' for flexibility between single/multi speaker config

    if (uniqueCharacters.length <= 1) {
        // Single speaker mode
        ttsPrompt = dialogueLines.map(d => d.line).join('\n');
        speechConfig = {
            voiceConfig: {
                prebuiltVoiceConfig: { voiceName: PREBUILT_VOICES[0] },
            },
        };
    } else {
        // Multi-speaker mode (for 2 or more unique characters)
        // Map original character names to "Speaker1" and "Speaker2" to satisfy the API constraint.
        const characterToSpeakerMap = new Map<string, string>();
        uniqueCharacters.forEach((char, index) => {
            characterToSpeakerMap.set(char, `Speaker${(index % 2) + 1}`);
        });

        ttsPrompt = dialogueLines
            .map(d => `${characterToSpeakerMap.get(d.characterName)}: ${d.line}`)
            .join('\n');

        speechConfig = {
            multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                    {
                        speaker: 'Speaker1',
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: PREBUILT_VOICES[0] } },
                    },
                    {
                        speaker: 'Speaker2',
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: PREBUILT_VOICES[1] } },
                    },
                ]
            },
        };
    }

    try {
        const { media } = await ai.generate({
            model: 'googleai/gemini-2.5-flash-preview-tts',
            config: {
                responseModalities: ['AUDIO'],
                speechConfig: speechConfig,
                // Note: Gemini TTS currently has primary support for English ('en-US').
                // The languageCode parameter from the input may not be fully supported.
            },
            prompt: ttsPrompt,
        });

        if (!media || !media.url) {
            throw new Error("Gemini TTS did not return any media.");
        }

        // The returned media URL is a data URI with base64 encoded raw PCM audio
        // e.g., data:audio/pcm;rate=24000;channels=1;encoding=linear16,BASE64_DATA
        const audioBuffer = Buffer.from(
            media.url.substring(media.url.indexOf(',') + 1),
            'base64'
        );
        
        const wavBase64 = await toWav(audioBuffer);

        return {
            audioDataUri: `data:audio/wav;base64,${wavBase64}`,
            progress: `Voice-over generated successfully using Gemini TTS.`,
        };

    } catch (error) {
        console.error("Error during Gemini TTS generation:", error);
        if (error instanceof Error) {
            // Re-throw specific errors to be handled by the calling flow (e.g., quota errors)
            throw new Error(`Failed to generate voice-over with Gemini TTS: ${error.message}`);
        }
        throw new Error('An unexpected error occurred during Gemini TTS voice-over generation.');
    }
  }
);
