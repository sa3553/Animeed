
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
import { generateEducationalScript, type GenerateEducationalScriptOutput, type Scene, type DialogueLine } from '@/ai/flows/generate-educational-script';
import { generateVoiceOver } from '@/ai/flows/generate-voice-over-flow';
import { generateSceneImage } from '@/ai/flows/generate-scene-image-flow';
import { Loader2, PencilLine, Volume2, Image as ImageIcon, Film, CheckCircle, Video, Upload, Camera, FileUp, XCircle, Wand2, BotMessageSquare, FileText, ClipboardCopy } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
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
  imageGenerated?: boolean;
  imageError?: boolean;
}

interface ScriptGenerationFormProps {
  selectedLanguage: string;
}

const SLIDESHOW_INTERVAL = 3000;

export function ScriptGenerationForm({ selectedLanguage }: ScriptGenerationFormProps) {
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [isModifyingScript, setIsModifyingScript] = useState(false);
  const [isGeneratingImages, setIsGeneratingImages] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [isPreparingSlideshow, setIsPreparingSlideshow] = useState(false);
  const [isGeneratingMp4, setIsGeneratingMp4] = useState(false);
  
  const [scriptOutput, setScriptOutput] = useState<GenerateEducationalScriptOutput | null>(null);
  const [storyboardScenes, setStoryboardScenes] = useState<SceneWithImage[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [mp4VideoUrl, setMp4VideoUrl] = useState<string | null>(null);
  const [imagesGeneratedCount, setImagesGeneratedCount] = useState(0);
  const [currentSlideImageIndex, setCurrentSlideImageIndex] = useState<number | null>(null);

  const [modificationPrompt, setModificationPrompt] = useState('');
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
  
  const resetForNewGeneration = () => {
    setIsGeneratingScript(false);
    setIsModifyingScript(false);
    setIsGeneratingImages(false);
    setIsGeneratingAudio(false);
    setIsPreparingSlideshow(false);
    setIsGeneratingMp4(false);
    setScriptOutput(null);
    setStoryboardScenes([]);
    setAudioUrl(null);
    setMp4VideoUrl(null);
    setCurrentSlideImageIndex(null);
    setImagesGeneratedCount(0);
  };
  
  const constructFullTextFromScenes = (scenes: Scene[]): string => {
    if (!scenes || scenes.length === 0) return "No script content generated.";
    return scenes.map(scene => {
      const sceneHeader = `--- SCENE ${scene.sceneNumber}: ${scene.title} ---\nSetting: ${scene.settingDescription}`;
      const dialogue = scene.dialogueAndNarratorLines.map(line => `${line.characterName}: ${line.line}`).join('\n');
      return `${sceneHeader}\n\n${dialogue}`;
    }).join('\n\n');
  };

  const constructMasterVideoPrompt = (output: GenerateEducationalScriptOutput | null): string => {
    if (!output || !output.scenes || output.scenes.length === 0) return "No content available to generate a video prompt.";
    let prompt = `Video Title: ${output.storyTitle}\n\n`;
    prompt += `Overall Style: ${form.getValues('style')}\n\n`;
    prompt += `A short, animated educational video for children. The story explains a concept in a simple, fun, and memorable way.\n\n--- SCENES ---\n\n`;
    
    output.scenes.forEach(scene => {
        prompt += `Scene ${scene.sceneNumber}: ${scene.title}\n`;
        prompt += `Visuals: ${scene.settingDescription}. ${scene.charactersInScene.map(c => `${c.characterName} is ${c.actionOrExpression}`).join('. ')}. This scene should look like the generated image prompt: "${scene.imagePrompt}".\n`;
        prompt += `Narration/Dialogue:\n`;
        scene.dialogueAndNarratorLines.forEach(line => {
            prompt += `- ${line.characterName}: ${line.line}\n`;
        });
        prompt += `\n`;
    });

    return prompt;
  };

  const handleCopyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
        toast({ title: "Copied to Clipboard!", description: "The master prompt is ready to be pasted." });
    }, (err) => {
        toast({ title: "Copy Failed", description: "Could not copy text to clipboard.", variant: "destructive" });
        console.error('Could not copy text: ', err);
    });
  };

  const handleGenerateVoice = async (scenes: Scene[]) => {
    if (!scenes || scenes.length === 0) {
      toast({ title: "Audio Generation Skipped", description: "No script content to generate voice-over.", variant: "default" });
      return;
    }
    setIsGeneratingAudio(true);
    setAudioUrl(null);
    const allDialogueLines = scenes.flatMap(scene => scene.dialogueAndNarratorLines);

    if (allDialogueLines.length === 0) {
        toast({ title: "Audio Generation Skipped", description: "Script contains no dialogue or narration to speak.", variant: "default" });
        setIsGeneratingAudio(false);
        return;
    }

    try {
      const voiceResult = await generateVoiceOver({ 
        dialogueLines: allDialogueLines,
        languageCode: selectedLanguage 
      });
      setAudioUrl(voiceResult.audioDataUri);
      toast({
        title: "Voice Generated!",
        description: `${voiceResult.progress}`,
      });
    } catch (error) {
      console.error("Error generating voice-over:", error);
      toast({
        title: "Voice Generation Error",
        description: (error as Error).message || "Failed to generate voice-over.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleGenerateSceneImages = async (scenes: Scene[]) => {
    if (!scenes || scenes.length === 0) {
      return;
    }
    setIsGeneratingImages(true);
    setImagesGeneratedCount(0);
    const scenesWithImages: SceneWithImage[] = scenes.map(scene => ({ ...scene, imageGenerated: false, imageError: false }));
    setStoryboardScenes(scenesWithImages); 

    let generatedCount = 0;
    for (let i = 0; i < scenes.length; i++) {
      try {
        const imageResult = await generateSceneImage({ imagePrompt: scenes[i].imagePrompt });
        scenesWithImages[i].imageDataUri = imageResult.imageDataUri;
        scenesWithImages[i].imageGenerated = true;
        toast({
          title: `Image for Scene ${scenes[i].sceneNumber} Ready!`,
          description: imageResult.feedback,
          variant: imageResult.imageDataUri.includes('Error') || imageResult.imageDataUri.includes('Failed') ? "destructive" : "default",
        });
      } catch (error) {
        console.error(`Error generating image for scene ${scenes[i].sceneNumber}:`, error);
        scenesWithImages[i].imageDataUri = 'https://placehold.co/600x400.png?text=Error'; 
        scenesWithImages[i].imageError = true;
        toast({
          title: `Image Error for Scene ${scenes[i].sceneNumber}`,
          description: "Failed to generate image.",
          variant: "destructive",
        });
      }
      generatedCount++;
      setImagesGeneratedCount(generatedCount);
      setStoryboardScenes([...scenesWithImages]); 
    }
    setIsGeneratingImages(false);
  };
  
  const startSlideshow = useCallback(() => {
    if (storyboardScenes.length > 0 && storyboardScenes.every(s => s.imageGenerated || s.imageError)) {
      setIsPreparingSlideshow(true);
      setCurrentSlideImageIndex(0);
      toast({
        title: "Video Preview Started",
        description: "Displaying generated scene images.",
      });
      setTimeout(() => setIsPreparingSlideshow(false), 500); 
    }
  }, [storyboardScenes, toast]);
  
  const runGenerationPipeline = useCallback(async (result: GenerateEducationalScriptOutput | null, isModification = false) => {
    if (!result) return;
    
    setScriptOutput(result);
    toast({
        title: isModification ? "Script Modified!" : "Script Generated!",
        description: `${result.progress} (Language: ${selectedLanguage.toUpperCase()})`,
    });
    
    if (result.scenes && result.scenes.length > 0) {
        setStoryboardScenes(result.scenes.map(s => ({...s, imageGenerated: false, imageError: false })));
        await handleGenerateSceneImages(result.scenes); 
        await handleGenerateVoice(result.scenes); 
        startSlideshow(); 
    } else {
        toast({
            title: "No Scenes Generated",
            description: "The script generation did not produce any scenes.",
            variant: "default"
        });
        setIsPreparingSlideshow(false); 
    }
  }, [selectedLanguage, startSlideshow, toast]);

  useEffect(() => {
    let slideshowTimer: NodeJS.Timeout;
    if (currentSlideImageIndex !== null && storyboardScenes.length > 0 && !isPreparingSlideshow && !isGeneratingAudio && !isGeneratingImages && !isGeneratingScript && !isGeneratingMp4) {
      slideshowTimer = setTimeout(() => {
        setCurrentSlideImageIndex((prevIndex) => {
          if (prevIndex === null) return 0;
          return (prevIndex + 1) % storyboardScenes.length;
        });
      }, SLIDESHOW_INTERVAL);
    }
    return () => clearTimeout(slideshowTimer);
  }, [currentSlideImageIndex, storyboardScenes, isPreparingSlideshow, isGeneratingAudio, isGeneratingImages, isGeneratingScript, isGeneratingMp4]);

  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    resetForNewGeneration();
    setIsGeneratingScript(true);
    try {
      const result = await generateEducationalScript({
        promptText: data.inputType === 'Question' ? data.promptText : undefined,
        userProvidedScript: data.inputType === 'Script' ? data.userProvidedScript : undefined,
        userProvidedAnswerText: data.inputType === 'Answer' ? data.userProvidedAnswerText : undefined,
        imageDataUri: uploadedImage || undefined,
        style: data.style,
        languageCode: selectedLanguage,
      });
      setIsGeneratingScript(false);
      await runGenerationPipeline(result);
    } catch (error) {
      console.error("Error during script generation:", error);
      toast({
        title: "Generation Error",
        description: (error as Error).message || "An error occurred during the generation process.",
        variant: "destructive",
      });
      setIsGeneratingScript(false);
    }
  };
  
  const handleModifyScript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modificationPrompt.trim() || !scriptOutput) return;

    setIsModifyingScript(true);
    // Clear previous assets before regenerating
    setAudioUrl(null);
    setMp4VideoUrl(null);
    setCurrentSlideImageIndex(null);

    try {
        const result = await generateEducationalScript({
            existingScriptJson: JSON.stringify(scriptOutput),
            modificationRequest: modificationPrompt,
            style: form.getValues('style'),
            languageCode: selectedLanguage,
        });
        await runGenerationPipeline(result, true);
    } catch (error) {
        console.error("Error modifying script:", error);
        toast({
            title: "Modification Error",
            description: (error as Error).message || "An error occurred while modifying the script.",
            variant: "destructive",
        });
    } finally {
        setIsModifyingScript(false);
        setModificationPrompt('');
    }
  };

  const handleGenerateMp4 = async () => {
    if (!scriptOutput || !audioUrl || storyboardScenes.length === 0 || !storyboardScenes.every(s => s.imageDataUri)) {
      toast({
        title: "Cannot Generate MP4",
        description: "Script, all scene images, and audio must be generated first.",
        variant: "destructive",
      });
      return;
    }
    setIsGeneratingMp4(true);
    setMp4VideoUrl(null);
    toast({
      title: "MP4 Generation Started",
      description: "Preparing your video. This is a placeholder and will take a moment...",
    });

    try {
      const response = await fetch('/api/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenes: storyboardScenes.map(s => ({ title: s.title, imagePrompt: s.imagePrompt, imageDataUri: s.imageDataUri })),
          audioDataUri: audioUrl,
          storyTitle: scriptOutput.storyTitle,
          languageCode: selectedLanguage,
          style: form.getValues('style'),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `Failed to generate MP4: ${response.statusText}`);
      }

      const result = await response.json();
      setMp4VideoUrl(result.videoUrl);
      toast({
        title: "MP4 Video Ready (Placeholder)",
        description: "Your video has been processed (using a dummy video for now).",
      });
    } catch (error) {
      console.error("Error generating MP4:", error);
      toast({
        title: "MP4 Generation Error",
        description: (error as Error).message || "An error occurred while preparing the MP4 video.",
        variant: "destructive",
      });
      setMp4VideoUrl(null);
    } finally {
      setIsGeneratingMp4(false);
    }
  };

  const isLoadingPipeline = isGeneratingImages || isGeneratingAudio || isPreparingSlideshow;
  const isGenerating = isGeneratingScript || isModifyingScript;
  const isLoading = isGenerating || isLoadingPipeline || isGeneratingMp4;
  
  const totalScenes = scriptOutput?.scenes?.length || 0;
  const currentSlideData = currentSlideImageIndex !== null && storyboardScenes.length > 0 ? storyboardScenes[currentSlideImageIndex] : null;
  const allCoreAssetsGenerated = scriptOutput && audioUrl && storyboardScenes.length > 0 && storyboardScenes.every(s => s.imageGenerated || s.imageError) && !isLoadingPipeline && !isGenerating;

  let buttonText = 'Generate Story Content';
  if (isGeneratingScript) {
    buttonText = 'Generating Script...';
  } else if (isModifyingScript) {
    buttonText = 'Modifying Script...';
  } else if (isGeneratingImages) {
    buttonText = `Generating Images (${imagesGeneratedCount}/${totalScenes})...`;
  } else if (isGeneratingAudio) {
    buttonText = 'Generating Voice...';
  } else if (isPreparingSlideshow) {
    buttonText = 'Preparing Video Preview...';
  }
  
  const masterVideoPrompt = constructMasterVideoPrompt(scriptOutput);

  return (
    <>
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-3">
            <PencilLine className="h-8 w-8 text-primary" />
            <CardTitle className="text-3xl">Create Your Story</CardTitle>
          </div>
          <CardDescription>Choose an input method, provide your content, and select a style to generate your educational story.</CardDescription>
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
            <CardFooter className="flex-col space-y-4">
                <Button type="submit" disabled={isLoading} size="lg" className="w-full text-lg">
                    {isGenerating && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                    {buttonText}
                </Button>
                {allCoreAssetsGenerated && (
                  <Button 
                    type="button" 
                    onClick={handleGenerateMp4} 
                    disabled={isGeneratingMp4 || isLoadingPipeline || isGenerating} 
                    size="lg" 
                    className="w-full text-lg"
                    variant="outline"
                  >
                    {isGeneratingMp4 ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Video className="mr-2 h-5 w-5" />}
                    {isGeneratingMp4 ? 'Generating MP4 Video...' : 'Generate MP4 Video (Experimental)'}
                  </Button>
                )}
            </CardFooter>
          </form>
        </Form>
      </Card>
      
      <CameraSnapshotDialog open={isCameraDialogOpen} onOpenChange={setIsCameraDialogOpen} onSnapshot={handleSnapshot} />
      
      {scriptOutput && (
        <div className="mt-8 space-y-8">
            <Card className="shadow-lg">
                <CardHeader>
                    <h3 className="text-2xl font-semibold font-headline">{scriptOutput.storyTitle || "Generated Story"}</h3>
                    <p className="text-sm text-muted-foreground italic">{scriptOutput.progress} (Language: ${selectedLanguage.toUpperCase()})</p>
                </CardHeader>

                {audioUrl && (
                    <CardContent className="border-t pt-6">
                        <div className="flex items-center gap-3 mb-2">
                            <Volume2 className="h-7 w-7 text-primary" />
                            <h4 className="text-xl font-semibold font-headline">Full Story Voice Output</h4>
                        </div>
                        <audio controls src={audioUrl} className="w-full">
                            Your browser does not support the audio element.
                        </audio>
                    </CardContent>
                )}
                
                {storyboardScenes.length > 0 && (
                    <CardContent className="border-t pt-6">
                        <div className="flex items-center gap-3 mb-2">
                            <ImageIcon className="h-7 w-7 text-primary" />
                            <h4 className="text-xl font-semibold font-headline">Storyboard Scenes</h4>
                        </div>
                        <Accordion type="single" collapsible className="w-full">
                            {storyboardScenes.map((scene, index) => (
                            <AccordionItem value={`scene-${scene.sceneNumber}`} key={scene.sceneNumber}>
                                <AccordionTrigger className="text-lg hover:no-underline">
                                <div className="flex items-center gap-2">
                                    {scene.imageGenerated && !scene.imageError ? <CheckCircle className="h-5 w-5 text-green-500"/> : isGeneratingImages && imagesGeneratedCount <= index && imagesGeneratedCount < totalScenes ? <Loader2 className="h-5 w-5 animate-spin text-primary"/> : <ImageIcon className="h-5 w-5 text-muted-foreground"/> }
                                    Scene {scene.sceneNumber}: {scene.title}
                                </div>
                                </AccordionTrigger>
                                <AccordionContent className="space-y-4 pt-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                                    <div>
                                    {scene.imageDataUri ? (
                                        <Image src={scene.imageDataUri} alt={`Scene ${scene.sceneNumber} - ${scene.title}`} width={600} height={400} className="rounded-md border shadow-md aspect-video object-cover" data-ai-hint={scene.title.toLowerCase().split(' ').slice(0,2).join(' ') || "animation scene"} />
                                    ) : isGeneratingImages && imagesGeneratedCount <= index && imagesGeneratedCount < totalScenes ? ( 
                                        <div className="w-full aspect-video bg-muted rounded-md flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                                    ) : (
                                        <div className="w-full aspect-video bg-muted rounded-md flex items-center justify-center" data-ai-hint="placeholder scene"><ImageIcon className="h-12 w-12 text-muted-foreground" /></div>
                                    )}
                                    <p className="text-xs text-muted-foreground mt-1 italic">Image Prompt (English): {scene.imagePrompt}</p>
                                    </div>
                                    <div className="space-y-3">
                                    <div><h5 className="font-semibold text-md">Setting:</h5><p className="text-sm text-foreground/90">{scene.settingDescription}</p></div>
                                    {scene.charactersInScene && scene.charactersInScene.length > 0 && ( <div><h5 className="font-semibold text-md">Characters & Actions:</h5><ul className="list-disc list-inside text-sm space-y-1">{scene.charactersInScene.map((char, charIdx) => ( <li key={charIdx}><strong>{char.characterName}:</strong> {char.actionOrExpression}</li> ))}</ul></div> )}
                                    <div><h5 className="font-semibold text-md">Dialogue & Narration:</h5><div className="space-y-1 text-sm max-h-60 overflow-y-auto pr-2 rounded-md bg-muted/30 p-2">{scene.dialogueAndNarratorLines.map((line, lineIdx) => ( <p key={lineIdx}><strong>{line.characterName}:</strong> {line.line}</p>))}</div></div>
                                    </div>
                                </div>
                                </AccordionContent>
                            </AccordionItem>
                            ))}
                        </Accordion>
                    </CardContent>
                )}

                {currentSlideData && currentSlideData.imageDataUri && !mp4VideoUrl && (
                    <CardContent className="border-t pt-6">
                        <div className="flex items-center gap-3 mb-2">
                            <Film className="h-7 w-7 text-primary" />
                            <h4 className="text-xl font-semibold font-headline">Your AnimEd Video Preview</h4>
                        </div>
                        <div className="p-4 border rounded-md bg-card shadow-md overflow-hidden">
                            <Image key={currentSlideData.sceneNumber} src={currentSlideData.imageDataUri} alt={`Scene ${currentSlideData.sceneNumber} - ${currentSlideData.title}`} width={800} height={450} className="rounded-md aspect-video object-contain w-full animate-in fade-in duration-1000" data-ai-hint={currentSlideData.title.toLowerCase().split(' ').slice(0,2).join(' ') || "story slide"} />
                            <p className="text-center text-sm text-muted-foreground mt-2">Scene {currentSlideData.sceneNumber}: {currentSlideData.title}</p>
                        </div>
                    </CardContent>
                )}

                {mp4VideoUrl && (
                    <CardContent className="border-t pt-6">
                        <div className="flex items-center gap-3 mb-2">
                            <Video className="h-7 w-7 text-primary" />
                            <h4 className="text-xl font-semibold font-headline">Generated MP4 Video (Placeholder)</h4>
                        </div>
                        <div className="p-4 border rounded-md bg-card shadow-md">
                            <video controls src={mp4VideoUrl} className="w-full rounded-md aspect-video" playsInline>
                            Your browser does not support the video tag.
                            <a href={mp4VideoUrl} download target="_blank" rel="noopener noreferrer">Download Video</a>
                            </video>
                            <p className="text-sm text-muted-foreground mt-2">This is currently a placeholder video. You'll need to implement the actual MP4 generation logic in <code>/api/generate-video</code>.</p>
                        </div>
                    </CardContent>
                )}
            </Card>

            <Card className="shadow-lg">
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <Film className="h-7 w-7 text-primary"/>
                        <CardTitle className="text-xl font-headline">Master Prompt for Video Generation</CardTitle>
                    </div>
                    <CardDescription>Copy this prompt and paste it into an external AI video tool like Pika Labs, D-ID, Kling, or DeepMotion to generate your final video.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="relative">
                        <Textarea 
                            readOnly 
                            className="w-full h-64 text-sm bg-muted/30 pr-12" 
                            value={masterVideoPrompt}
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="absolute top-2 right-2"
                            onClick={() => handleCopyToClipboard(masterVideoPrompt)}
                            aria-label="Copy to clipboard"
                        >
                            <ClipboardCopy className="h-5 w-5" />
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card className="shadow-lg">
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <BotMessageSquare className="h-7 w-7 text-primary"/>
                        <CardTitle className="text-xl font-headline">Modify Your Script</CardTitle>
                    </div>
                    <CardDescription>Request changes to the script above, like in a chat.</CardDescription>
                </CardHeader>
                <form onSubmit={handleModifyScript}>
                    <CardContent>
                        <div className="relative">
                            <Textarea 
                                placeholder="e.g., 'Make the explanation simpler' or 'Add a friendly robot character named Sparky'"
                                value={modificationPrompt}
                                onChange={(e) => setModificationPrompt(e.target.value)}
                                className="pr-20"
                                disabled={isLoading}
                            />
                            <Button 
                                type="submit" 
                                size="sm" 
                                className="absolute right-2.5 top-1/2 -translate-y-1/2"
                                disabled={isLoading || !modificationPrompt.trim()}
                            >
                                {isModifyingScript ? <Loader2 className="h-4 w-4 animate-spin"/> : <Wand2 className="h-4 w-4" />}
                                <span className="ml-2 hidden sm:inline">Modify</span>
                            </Button>
                        </div>
                    </CardContent>
                </form>
            </Card>

        </div>
      )}
    </>
  );
}
