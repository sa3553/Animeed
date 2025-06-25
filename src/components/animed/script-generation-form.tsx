
"use client";

import { useState, useRef, useCallback, useEffect } from 'react';
import Image from 'next/image';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from '@/hooks/use-toast';
import { generateEducationalScript, type Scene } from '@/ai/flows/generate-educational-script';
import { generateVoiceOver } from '@/ai/flows/generate-voice-over-flow';
import { generateSceneImage } from '@/ai/flows/generate-scene-image-flow';
import { Loader2, PencilLine, Video, Upload, Camera, FileUp, XCircle, Film } from 'lucide-react';
import { CameraSnapshotDialog } from '@/components/animed/camera-snapshot-dialog';
import { Input } from '../ui/input';

const storyStyles = ["Pushpa", "Baahubali", "Sci-fi", "Anime", "Mythological"] as const;
const inputTypes = ["Question", "Script", "Answer"] as const;

const formSchema = z.object({
  inputType: z.enum(inputTypes),
  promptText: z.string().optional(),
  userProvidedScript: z.string().optional(),
  userProvidedAnswerText: z.string().optional(),
  style: z.enum(storyStyles),
}).superRefine((data, ctx) => {
    switch (data.inputType) {
        case 'Question':
            if (!data.promptText || data.promptText.trim().length < 5) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: "Please enter a question or topic with at least 5 characters.",
                    path: ['promptText'],
                });
            }
            break;
        case 'Script':
            if (!data.userProvidedScript || data.userProvidedScript.trim().length < 20) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: "Please provide a script with at least 20 characters.",
                    path: ['userProvidedScript'],
                });
            }
            break;
        case 'Answer':
            if (!data.userProvidedAnswerText || data.userProvidedAnswerText.trim().length < 10) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: "Please provide an answer with at least 10 characters.",
                    path: ['userProvidedAnswerText'],
                });
            }
            break;
    }
});

type FormValues = z.infer<typeof formSchema>;

interface SceneWithImage extends Scene {
  imageDataUri?: string;
}

interface ScriptGenerationFormProps {
  selectedLanguage: string;
}

