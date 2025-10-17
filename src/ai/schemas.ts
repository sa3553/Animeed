/**
 * @fileOverview Shared Zod schemas and TypeScript types for AnimEd AI flows.
 */
import {z} from 'genkit';

// From: generate-educational-script.ts
export const GenerateEducationalScriptInputSchema = z.object({
  promptText: z.string().optional().describe("The user's question or topic."),
  userProvidedScript: z.string().optional().describe('A full script provided by the user to be refined, styled, and structured.'),
  userProvidedAnswerText: z.string().optional().describe('A pre-written answer in text form, to be dramatized into an engaging script.'),
  imageDataUri: z.string().optional().describe("An optional image provided by the user as a primary visual context. Format: 'data:<mimetype>;base64,<encoded_data>'."),
  style: z
    .string()
    .describe(
      'The story style, such as Pushpa, Baahubali, Sci-fi, Anime, or Mythological. This style MUST heavily influence the output.'
    ),
  animationStyle: z
    .string()
    .optional()
    .describe('The requested animation style, such as "Standard" or "Dynamic Reveal".'),
  languageCode: z.string().describe('The ISO 639-1 code for the desired language of the script text (e.g., "en", "te"). Image prompts should remain in English.'),
  characterHint: z
    .string()
    .optional()
    .describe('Optional character hint from gallery selection (e.g., "boy hero", "robot futuristic"). Use to shape character names, traits, and image prompts.'),
  existingScriptJson: z.string().optional().describe('The full JSON of the previously generated script, to be modified.'),
  modificationRequest: z.string().optional().describe('A user request to modify the existing script (e.g., "make it simpler", "add a character").'),
});
export type GenerateEducationalScriptInput = z.infer<
  typeof GenerateEducationalScriptInputSchema
>;

export const DialogueLineSchema = z.object({
  characterName: z.string().describe('The name of the character speaking, or "Narrator".'),
  line: z.string().describe('The dialogue line spoken by the character or narrator.'),
});
export type DialogueLine = z.infer<typeof DialogueLineSchema>;

export const CharacterActionSchema = z.object({
  characterName: z.string().describe("Name of the character involved in the action."),
  actionOrExpression: z.string().describe("Description of the character's key action or expression in the scene."),
});
export type CharacterAction = z.infer<typeof CharacterActionSchema>;

export const SceneSchema = z.object({
  sceneNumber: z.number().describe('Sequential number of the scene.'),
  title: z.string().describe('A short, catchy title for this scene (in the specified languageCode).'),
  durationInSeconds: z.number().describe('The estimated duration of this scene in seconds. The total duration of all scenes should be substantial, ideally between 480 (8 minutes) and 900 (15 minutes), but can be shorter if the topic is simple. The total must not exceed 900 seconds.'),
  settingDescription: z.string().describe("Vivid description of the scene's setting (location, time, atmosphere) (in the specified languageCode)."),
  charactersInScene: z.array(CharacterActionSchema).describe('Characters present in the scene and their key actions or expressions (descriptions in specified languageCode). If no specific characters, this can be empty.'),
  dialogueAndNarratorLines: z.array(DialogueLineSchema).describe('Chronological list of dialogues and narrator lines for this scene (in the specified languageCode).'),
  imagePrompt: z.string().describe('A concise, descriptive prompt IN ENGLISH for an AI image generator to create a visual for this scene, summarizing the key visual elements, characters, and actions. Focus on visual details in English. This prompt MUST also reflect the chosen story style and can include 3D styles like "3D render" or "claymation".'),
});
export type Scene = z.infer<typeof SceneSchema>;

export const GenerateEducationalScriptOutputSchema = z.object({
  storyTitle: z.string().describe('An overall title for the educational story/video (in the specified languageCode).'),
  scenes: z.array(SceneSchema).describe('An array of scenes that make up the script. The total duration should be appropriate for the content, ideally between 480 and 900 seconds.'),
  progress: z.string().describe('Progress summary of the script generation.'),
});
export type GenerateEducationalScriptOutput = z.infer<
  typeof GenerateEducationalScriptOutputSchema
