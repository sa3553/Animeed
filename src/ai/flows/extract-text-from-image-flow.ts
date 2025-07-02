'use server';
/**
 * @fileOverview An AI agent that extracts text from an image using OCR.
 *
 * - extractTextFromImage - A function that handles the text extraction process.
 */
import {ai} from '@/ai/genkit';
import {
    ExtractTextFromImageInputSchema,
    ExtractTextFromImageOutputSchema,
    type ExtractTextFromImageInput,
    type ExtractTextFromImageOutput,
} from '@/ai/schemas';
import { createWorker } from 'tesseract.js';


export async function extractTextFromImage(
  input: ExtractTextFromImageInput
): Promise<ExtractTextFromImageOutput> {
  return extractTextFromImageFlow(input);
}

const extractTextFromImageFlow = ai.defineFlow(
  {
    name: 'extractTextFromImageFlow',
    inputSchema: ExtractTextFromImageInputSchema,
    outputSchema: ExtractTextFromImageOutputSchema,
  },
  async ({ imageDataUri }) => {
    try {
      const worker = await createWorker();
      const {
        data: { text },
      } = await worker.recognize(imageDataUri);
      await worker.terminate();

      return {
        extractedText: text,
      };
    } catch (error) {
      console.error('Error during OCR processing:', error);
      // Return empty text on failure.
      return {
        extractedText: '',
      };
    }
  }
);