export function ScriptGenerationForm({ selectedLanguage }: ScriptGenerationFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [mp4VideoUrl, setMp4VideoUrl] = useState<string | null>(null);
  const [renderId, setRenderId] = useState<string | null>(null);
  
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [uploadedPdf, setUploadedPdf] = useState<File | null>(null);
  const [isCameraDialogOpen, setIsCameraDialogOpen] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const { toast } = useToast();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      inputType: 'Question',
      promptText: '',
      userProvidedScript: '',
      userProvidedAnswerText: '',
      style: 'Anime',
    },
  });

  const watchInputType = form.watch('inputType');

  // Polling effect for video status
  useEffect(() => {
    if (!renderId) return;

    const interval = setInterval(async () => {
        try {
            const response = await fetch(`/api/get-video-status/${renderId}`);
            if (!response.ok) {
                throw new Error('Failed to fetch video status');
            }
            const data = await response.json();
            
            setLoadingMessage(`Rendering video... (Status: ${data.status})`);

            if (data.status === 'succeeded') {
                setMp4VideoUrl(data.url);
                setRenderId(null); // Stop polling
                setIsLoading(false);
                setLoadingMessage('');
                toast({
                    title: "Your Video is Ready!",
                    description: "The video has been successfully rendered.",
                });
                clearInterval(interval);
            } else if (data.status === 'failed') {
                throw new Error(data.error_message || 'Video rendering failed.');
            }
        } catch (error) {
            console.error("Polling error:", error);
            toast({
                title: "Rendering Error",
                description: (error as Error).message,
                variant: "destructive",
            });
            setRenderId(null);
            setIsLoading(false);
            setLoadingMessage('');
            clearInterval(interval);
        }
    }, 5000); // Poll every 5 seconds

    return () => clearInterval(interval);
  }, [renderId, toast]);

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 4 * 1024 * 1024) { // 4MB limit for Gemini
        toast({ title: "Image too large", description: "Please select an image smaller than 4MB.", variant: "destructive" });
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        setUploadedImage(e.target?.result as string);
        setUploadedPdf(null); // Can't have both
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePdfUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setUploadedPdf(file);
      setUploadedImage(null); // Can't have both
      toast({ title: "PDF Upload Not Implemented", description: "Processing scripts from PDF files is not yet supported." });
    }
  };
  
  const handleSnapshot = (dataUri: string) => {
    setUploadedImage(dataUri);
    setUploadedPdf(null); // Can't have both
    toast({ title: "Image Captured!", description: "The photo from your camera has been attached." });
  };

  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    setMp4VideoUrl(null);
    setRenderId(null);
    setIsLoading(true);
    setLoadingMessage('Starting generation...');

    try {
      // 1. Generate Script
      setLoadingMessage('Step 1/4: Generating creative script...');
      const scriptResult = await generateEducationalScript({
        promptText: data.inputType === 'Question' ? data.promptText : undefined,
        userProvidedScript: data.inputType === 'Script' ? data.userProvidedScript : undefined,
        userProvidedAnswerText: data.inputType === 'Answer' ? data.userProvidedAnswerText : undefined,
        imageDataUri: uploadedImage || undefined,
        style: data.style,
        languageCode: selectedLanguage,
      });

      if (!scriptResult || !scriptResult.scenes || scriptResult.scenes.length === 0) {
        throw new Error("Script generation failed or produced no scenes.");
      }
      toast({ title: "Script Generated!", description: "Moving to image generation..."});

      // 2. Generate Images
      setLoadingMessage(`Step 2/4: Generating ${scriptResult.scenes.length} scene images...`);
      const scenesWithImages: SceneWithImage[] = await Promise.all(
        scriptResult.scenes.map(async (scene) => {
          try {
            const imageResult = await generateSceneImage({ imagePrompt: scene.imagePrompt });
            return { ...scene, imageDataUri: imageResult.imageDataUri };
          } catch (e) {
            console.error(`Failed to generate image for scene ${scene.sceneNumber}`, e);
            return { ...scene, imageDataUri: 'https://placehold.co/1080x1920.png?text=Error' };
          }
        })
      );
      toast({ title: "All Images Generated!", description: "Proceeding to voice-over..."});

      // 3. Generate Audio
      setLoadingMessage('Step 3/4: Generating voice-over...');
      const allDialogueLines = scenesWithImages.flatMap(scene => scene.dialogueAndNarratorLines);
      if (allDialogueLines.length === 0) {
        throw new Error("Cannot generate a video without any dialogue or narration.");
      }
      
      const voiceResult = await generateVoiceOver({
        dialogueLines: allDialogueLines,
        languageCode: selectedLanguage,
      });
      toast({ title: "Voice-over Ready!", description: "Final step: assembling the video."});


      // 4. Start Video Generation
      setLoadingMessage('Step 4/4: Initializing video render...');
      const response = await fetch('/api/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenes: scenesWithImages.map(s => ({ imageDataUri: s.imageDataUri })),
          audioDataUri: voiceResult.audioDataUri,
          storyTitle: scriptResult.storyTitle
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `Failed to start video render: ${response.statusText}`);
      }

      const videoResult = await response.json();
      setRenderId(videoResult.renderId); // This will trigger the polling useEffect

    } catch (error) {
      console.error("Error during video generation pipeline:", error);
      toast({
        title: "Generation Error",
        description: (error as Error).message || "An error occurred during the generation process.",
        variant: "destructive",
      });
      setIsLoading(false);
      setLoadingMessage('');
    }
  };

  return (
    <>
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-3">
            <PencilLine className="h-8 w-8 text-primary" />
            <CardTitle className="text-3xl">Create Your Story</CardTitle>
          </div>
          <CardDescription>Provide your content, select a style, and get a finished video.</CardDescription>
        </CardHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="space-y-6">

            <FormField
              control={form.control}
              name="inputType"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel className="text-lg">Input Method</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="flex flex-col space-y-1 sm:flex-row sm:space-y-0 sm:space-x-4"
                    >
                      {inputTypes.map((type) => (
                        <FormItem key={type} className="flex items-center space-x-3 space-y-0">
                          <FormControl>
                            <RadioGroupItem value={type} />
                          </FormControl>
                          <FormLabel className="font-normal text-base">
                            {type === 'Question' && 'Ask a Question'}
                            {type === 'Script' && 'Provide a Script'}
                            {type === 'Answer' && 'Provide an Answer'}
                          </FormLabel>
                        </FormItem>
                      ))}
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div>
              {watchInputType === 'Question' && (
                <FormField
                  control={form.control}
                  name="promptText"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-lg">Your Question or Topic</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., 'What is photosynthesis?' or 'Explain Newton's Laws'" {...field} className="text-base" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {watchInputType === 'Script' && (
                <FormField
                  control={form.control}
                  name="userProvidedScript"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-lg">Your Script</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Paste your full script here. The AI will refine it, add scene structure, and generate image prompts." {...field} className="text-base min-h-[150px]" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {watchInputType === 'Answer' && (
                <FormField
                  control={form.control}
                  name="userProvidedAnswerText"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-lg">Your Answer Text</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Paste a pre-written answer here. The AI will dramatize it into an engaging, story-driven script." {...field} className="text-base min-h-[150px]" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>

              <div className="space-y-2">
                <FormLabel className="text-lg">Add Visual Context (Optional)</FormLabel>
                <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="outline" onClick={() => imageInputRef.current?.click()}>
                        <Upload className="mr-2 h-4 w-4" /> Upload Image
                    </Button>
                    <input type="file" ref={imageInputRef} accept="image/*" className="hidden" onChange={handleImageUpload} />
                    
                    <Button type="button" variant="outline" onClick={() => setIsCameraDialogOpen(true)}>
                        <Camera className="mr-2 h-4 w-4" /> Take Photo
                    </Button>

                    <Button type="button" variant="outline" onClick={() => pdfInputRef.current?.click()}>
                        <FileUp className="mr-2 h-4 w-4" /> Upload PDF
                    </Button>
                    <input type="file" ref={pdfInputRef} accept=".pdf" className="hidden" onChange={handlePdfUpload} />
                </div>
              </div>

              {(uploadedImage || uploadedPdf) && (
                <div className="mt-4 space-y-2">
                  <FormLabel>Attached File</FormLabel>
                  <div className="relative w-fit rounded-md border bg-muted/20 p-2">
                      {uploadedImage && (
                          <Image src={uploadedImage} alt="Uploaded preview" width={100} height={100} className="rounded" />
                      )}
                      {uploadedPdf && (
                          <div className="flex items-center gap-2 p-2">
                              <FileUp className="h-6 w-6 text-primary" />
                              <span className="text-sm font-medium">{uploadedPdf.name}</span>
                          </div>
                      )}
                      <Button 
                          type="button" 
                          variant="ghost" 
                          size="icon" 
                          className="absolute -top-3 -right-3 h-7 w-7 rounded-full bg-background"
                          onClick={() => { setUploadedImage(null); setUploadedPdf(null); }}>
                          <XCircle className="h-6 w-6 text-destructive" />
                      </Button>
                  </div>
                </div>
              )}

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
                          <SelectItem key={style} value={style} className="text-base">{style}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
            <CardFooter>
              <Button type="submit" disabled={isLoading} size="lg" className="w-full text-lg">
                  {isLoading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Video className="mr-2 h-5 w-5" />}
                  {isLoading ? loadingMessage : 'Generate Your Video'}
              </Button>
            </CardFooter>
          </form>
        </Form>
      </Card>
      
      <CameraSnapshotDialog open={isCameraDialogOpen} onOpenChange={setIsCameraDialogOpen} onSnapshot={handleSnapshot} />
      
      {mp4VideoUrl && !isLoading && (
        <Card className="mt-8 shadow-lg">
            <CardHeader>
                <div className="flex items-center gap-3">
                    <Film className="h-8 w-8 text-primary" />
                    <CardTitle className="text-3xl">Your AnimEd Video is Ready!</CardTitle>
                </div>
                <CardDescription>Enjoy your generated video. You can download it using the player controls.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="p-4 border rounded-md bg-card shadow-md">
                    <video controls src={mp4VideoUrl} className="w-full rounded-md aspect-video" playsInline>
                        Your browser does not support the video tag.
                        <a href={mp4VideoUrl} download target="_blank" rel="noopener noreferrer">Download Video</a>
                    </video>
                </div>
            </CardContent>
        </Card>
      )}
    </>
  );
}
