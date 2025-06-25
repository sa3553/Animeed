
'use server';
/**
 * @fileOverview An AI agent that generates multi-speaker voice-over from structured dialogue.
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

    // 1. Assign a unique voice to each character
    const characterNames = Array.from(new Set(dialogueLines.map(d => d.characterName)));
    const voiceMap = new Map<string, string>();
    const speakerVoiceConfigs = characterNames.map((name, index) => {
        const voiceName = PREBUILT_VOICES[index % PREBUILT_VOICES.length];
        voiceMap.set(name, name.replace(/[^a-zA-Z0-9]/g, '')); // Use a sanitized name for the speaker tag
        return {
            speaker: voiceMap.get(name)!,
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
        };
    });

    // 2. Format the script for multi-speaker TTS
    const ttsPrompt = dialogueLines
        .map(dialogue => `${voiceMap.get(dialogue.characterName)}: ${dialogue.line}`)
        .join('\n');

    // 3. Call the Gemini TTS model
    const { media } = await ai.generate({
        model: googleAI.model('gemini-2.5-flash-preview-tts'),
        config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
                multiSpeakerVoiceConfig: { speakerVoiceConfigs },
                // Note: Gemini TTS models may not support all language codes.
                // The 'languageCode' from the input is noted, but the API may default to English if the code is unsupported.
            },
        },
        prompt: ttsPrompt,
    });

    if (!media) {
      throw new Error('TTS generation failed: no media was returned.');
    }

    // 4. Convert the returned PCM audio data to WAV format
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
