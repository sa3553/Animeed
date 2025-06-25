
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
        // Handle multi-speaker: Dynamically assign a unique voice and speaker tag to each character.
        const voiceMap = new Map<string, string>();
        const speakerVoiceConfigs = characterNames.slice(0, PREBUILT_VOICES.length).map((name, index) => {
            const speakerTag = `Speaker${index + 1}`;
            voiceMap.set(name, speakerTag);
            return {
                speaker: speakerTag,
                voiceConfig: { prebuiltVoiceConfig: { voiceName: PREBUILT_VOICES[index] } },
            };
        });

        // If there are more characters than voices, map remaining characters to the last voice.
        if (characterNames.length > PREBUILT_VOICES.length) {
            const lastSpeakerTag = `Speaker${PREBUILT_VOICES.length}`;
            for (let i = PREBUILT_VOICES.length; i < characterNames.length; i++) {
                voiceMap.set(characterNames[i], lastSpeakerTag);
            }
        }

        ttsPrompt = dialogueLines
            .map(dialogue => {
                const speakerTag = voiceMap.get(dialogue.characterName);
                if (!speakerTag) {
                    // Fallback for safety, though this should not happen with the logic above.
                    console.warn(`Could not find speaker tag for character: ${dialogue.characterName}`);
                    return dialogue.line;
                }
                return `${speakerTag}: ${dialogue.line}`;
            })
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
