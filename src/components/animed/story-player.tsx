"use client";

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { type GenerateStoryAssetsOutput, type Scene } from '@/ai/schemas';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Play, Pause, Volume2, VolumeX, Download } from 'lucide-react';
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
  const progressTimerRef = useRef<NodeJS.Timeout | null>(null);

  const { script, scenesWithImages, audioDataUri } = storyAssets;
  const totalDuration = script.scenes.reduce((acc, scene) => acc + scene.durationInSeconds, 0);
  const currentScene = scenesWithImages[currentSceneIndex];

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    };
  }, []);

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
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentSceneIndex(0);
      setCurrentTime(0);
      if(audio) audio.currentTime = 0;
    };

    if (isPlaying) {
      audio.addEventListener('timeupdate', handleTimeUpdate);
      audio.addEventListener('ended', handleEnded);
    }

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [isPlaying, currentSceneIndex, script.scenes]);

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
    } else {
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
  
  const handleDownload = (url: string | null, fileName: string) => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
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
          <Image
            key={currentScene.sceneNumber}
            src={currentScene.imageDataUri}
            alt={currentScene.title}
            layout="fill"
            objectFit="cover"
            className="transition-transform ease-linear"
            style={{
              transform: isPlaying ? 'scale(1.1)' : 'scale(1)',
              transitionDuration: `${currentScene.durationInSeconds}s`
            }}
          />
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
                <div className="w-10 h-10" />
            </div>
        </div>

        <div className="p-4 border-t bg-card">
            <h3 className="font-bold mb-3 text-center text-lg">Download Story Assets</h3>
            <div className="flex flex-col gap-2">
                <Button variant="outline" onClick={() => handleDownload(audioDataUri, `${script.storyTitle.replace(/\s/g, '_')}_audio.wav`)} disabled={!audioDataUri}>
                    <Download className="mr-2 h-4 w-4" /> Download Full Audio
                </Button>
                {scenesWithImages.map(scene => (
                     <Button key={scene.sceneNumber} variant="outline" onClick={() => handleDownload(scene.imageDataUri, `${script.storyTitle.replace(/\s/g, '_')}_scene_${scene.sceneNumber}.png`)}>
                        <Download className="mr-2 h-4 w-4" /> Download Scene {scene.sceneNumber} Image
                    </Button>
                ))}
            </div>
        </div>

        {audioDataUri && (
          <audio ref={audioRef} src={audioDataUri} muted={isMuted} onEnded={() => setIsPlaying(false)} />
        )}
      </CardContent>
    </Card>
  );
}
