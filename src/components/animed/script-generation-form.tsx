
"use client";

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { generateEducationalScript, type GenerateEducationalScriptOutput, type Scene } from '@/ai/flows/generate-educational-script';
import { generateVoiceOver } from '@/ai/flows/generate-voice-over-flow';
import { generateSceneImage } from '@/ai/flows/generate-scene-image-flow';
import { Loader2, PencilLine, Volume2, Image as ImageIcon, Film, CheckCircle, HelpCircle, FileText, MessageSquare, Video } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

const storyStyles = ["Pushpa", "Baahubali", "Sci-fi", "Anime", "Mythological"] as const;
const inputTypes = ["question", "script", "answer"] as const;

const formSchema = z.object({
  inputType: z.enum(inputTypes, { required_error: "Please select an input type."}),
  question: z.string().max(200, { message: "Topic/Question must be at most 200 characters." }).optional(),
  style: z.enum(storyStyles),
  userScript: z.string().optional(),
  userAnswer: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.inputType === 'question') {
    if (!data.question || data.question.trim().length === 0) {
       ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Topic/Question cannot be empty.",
        path: ['question'],
      });
    } else if (data.question.length < 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Topic/Question must be at least 10 characters.",
        path: ['question'],
      });
    }
  }
  if (data.inputType === 'script') {
    if (!data.userScript || data.userScript.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Script cannot be empty if 'Provide Script' is selected.",
        path: ['userScript'],
      });
    }
  }
  if (data.inputType === 'answer') {
    if (!data.userAnswer || data.userAnswer.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Answer cannot be empty if 'Provide Answer' is selected.",
        path: ['userAnswer'],
      });
    }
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

const SLIDESHOW_INTERVAL = 3000; // 3 seconds per slide

