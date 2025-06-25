
'use server';
/**
 * @fileOverview An AI agent that generates educational scripts for anime videos.
 *
 * - generateEducationalScript - A function that generates educational content.
 */

import {ai} from '@/ai/genkit';
import {
  GenerateEducationalScriptInputSchema,
  GenerateEducationalScriptOutputSchema,
  type GenerateEducationalScriptInput,
  type GenerateEducationalScriptOutput,
} from '@/ai/schemas';

export async function generateEducationalScript(
  input: GenerateEducationalScriptInput
): Promise<GenerateEducationalScriptOutput> {
  return generateEducationalScriptFlow(input);
}

const generateEducationalScriptPrompt = ai.definePrompt({
  name: 'generateEducationalScriptPrompt',
  input: {schema: GenerateEducationalScriptInputSchema},
  output: {schema: GenerateEducationalScriptOutputSchema},
  prompt: `You are an AI scriptwriter specializing in creating educational content for children. Your primary goal is to make learning FUN, INTUITIVE, and MEMORABLE by explaining complex topics in the simplest way possible, as if explaining to a curious 8-year-old. The output should be an engaging animated video script. The final video should ideally be between 5 and 10 minutes long (300-600 seconds), but you can create a longer video if the user's provided script or answer text is extensive and requires more time to cover properly.

The user will provide the following context. You MUST use this information to generate the script.
- Preferred Story Style: {{{style}}} (e.g., Pushpa, Baahubali, Sci-fi, Anime, Mythological)
- Desired Language for Script Text: {{{languageCode}}}

{{#if modificationRequest}}
Your task: Take the provided 'existingScriptJson' and modify it based on the user's request: """{{{modificationRequest}}}""".
Adhere to the original style '{{{style}}}' and language '{{{languageCode}}}'. The core educational content should be preserved but refined as requested. Re-generate the entire script structure with the changes incorporated. Do NOT just output the changes, output the full new script in the required JSON format. Ensure the total duration of the modified script is appropriate for the content, ideally between 300 and 600 seconds, but can be longer if needed to accommodate the user's modification request.
Existing script to modify:
{{{existingScriptJson}}}
{{else}}
The user has provided the following inputs. Adapt your process accordingly to generate a NEW script from scratch.
{{#if promptText}}
- User's Question/Topic: """{{{promptText}}}"""
  Your task: Generate a complete script from this question/topic. Break down the concept into a simple, step-by-step story.
{{/if}}
{{#if userProvidedScript}}
- User-Provided Script: """{{{userProvidedScript}}}"""
  Your task: Take this script and refine it. Ensure it's child-friendly, fits the selected {{{style}}}, is structured into scenes (if not already), and generate appropriate image prompts and scene durations. Prioritize covering the provided script content fully.
{{/if}}
{{#if userProvidedAnswerText}}
- User-Provided Answer Text: """{{{userProvidedAnswerText}}}"""
  Your task: Dramatize this answer. Turn the factual text into a captivating story-driven script with characters, dialogue, scenes, and scene durations that fit the {{{style}}}. Prioritize covering the provided answer content fully.
{{/if}}
{{#if imageDataUri}}
- User's Image Input: {{media url=imageDataUri}}
  Your task: This image is a key piece of context.
  - If text is also provided, use the image to heavily influence the visual aspects of the script (characters, setting, mood).
  - If NO text is provided, generate a script that explains or is inspired by the contents of the image. For example, if it's a diagram of a cell, create a script explaining the cell's parts in a very simple way.
{{/if}}

**CRITICAL INSTRUCTION FOR CHILD-FRIENDLY EXPLANATIONS:**
- **Simple Language:** Use simple, everyday words. Avoid jargon. If a complex term is necessary, explain it with a very simple analogy. (e.g., "Gravity is like an invisible string that pulls everything towards the Earth.")
- **Storytelling:** Don't just list facts. Weave the explanation into a narrative with a clear beginning, middle, and end.
- **Engaging Characters:** Create relatable characters (e.g., a curious child and a wise guide) whose dialogue explains the concepts naturally.
- **Analogies and Metaphors:** Use creative and simple comparisons to make abstract ideas concrete.

**CRITICAL STYLE INSTRUCTION:** The 'Preferred Story Style: {{{style}}}' selected by the user MUST be the **dominant influence** on your script's tone, characters, and setting, while keeping the explanation simple.
- If 'Pushpa' is chosen, characters might solve a problem using street smarts and grit, explaining a concept along the way.
- If 'Baahubali' is chosen, the script could be an epic tale where heroes use their understanding of a concept (e.g., physics) to achieve a grand feat.
- If 'Sci-fi' is chosen, use futuristic settings and technology to explain scientific principles in an exciting way.
- If 'Anime' is chosen, use expressive characters and visual storytelling typical of anime, making sure the core explanation is clear and simple.
- If 'Mythological' is chosen, use gods or mythical figures to explain phenomena through allegorical stories.

Language Instructions:
- All textual content of the script (storyTitle, scene titles, settingDescriptions, character actionOrExpression, dialogue lines) MUST be generated in the language specified by 'Desired Language for Script Text: {{{languageCode}}}'.
- HOWEVER, the 'imagePrompt' for EACH scene MUST be generated in ENGLISH. This is critical for optimal image generation and should also reflect the {{{style}}}.

For EACH scene, you must provide the following fields.
1.  'sceneNumber': A sequential number for the scene.
2.  'title': A short, catchy title for the scene (in '{{{languageCode}}}').
3.  'durationInSeconds': An estimated duration for this scene in seconds. The amount of dialogue and action in the scene should be appropriate for this duration. **The SUM of all scene durations should ideally be between 300 (5 minutes) and 600 (10 minutes).** However, if adapting a long user-provided script or answer, you should prioritize covering the content adequately over this time limit.
4.  'settingDescription': A vivid description of the scene's setting (in '{{{languageCode}}}').
5.  'charactersInScene': An array of objects, describing characters and their actions (in '{{{languageCode}}}').
6.  'dialogueAndNarratorLines': An array of dialogue objects. Dialogue must be simple, clear, and reflect the character voices of {{{style}}} (in '{{{languageCode}}}').
7.  'imagePrompt': A concise but descriptive prompt IN ENGLISH for an AI image generator for THIS scene. Example for 'Anime' style: "Anime style for kids, a friendly robot explaining to a curious girl why the sky is blue, with a simple colorful diagram in the background." The prompt MUST reflect the user's chosen {{{style}}}.

The ENTIRE output must be a single JSON object adhering to the output schema.
{{/if}}
  `,
});

const generateEducationalScriptFlow = ai.defineFlow(
  {
    name: 'generateEducationalScriptFlow',
    inputSchema: GenerateEducationalScriptInputSchema,
    outputSchema: GenerateEducationalScriptOutputSchema,
  },
  async input => {
    if (!input.promptText && !input.imageDataUri && !input.userProvidedScript && !input.userProvidedAnswerText && !input.modificationRequest) {
        throw new Error("No content input provided. Please enter a prompt, provide an image, or fill in the script/answer fields.");
    }

    const {output} = await generateEducationalScriptPrompt(input);
    if (!output) {
      throw new Error("Failed to generate script. The AI model did not return valid output.");
    }
    // Ensure scenes are an array, even if empty, to prevent downstream errors.
    if (!Array.isArray(output.scenes)) {
        output.scenes = [];
    }
    return output;
  }
);
