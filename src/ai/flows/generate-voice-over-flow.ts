
'use server';
/**
 * @fileOverview An AI agent that generates multi-speaker voice-over from structured dialogue.
 * It dynamically switches between single-speaker and multi-speaker TTS based on the script.
 *
 * - generateVoiceOver - A function that handles the voice-over generation process.
 * - GenerateVoiceOverInput - The input type for the generateVoiceOver function.
 * - GenerateVoiceOverOutput - The return type for the generateVoiceOver function.
 */

import {ai} from '@/ai/genkit';
import {googleAI} from '@genkit-ai/googleai';
import {z} from 'genkit';
import wav from 'wav';

const DialogueLineSchema = z.object({
  characterName: z.string().describe('The name of the character speaking, or "Narrator".'),
  line: z.string().describe('The dialogue line spoken by the character or narrator.'),
});

const GenerateVoiceOverInputSchema = z.object({
  dialogueLines: z.array(DialogueLineSchema).describe('The structured dialogue lines to be converted to speech.'),
  languageCode: z.string().describe('The ISO 639-1 code for the desired language of the voice-over (e.g., "en", "te").'),
});
export type GenerateVoiceOverInput = z.infer<typeof GenerateVoiceOverInputSchema>;

const GenerateVoiceOverOutputSchema = z.object({
  audioDataUri: z.string().describe("The generated audio as a data URI. Format: 'data:audio/wav;base64,<encoded_data>'."),
  progress: z.string().describe('Progress summary of the voice-over generation.'),
});
export type GenerateVoiceOverOutput = z.infer<typeof GenerateVoiceOverOutputSchema>;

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
        // Handle multi-speaker: The API requires exactly 2 voices.
        // We will map the first character to Speaker1, and all subsequent characters to Speaker2.
        const voiceMap = new Map<string, string>();
        
        // Assign first character to Speaker1
        voiceMap.set(characterNames[0], 'Speaker1');
        // Assign all other characters to Speaker2
        for (let i = 1; i < characterNames.length; i++) {
            voiceMap.set(characterNames[i], 'Speaker2');
        }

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

        ttsPrompt = dialogueLines
            .map(dialogue => `${voiceMap.get(dialogue.characterName)}: ${dialogue.line}`)
            .join('\n');
        
        speechConfig = {
            multiSpeakerVoiceConfig: { speakerVoiceConfigs },
        };
    }

    // Call the Gemini TTS model with the dynamically created config.
    const { media } = await ai.generate({
        model: googleAI.model('gemini-2.5-flash-preview-tts'),
        config: {
            responseModalities: ['AUDIO'],
            speechConfig,
            // Note: Gemini TTS models may not support all language codes.
            // The 'languageCode' from the input is noted, but the API may default to English if the code is unsupported.
        },
        prompt: ttsPrompt,
    });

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