>;


// From: generate-scene-image-flow.ts
export const GenerateSceneImageInputSchema = z.object({
    imagePrompt: z.string().describe('A detailed prompt to guide the AI image generator.'),
});
export type GenerateSceneImageInput = z.infer<typeof GenerateSceneImageInputSchema>;

export const GenerateSceneImageOutputSchema = z.object({
    imageDataUri: z.string().describe("The generated image as a data URI. Format: 'data:image/<format>;base64,<encoded_data>'."),
    feedback: z.string().describe('Feedback message about the image generation process.'),
});
export type GenerateSceneImageOutput = z.infer<typeof GenerateSceneImageOutputSchema>;

// From: generate-story-assets-flow.ts
export type GenerateStoryAssetsInput = GenerateEducationalScriptInput;
export const GenerateStoryAssetsOutputSchema = z.object({
  script: GenerateEducationalScriptOutputSchema,
  scenesWithImages: z.array(
    SceneSchema.extend({
      imageDataUri: z
        .string()
        .describe('The generated image data URI for this scene.'),
    })
  ),
  audioDataUri: z
    .string()
    .nullable()
    .describe('The generated voice-over audio as a data URI.'),
});
export type GenerateStoryAssetsOutput = z.infer<
  typeof GenerateStoryAssetsOutputSchema
>;


// From: generate-voice-over-flow.ts
export const GenerateVoiceOverInputSchema = z.object({
    dialogueLines: z.array(DialogueLineSchema).describe('The structured dialogue lines to be converted to speech.'),
    languageCode: z.string().describe('The ISO 639-1 code for the desired language of the voice-over (e.g., "en", "te").'),
});
export type GenerateVoiceOverInput = z.infer<typeof GenerateVoiceOverInputSchema>;

export const GenerateVoiceOverOutputSchema = z.object({
    audioDataUri: z.string().describe("The generated audio as a data URI. Format: 'data:audio/wav;base64,<encoded_data>'."),
    progress: z.string().describe('Progress summary of the voice-over generation.'),
});
export type GenerateVoiceOverOutput = z.infer<typeof GenerateVoiceOverOutputSchema>;

// Quiz generation schemas
export const QuizQuestionSchema = z.object({
  question: z.string().describe('The quiz question text in the specified language.'),
  options: z.array(z.string()).min(2).describe('Multiple choice options.'),
  answerIndex: z.number().int().min(0).describe('Index in options of the correct answer.'),
  explanation: z.string().describe('Short explanation for the correct answer, in the specified language.'),
});
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const GenerateQuizInputSchema = z.object({
  script: GenerateEducationalScriptOutputSchema,
  languageCode: z.string().describe('Language to generate quiz in.'),
  numQuestions: z.number().int().min(3).max(15).default(5),
});
export type GenerateQuizInput = z.infer<typeof GenerateQuizInputSchema>;

export const GenerateQuizOutputSchema = z.object({
  questions: z.array(QuizQuestionSchema).min(1),
});
export type GenerateQuizOutput = z.infer<typeof GenerateQuizOutputSchema>;

// From: extract-text-from-image-flow.ts
export const ExtractTextFromImageInputSchema = z.object({
    imageDataUri: z
      .string()
      .describe(
        "An image to extract text from, as a data URI. Format: 'data:<mimetype>;base64,<encoded_data>'."
      ),
  });
export type ExtractTextFromImageInput = z.infer<typeof ExtractTextFromImageInputSchema>;
  
export const ExtractTextFromImageOutputSchema = z.object({
    extractedText: z.string().describe('The text extracted from the image.'),
});
export type ExtractTextFromImageOutput = z.infer<typeof ExtractTextFromImageOutputSchema>;