export function ScriptGenerationForm({ selectedLanguage }: ScriptGenerationFormProps) {
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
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

  const { toast } = useToast();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      inputType: 'question',
      question: '',
      style: 'Anime',
      userScript: '',
      userAnswer: '',
    },
  });

  const watchedInputType = form.watch('inputType');

  const constructFullTextFromScenes = (scenes: Scene[]): string => {
    return scenes.map(scene => {
      const sceneTexts: string[] = [scene.title, scene.settingDescription];
      scene.dialogueAndNarratorLines.forEach(line => {
        sceneTexts.push(`${line.characterName}: ${line.line}`);
      });
      return sceneTexts.join('\n');
    }).join('\n\n---\n\n');
  };

  const handleGenerateVoice = async (scenes: Scene[]) => {
    if (!scenes || scenes.length === 0) {
      toast({ title: "Audio Generation Skipped", description: "No script content to generate voice-over.", variant: "default" });
      return;
    }
    setIsGeneratingAudio(true);
    setAudioUrl(null);
    const fullScriptText = constructFullTextFromScenes(scenes);

    try {
      const voiceResult = await generateVoiceOver({ 
        scriptText: fullScriptText,
        languageCode: selectedLanguage 
      });
      setAudioUrl(voiceResult.audioDataUri);
      toast({
        title: "Voice Generated!",
        description: `${voiceResult.progress} (Language: ${selectedLanguage.toUpperCase()})`,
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
  }, [currentSlideImageIndex, storyboardScenes, storyboardScenes.length, isPreparingSlideshow, isGeneratingAudio, isGeneratingImages, isGeneratingScript, isGeneratingMp4]);


  const onSubmit: SubmitHandler<FormValues> = async (data) => {
    setIsGeneratingScript(true);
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

    try {
      const result = await generateEducationalScript({
        question: data.inputType === 'question' ? data.question : undefined,
        userProvidedScript: data.inputType === 'script' ? data.userScript : undefined,
        userProvidedAnswerText: data.inputType === 'answer' ? data.userAnswer : undefined,
        style: data.style,
        languageCode: selectedLanguage,
      });
      setScriptOutput(result);
      toast({
        title: "Script Generated!",
        description: `${result.progress} (Language: ${selectedLanguage.toUpperCase()})`,
      });
      setIsGeneratingScript(false); 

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
    } catch (error) {
      console.error("Error during generation pipeline:", error);
      toast({
        title: "Generation Error",
        description: (error as Error).message || "An error occurred during the generation process.",
        variant: "destructive",
      });
      setIsGeneratingScript(false);
      setIsGeneratingImages(false);
      setIsGeneratingAudio(false);
      setIsPreparingSlideshow(false);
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
          scenes: storyboardScenes.map(s => ({ title: s.title, imagePrompt: s.imagePrompt, imageDataUri: s.imageDataUri })), // Send necessary scene data
          audioDataUri: audioUrl,
          storyTitle: scriptOutput.storyTitle,
          languageCode: selectedLanguage,
          style: form.getValues('style'), // Send style as well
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
      setMp4VideoUrl(null); // Clear any old URL
    } finally {
      setIsGeneratingMp4(false);
    }
  };
  
  const isLoadingPipeline = isGeneratingScript || isGeneratingImages || isGeneratingAudio || isPreparingSlideshow;
  const isLoading = isLoadingPipeline || isGeneratingMp4;
  const totalScenes = scriptOutput?.scenes?.length || 0;
  const currentSlideData = currentSlideImageIndex !== null && storyboardScenes.length > 0 ? storyboardScenes[currentSlideImageIndex] : null;
  const allCoreAssetsGenerated = scriptOutput && audioUrl && storyboardScenes.length > 0 && storyboardScenes.every(s => s.imageGenerated || s.imageError) && !isLoadingPipeline;


  let buttonText = 'Generate Storyboard, Voice & Video Preview';
  if (isGeneratingScript) {
    buttonText = 'Generating Script...';
  } else if (isGeneratingImages) {
    buttonText = `Generating Images (${imagesGeneratedCount}/${totalScenes})...`;
  } else if (isGeneratingAudio) {
    buttonText = 'Generating Voice...';
  } else if (isPreparingSlideshow) {
    buttonText = 'Preparing Video Preview...';
  }

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <div className="flex items-center gap-3">
          <PencilLine className="h-8 w-8 text-primary" />
          <CardTitle className="text-3xl">Create Your Storyboard</CardTitle>
        </div>
        <CardDescription>Select your input method, enter details, and choose a style to generate an educational script, scene images, voice-over, and a video preview in your chosen language. You can then attempt to generate an MP4 video (experimental).</CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="space-y-6">
            <FormField
              control={form.control}
              name="inputType"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel className="text-lg">How would you like to provide content?</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="flex flex-col space-y-2 sm:flex-row sm:space-y-0 sm:space-x-4"
                    >
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="question" />
                        </FormControl>
                        <FormLabel className="font-normal text-base flex items-center gap-2">
                          <HelpCircle className="h-5 w-5 text-primary" /> Ask a Question / Topic
                        </FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="script" />
                        </FormControl>
                        <FormLabel className="font-normal text-base flex items-center gap-2">
                           <FileText className="h-5 w-5 text-primary" /> Provide Full Script
                        </FormLabel>
                      </FormItem>
                      <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                          <RadioGroupItem value="answer" />
                        </FormControl>
                        <FormLabel className="font-normal text-base flex items-center gap-2">
                          <MessageSquare className="h-5 w-5 text-primary" /> Provide Answer Text
                        </FormLabel>
                      </FormItem>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {watchedInputType === 'question' && (
              <FormField
                control={form.control}
                name="question"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-lg">Your Question / Topic</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., How does photosynthesis work?" {...field} className="text-base" />
                    </FormControl>
                    <FormDescription>The AI will generate a script based on this.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {watchedInputType === 'script' && (
              <FormField
                control={form.control}
                name="userScript"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-lg">Your Full Script</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Paste your full script here. The AI will structure it into scenes, generate image prompts, and apply the selected style." {...field} className="text-base min-h-[150px]" />
                    </FormControl>
                    <FormDescription>Ensure your script is detailed. The AI will adapt it to the chosen style and language.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {watchedInputType === 'answer' && (
              <FormField
                control={form.control}
                name="userAnswer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-lg">Your Answer Text</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Provide the educational content/answer here. The AI will transform this into an engaging script." {...field} className="text-base min-h-[150px]" />
                    </FormControl>
                    <FormDescription>The AI will create characters, dialogue, and scenes based on this answer, in the chosen style and language.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
          <CardFooter className="flex-col space-y-4">
            <Button type="submit" disabled={isLoading} size="lg" className="w-full text-lg">
              {isLoadingPipeline && !isGeneratingMp4 ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}
              {buttonText}
            </Button>
             {allCoreAssetsGenerated && (
              <Button 
                type="button" 
                onClick={handleGenerateMp4} 
                disabled={isGeneratingMp4 || isLoadingPipeline} 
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

      {scriptOutput && (
        <CardContent className="mt-6 border-t pt-6 space-y-6">
          <div>
            <h3 className="text-2xl font-semibold mb-1 font-headline">{scriptOutput.storyTitle || "Generated Story"}</h3>
            <p className="text-sm text-muted-foreground mb-4 italic">{scriptOutput.progress} (Language: {selectedLanguage.toUpperCase()})</p>
          </div>

          {audioUrl && (
            <div className="border-b pb-6 mb-6">
              <div className="flex items-center gap-3 mb-2">
                <Volume2 className="h-7 w-7 text-primary" />
                <h4 className="text-xl font-semibold font-headline">Full Story Voice Output (Language: {selectedLanguage.toUpperCase()})</h4>
              </div>
              <audio controls src={audioUrl} className="w-full">
                Your browser does not support the audio element.
              </audio>
            </div>
          )}
          
          {storyboardScenes.length > 0 && (
            <div className="border-b pb-6 mb-6">
              <div className="flex items-center gap-3 mb-2">
                 <ImageIcon className="h-7 w-7 text-primary" />
                <h4 className="text-xl font-semibold font-headline">Storyboard Scenes (Language: {selectedLanguage.toUpperCase()})</h4>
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
                            <Image
                              src={scene.imageDataUri}
                              alt={`Scene ${scene.sceneNumber} - ${scene.title}`}
                              width={600}
                              height={400}
                              className="rounded-md border shadow-md aspect-video object-cover"
                              data-ai-hint={scene.title.toLowerCase().split(' ').slice(0,2).join(' ') || "animation scene"}
                            />
                          ) : isGeneratingImages && imagesGeneratedCount <= index && imagesGeneratedCount < totalScenes ? ( 
                             <div className="w-full aspect-video bg-muted rounded-md flex items-center justify-center">
                               <Loader2 className="h-8 w-8 animate-spin text-primary" />
                             </div>
                          ) : (
                            <div className="w-full aspect-video bg-muted rounded-md flex items-center justify-center" data-ai-hint="placeholder scene">
                               <ImageIcon className="h-12 w-12 text-muted-foreground" />
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground mt-1 italic">Image Prompt (English): {scene.imagePrompt}</p>
                        </div>
                        <div className="space-y-3">
                          <div>
                            <h5 className="font-semibold text-md">Setting:</h5>
                            <p className="text-sm text-foreground/90">{scene.settingDescription}</p>
                          </div>
                          {scene.charactersInScene && scene.charactersInScene.length > 0 && (
                            <div>
                              <h5 className="font-semibold text-md">Characters & Actions:</h5>
                              <ul className="list-disc list-inside text-sm space-y-1">
                                {scene.charactersInScene.map((char, charIdx) => (
                                  <li key={charIdx}><strong>{char.characterName}:</strong> {char.actionOrExpression}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <div>
                            <h5 className="font-semibold text-md">Dialogue & Narration:</h5>
                            <div className="space-y-1 text-sm max-h-60 overflow-y-auto pr-2 rounded-md bg-muted/30 p-2">
                              {scene.dialogueAndNarratorLines.map((line, lineIdx) => (
                                <p key={lineIdx}><strong>{line.characterName}:</strong> {line.line}</p>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          )}

          {currentSlideData && currentSlideData.imageDataUri && !mp4VideoUrl && (
            <div>
              <div className="flex items-center gap-3 mb-2">
                <Film className="h-7 w-7 text-primary" />
                <h4 className="text-xl font-semibold font-headline">
                  Your AnimEd Video Preview (Scene {currentSlideData.sceneNumber} of {storyboardScenes.length} - Language: {selectedLanguage.toUpperCase()})
                </h4>
              </div>
              <div className="p-4 border rounded-md bg-card shadow-md overflow-hidden">
                <Image
                  key={currentSlideData.sceneNumber} 
                  src={currentSlideData.imageDataUri}
                  alt={`Scene ${currentSlideData.sceneNumber} - ${currentSlideData.title}`}
                  width={800}
                  height={450}
                  className="rounded-md aspect-video object-contain w-full animate-in fade-in duration-1000"
                  data-ai-hint={currentSlideData.title.toLowerCase().split(' ').slice(0,2).join(' ') || "story slide"}
                />
                 <p className="text-center text-sm text-muted-foreground mt-2">
                  Title: {currentSlideData.title}
                </p>
              </div>
            </div>
          )}

          {mp4VideoUrl && (
            <div className="border-t pt-6 mt-6">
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
            </div>
          )}
          
          {(!storyboardScenes.length && !audioUrl && currentSlideImageIndex === null && !isLoading && !mp4VideoUrl) && (
             <p className="text-muted-foreground text-center py-4">
              Your generated storyboard, voice, and video preview will appear here.
            </p>
          )}

        </CardContent>
      )}
    </Card>
  );
}

    