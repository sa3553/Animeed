"use client";

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { type GenerateStoryAssetsOutput } from '@/ai/schemas';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Play, Pause, Volume2, VolumeX } from 'lucide-react';
import { Progress } from '../ui/progress';

interface StoryPlayerProps {
  storyAssets: GenerateStoryAssetsOutput;
}

const formatTime = (timeInSeconds: number) => {
  const minutes = Math.floor(timeInSeconds / 60);
  const seconds = Math.floor(timeInSeconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export function StoryPlayer({ storyAssets }: StoryPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  
  const audioRef = useRef<HTMLAudioElement>(null);

  const { script, scenesWithImages, audioDataUri } = storyAssets;
  const totalDuration = script.scenes.reduce((acc, scene) => acc + scene.durationInSeconds, 0);
  const currentScene = scenesWithImages[currentSceneIndex];

  // This effect is to reset the state when new story assets are provided.
  useEffect(() => {
    setIsPlaying(false);
    setCurrentSceneIndex(0);
    setCurrentTime(0);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.pause();
    }
  }, [storyAssets]);


  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);

      let cumulativeTime = 0;
      for (let i = 0; i < script.scenes.length; i++) {
        cumulativeTime += script.scenes[i].durationInSeconds;
        if (audio.currentTime < cumulativeTime) {
          if (i !== currentSceneIndex) {
            setCurrentSceneIndex(i);
          }
          return;
        }
      }
      // If loop finishes and we are still playing, it means we are on the last scene
      if (audio.currentTime >= totalDuration) {
          setCurrentSceneIndex(script.scenes.length - 1);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(totalDuration);
      if(audio) audio.currentTime = totalDuration;
    };

    if (isPlaying) {
      audio.addEventListener('timeupdate', handleTimeUpdate);
      audio.addEventListener('ended', handleEnded);
    } else {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    }

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [isPlaying, currentSceneIndex, script.scenes, totalDuration]);

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
    } else {
      // If the story ended, restart from beginning
      if (audio.currentTime >= totalDuration) {
        audio.currentTime = 0;
        setCurrentSceneIndex(0);
      }
      audio.play();
    }
    setIsPlaying(!isPlaying);
  };
  
  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !isMuted;
    setIsMuted(!isMuted);
  };
  
  if (!currentScene) {
    return <p>Loading story...</p>;
  }
  
  return (
    <Card className="w-full max-w-lg mx-auto shadow-2xl overflow-hidden mt-8">
      <CardHeader>
        <CardTitle className="text-center">{script.storyTitle}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="aspect-[9/16] relative bg-black overflow-hidden group">
          {scenesWithImages.map((scene, index) => {
            const isActive = index === currentSceneIndex;
            return (
              <Image
                key={scene.sceneNumber}
                src={scene.imageDataUri}
                alt={scene.title}
                layout="fill"
                objectFit="cover"
                className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${isActive ? 'opacity-100' : 'opacity-0'}`}
                style={{
                  transform: isActive && isPlaying ? 'scale(1.1)' : 'scale(1)',
                  transitionProperty: 'transform, opacity',
                  transitionDuration: isActive ? `${scene.durationInSeconds}s, 1s` : '1s',
                  transitionTimingFunction: 'linear, ease-in-out',
                }}
              />
            );
          })}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          
           <div className={`absolute bottom-4 left-4 right-4 p-4 bg-black/50 backdrop-blur-sm rounded-lg text-white transition-all duration-500 ease-out transform ${isPlaying ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'}`}>
            <p className="font-bold text-lg">{currentScene.dialogueAndNarratorLines[0]?.characterName || 'Narrator'}</p>
            <p className="text-base">{currentScene.dialogueAndNarratorLines.map(line => line.line).join(' ')}</p>
          </div>
        </div>

        <div className="p-4 bg-muted/50 space-y-3">
            <Progress value={(currentTime / totalDuration) * 100} className="h-2" />
            <div className="flex justify-between items-center text-sm text-muted-foreground">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(totalDuration)}</span>
            </div>
            <div className="flex items-center justify-center gap-4">
                <Button variant="ghost" size="icon" onClick={toggleMute} className="rounded-full">
                    {isMuted ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
                </Button>
                <Button variant="default" size="icon" onClick={togglePlayPause} className="h-16 w-16 rounded-full shadow-lg">
                    {isPlaying ? <Pause className="h-8 w-8" /> : <Play className="h-8 w-8" />}
                </Button>
                 {/* This div is a spacer to balance the layout */}
                <div className="w-10 h-10" />
            </div>
        </div>

        {audioDataUri && (
          <audio ref={audioRef} src={audioDataUri} muted={isMuted} />
        )}
      </CardContent>
    </Card>
  );
}
