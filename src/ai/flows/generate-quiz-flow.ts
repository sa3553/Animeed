'use server';
/**
 * @fileOverview An AI agent that generates multiple-choice quiz questions from a script.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import {
  GenerateQuizInputSchema,
  GenerateQuizOutputSchema,
  type GenerateQuizInput,
  type GenerateQuizOutput,
} from '@/ai/schemas';

export async function generateQuiz(input: GenerateQuizInput): Promise<GenerateQuizOutput> {
  return generateQuizFlow(input);
}

const quizPrompt = ai.definePrompt({
  name: 'quizPrompt',
  input: { schema: GenerateQuizInputSchema },
  output: { schema: GenerateQuizOutputSchema },
  model: 'googleai/gemini-1.5-flash-latest',
  prompt: `You are a tutor creating a short quiz to reinforce learning from a lesson script.

Desired Language: {{{languageCode}}}
Number of questions: {{{numQuestions}}}

Lesson script JSON:
{{{json script}}}

Instructions:
- Produce ONLY a JSON object with an array 'questions'.
- Each question should be in the specified language.
- Use simple, conversational style (avoid formal register).
- Create 4 options per question. Exactly one correct answer.
- Include a brief explanation for the correct answer.
- Cover different parts of the script (diverse topics).
- Prefer conceptual understanding over rote memorization.
`,
});

const generateQuizFlow = ai.defineFlow(
  {
    name: 'generateQuizFlow',
    inputSchema: GenerateQuizInputSchema,
    outputSchema: GenerateQuizOutputSchema,
  },
  async (input) => {
    const { output } = await quizPrompt(input);
    if (!output) {
      throw new Error('Quiz generation failed.');
    }
    return output;
  }
);
