
"use client";

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { GenerateStoryAssetsOutput } from '@/ai/schemas';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Film, Download } from 'lucide-react';
import { Separator } from '../ui/separator';

interface StoryPlayerProps {
  assets: GenerateStoryAssetsOutput;
}

export function StoryPlayer({ assets }: StoryPlayerProps) {
  const { script, scenesWithImages, audioDataUri } = assets;
  const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const sceneTimeoutsRef = useRef<NodeJS.Timeout[]>([]);
  const animationFrameRef = useRef<number>();

  const currentScene = scenesWithImages[currentSceneIndex];

  // Function to clear all scheduled scene changes
  const clearTimeouts = () => {
    sceneTimeoutsRef.current.forEach(clearTimeout);
    sceneTimeoutsRef.current = [];
    if(animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
  };

  const scheduleSceneChanges = () => {
    clearTimeouts();
    let cumulativeTime = 0;
    scenesWithImages.forEach((scene, index) => {
      if (index > 0) { // Don't schedule the first scene
        const timeout = setTimeout(() => {
          setCurrentSceneIndex(index);
        }, cumulativeTime * 1000);
        sceneTimeoutsRef.current.push(timeout);
      }
      cumulativeTime += scene.durationInSeconds;
    });
    // Add a final timeout to mark the story as finished
    const finishTimeout = setTimeout(() => {
        setIsPlaying(false);
        setIsFinished(true);
    }, cumulativeTime * 1000);
    sceneTimeoutsRef.current.push(finishTimeout);
  };

  const handlePlayPause = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      clearTimeouts();
    } else {
      if (isFinished) { // If finished, restart
          handleRestart();
          return;
      }
      audioRef.current.play().catch(e => console.error("Audio play failed:", e));
      scheduleSceneChanges();
    }
    setIsPlaying(!isPlaying);
  };

  const handleRestart = () => {
    clearTimeouts();
    setCurrentSceneIndex(0);
    setIsFinished(false);
    if(audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(e => console.error("Audio play failed:", e));
    }
    scheduleSceneChanges();
    setIsPlaying(true);
  }

  const handleMuteToggle = () => {
      setIsMuted(!isMuted);
      if(audioRef.current) {
          audioRef.current.muted = !isMuted;
      }
  }

  const handleDownload = (dataUri: string, filename: string) => {
    const link = document.createElement('a');
    link.href = dataUri;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAllImages = () => {
    scenesWithImages.forEach((scene) => {
      // Sanitize title for filename
      const safeTitle = scene.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
      handleDownload(scene.imageDataUri, `scene_${scene.sceneNumber}_${safeTitle}.png`);
    });
  };

  const handleDownloadAudio = () => {
    if (audioDataUri) {
      const safeTitle = script.storyTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase();
      handleDownload(audioDataUri, `${safeTitle}_audio.wav`);
    }
  };

  useEffect(() => {
    // Cleanup on unmount
    return () => clearTimeouts();
  }, []);

  const dialogueText = currentScene.dialogueAndNarratorLines
    .map(d => d.characterName === 'Narrator' ? d.line : `${d.characterName}: ${d.line}`)
    .join('\n');

  return (
    <Card className="mt-8 shadow-lg">
      <CardHeader>
        <div className="flex items-center gap-3">
          <Film className="h-8 w-8 text-primary" />
          <CardTitle className="text-3xl">{script.storyTitle}</CardTitle>
        </div>
        <CardDescription>Your generated story is ready to play.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative w-full aspect-[9/16] bg-black rounded-lg overflow-hidden border">
          <Image
            key={currentScene.sceneNumber}
            src={currentScene.imageDataUri}
            alt={currentScene.title}
            layout="fill"
            objectFit="cover"
            className="animate-kenburns-zoom-in"
            style={{ animationDuration: `${currentScene.durationInSeconds}s` }}
          />
          {dialogueText && (
            <div key={`${currentScene.sceneNumber}-dialogue`} className="absolute bottom-0 left-0 right-0 p-4 bg-black/60 animate-slide-in-bottom">
              <p className="text-white text-center text-lg md:text-xl font-semibold whitespace-pre-wrap">
                {dialogueText}
              </p>
            </div>
          )}
          {!isPlaying && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                 <Button size="icon" className="w-20 h-20 rounded-full" onClick={handlePlayPause}>
                    {isFinished ? <RotateCcw className="w-10 h-10" /> : <Play className="w-10 h-10" />}
                </Button>
            </div>
          )}
        </div>
        <div className="flex items-center justify-center gap-4">
            <Button variant="ghost" size="icon" onClick={handlePlayPause}>
                {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={handleRestart}>
                <RotateCcw className="w-6 h-6" />
            </Button>
             <Button variant="ghost" size="icon" onClick={handleMuteToggle}>
                {isMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
            </Button>
        </div>

        <Separator className="my-4" />
        
        <div className="space-y-3 text-center">
            <h3 className="text-xl font-semibold">Animation Assets</h3>
            <p className="text-sm text-muted-foreground">
                Download the generated assets to use in an animation tool or video editor.
            </p>
            <div className="flex justify-center gap-4">
                <Button onClick={handleDownloadAllImages}>
                    <Download className="mr-2 h-4 w-4" />
                    Download All Images
                </Button>
                {audioDataUri && (
                    <Button onClick={handleDownloadAudio}>
                        <Download className="mr-2 h-4 w-4" />
                        Download Audio
                    </Button>
                )}
            </div>
        </div>

        {audioDataUri && <audio ref={audioRef} src={audioDataUri} preload="auto" muted={isMuted} onPlay={()=> setIsPlaying(true)} onPause={()=> setIsPlaying(false)} />}
      </CardContent>
    </Card>
  );
}
