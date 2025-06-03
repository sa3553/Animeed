
"use client";

import { useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { generateEducationalScript, type GenerateEducationalScriptOutput } from '@/ai/flows/generate-educational-script';
import { generateVoiceOver, type GenerateVoiceOverOutput } from '@/ai/flows/generate-voice-over-flow';
import { Loader2, PencilLine, Volume2 } from 'lucide-react';

const storyStyles = ["Pushpa", "Baahubali", "Sci-fi", "Anime", "Mythological"] as const;

const formSchema = z.object({
  question: z.string().min(10, { message: "Topic must be at least 10 characters." }).max(200, { message: "Topic must be at most 200 characters." }),
  style: z.enum(storyStyles),
});

type FormValues = z.infer<typeof formSchema>;

export function ScriptGenerationForm() {
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [scriptResult, setScriptResult] = useState<GenerateEducationalScriptOutput | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const { toast } = useToast();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      question: '',
      style: 'Anime',
    },
  });

  const handleGenerateVoice = async (scriptText: string) => {
    setIsGeneratingAudio(true);
    setAudioUrl(null);
    try {
      const voiceResult = await generateVoiceOver({ scriptText });
      setAudioUrl(voiceResult.audioDataUri);
      toast({
        title: "Voice Generated!",
        description: voiceResult.progress,
      });
    } catch (error) {
      console.error("Error generating voice-over:", error);
      toast({
        title: "Voice Generation Error",
        description: "Failed to generate voice-over. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    setIsGeneratingScript(true);
    setIsGeneratingAudio(false); // Reset audio state
    setScriptResult(null);
    setAudioUrl(null);

    try {
      const result = await generateEducationalScript({
        question: data.question,
        style: data.style,
      });
      setScriptResult(result);
      toast({
        title: "Script Generated!",
        description: result.progress,
      });
      // If script generation is successful, proceed to generate voice
      if (result.script) {
        await handleGenerateVoice(result.script);
      }
    } catch (error) {
      console.error("Error generating script:", error);
      toast({
        title: "Script Generation Error",
        description: "Failed to generate script. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const isSubmitting = isGeneratingScript || isGeneratingAudio;

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <div className="flex items-center gap-3">
          <PencilLine className="h-8 w-8 text-primary" />
          <CardTitle className="text-3xl">Create Your Educational Script</CardTitle>
        </div>
        <CardDescription>Enter a topic and choose a story style to generate an anime-style educational script and voice-over.</CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="space-y-6">
            <FormField
              control={form.control}
              name="question"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-lg">Topic / Question</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., How does photosynthesis work?" {...field} className="text-base" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="style"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-lg">Story Style</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger className="text-base">
                        <SelectValue placeholder="Select a story style" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {storyStyles.map((style) => (
                        <SelectItem key={style} value={style} className="text-base">
                          {style}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
          <CardFooter>
            <Button type="submit" disabled={isSubmitting} size="lg" className="w-full text-lg">
              {isGeneratingScript && (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Generating Script...
                </>
              )}
              {!isGeneratingScript && isGeneratingAudio && (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Generating Voice...
                </>
              )}
              {!isGeneratingScript && !isGeneratingAudio && (
                'Generate Script & Voice'
              )}
            </Button>
          </CardFooter>
        </form>
      </Form>
      {scriptResult && (
        <CardContent className="mt-6 border-t pt-6">
          <h3 className="text-2xl font-semibold mb-2 font-headline">Generated Script</h3>
          <p className="text-sm text-muted-foreground mb-4 italic">{scriptResult.progress}</p>
          <Textarea
            readOnly
            value={scriptResult.script}
            className="min-h-[300px] text-base bg-muted/30"
            aria-label="Generated script"
          />
        </CardContent>
      )}
      {audioUrl && (
        <CardContent className="mt-6 border-t pt-6">
           <div className="flex items-center gap-3 mb-4">
            <Volume2 className="h-7 w-7 text-primary" />
            <h3 className="text-2xl font-semibold font-headline">Voice Output</h3>
          </div>
          <audio controls src={audioUrl} className="w-full">
            Your browser does not support the audio element.
          </audio>
        </CardContent>
      )}
    </Card>
  );
}
