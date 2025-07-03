"use client";

import { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Play, Pause, RotateCcw, Film } from 'lucide-react';
import type { Scene } from '@/ai/schemas';
import { Progress } from '@/components/ui/progress';

interface SceneWithImage extends Scene {
  imageDataUri: string;
}

interface StoryPlayerProps {
  storyTitle: string;
  scenes: SceneWithImage[];
  audioDataUri: string | null;
  useSubtitles: boolean;
}

export function StoryPlayer({ storyTitle, scenes, audioDataUri, useSubtitles }: StoryPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [currentSubtitle, setCurrentSubtitle] = useState('');

  const totalDuration = scenes.reduce((acc, scene) => acc + scene.durationInSeconds, 0);

  const updatePlayerState = useCallback((time: number, duration: number) => {
    if (duration > 0) {
      setProgress((time / duration) * 100);
    }
    
    let elapsedTime = 0;
    let sceneStartTime = 0;
    for (let i = 0; i < scenes.length; i++) {
      sceneStartTime = elapsedTime;
      elapsedTime += scenes[i].durationInSeconds;
      if (time < elapsedTime) {
        setCurrentSceneIndex(i);
        
        // Subtitle logic
        const scene = scenes[i];
        const timeIntoScene = time - sceneStartTime;
        const validLines = scene.dialogueAndNarratorLines.filter(d => d.line && d.line.trim() !== '');
        if (validLines.length > 0) {
            const timePerLine = scene.durationInSeconds / validLines.length;
            const lineIndex = Math.floor(timeIntoScene / timePerLine);
            if (lineIndex >= 0 && lineIndex < validLines.length) {
                const dialogue = validLines[lineIndex];
                setCurrentSubtitle(dialogue.characterName === 'Narrator' ? dialogue.line : `${dialogue.characterName}: ${dialogue.line}`);
            } else {
                setCurrentSubtitle('');
            }
        } else {
            setCurrentSubtitle('');
        }
        return;
      }
    }
    setCurrentSceneIndex(scenes.length - 1);
  }, [scenes]);

  const stopEverything = () => {
    setIsPlaying(false);
    if(audioRef.current) audioRef.current.pause();
    if(timerRef.current) clearInterval(timerRef.current);
  }

  const resetState = () => {
    stopEverything();
    setCurrentTime(0);
    setProgress(0);
    setCurrentSceneIndex(0);
    setCurrentSubtitle('');
    if(audioRef.current) audioRef.current.currentTime = 0;
  };
  
  // Audio-driven playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audioDataUri || !audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onEnded = () => resetState();

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
    };
  }, [audioDataUri]);

  // Timer-driven (subtitle only) playback
  useEffect(() => {
    if (isPlaying && useSubtitles) {
        timerRef.current = setInterval(() => {
            setCurrentTime(prevTime => {
                const newTime = prevTime + 0.1;
                if (newTime >= totalDuration) {
                    resetState();
                    return totalDuration;
                }
                return newTime;
            });
        }, 100);
    }
    return () => {
        if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [isPlaying, useSubtitles, totalDuration]);

  // Update UI based on currentTime (from either source)
  useEffect(() => {
    updatePlayerState(currentTime, totalDuration);
  }, [currentTime, totalDuration, updatePlayerState]);


  const togglePlayPause = () => {
    if (audioDataUri && audioRef.current) {
        isPlaying ? audioRef.current.pause() : audioRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };
  
  const restart = () => {
    resetState();
    // Use a timeout to ensure state is reset before playing
    setTimeout(() => {
        setIsPlaying(true);
        if (audioDataUri && audioRef.current) {
            audioRef.current.play();
        }
    }, 50);
  };

  const currentScene = scenes[currentSceneIndex];

  const imageAnimationStyle = isPlaying
    ? { animation: `kenburns-zoom-in ${currentScene?.durationInSeconds || 7}s ease-out forwards` }
    : {};

  return (
    <Card className="mt-8 shadow-lg">
      <CardHeader>
        <div className="flex items-center gap-3">
          <Film className="h-8 w-8 text-primary" />
          <CardTitle className="text-3xl">{storyTitle}</CardTitle>
        </div>
        <CardDescription>Your generated story. Press play to begin.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative w-full aspect-[9/16] bg-black rounded-lg overflow-hidden border">
          {currentScene && (
            <Image 
                src={currentScene.imageDataUri} 
                alt={currentScene.title} 
                layout="fill" 
                objectFit="cover" 
                className="transition-opacity duration-300 ease-in-out" 
                key={currentScene.sceneNumber}
                style={imageAnimationStyle}
             />
          )}
          {currentSubtitle && (
            <div className="absolute bottom-5 left-5 right-5 p-2 bg-black/70 rounded-md text-center">
              <p className="text-white text-lg font-semibold">{currentSubtitle}</p>
            </div>
          )}
        </div>
        
        {audioDataUri && <audio ref={audioRef} src={audioDataUri} preload="auto" className="hidden" />}

        <div className="mt-4 space-y-3">
            <Progress value={progress} />
            <div className="flex items-center justify-center gap-4">
                <Button onClick={togglePlayPause} size="lg">
                    {isPlaying ? <Pause className="mr-2 h-5 w-5" /> : <Play className="mr-2 h-5 w-5" />}
                    {isPlaying ? 'Pause' : 'Play'}
                </Button>
                <Button onClick={restart} size="lg" variant="outline">
                    <RotateCcw className="mr-2 h-5 w-5" />
                    Restart
                </Button>
            </div>
        </div>

      </CardContent>
    </Card>
  );
}
