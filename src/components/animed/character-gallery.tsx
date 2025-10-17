"use client";

import { useState } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { UsersRound, CheckCircle2 } from 'lucide-react';

export interface Character {
  id: string;
  name: string;
  imageUrl: string;
  dataAiHint: string;
}

const characters: Character[] = [
  { id: 'char1', name: 'Hiroto', imageUrl: 'https://placehold.co/150x150.png', dataAiHint: 'boy hero' },
  { id: 'char2', name: 'Aiko', imageUrl: 'https://placehold.co/150x150.png', dataAiHint: 'girl magical' },
  { id: 'char3', name: 'MechaZero', imageUrl: 'https://placehold.co/150x150.png', dataAiHint: 'robot futuristic' },
  { id: 'char4', name: 'Kenji', imageUrl: 'https://placehold.co/150x150.png', dataAiHint: 'warrior strong' },
  { id: 'char5', name: 'Yumi', imageUrl: 'https://placehold.co/150x150.png', dataAiHint: 'student smart' },
  { id: 'char6', name: 'Sensei', imageUrl: 'https://placehold.co/150x150.png', dataAiHint: 'teacher wise' },
];

interface CharacterGalleryProps {
  selectedCharacterId?: string;
  onSelectHint?: (hint: string) => void;
  onSelectId?: (id: string) => void;
}

export function CharacterGallery({ selectedCharacterId: controlledId, onSelectHint, onSelectId }: CharacterGalleryProps) {
  const [uncontrolledId, setUncontrolledId] = useState<string | null>(controlledId ?? characters[0].id);
  const selectedCharacterId = controlledId ?? uncontrolledId;

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <div className="flex items-center gap-3">
          <UsersRound className="h-8 w-8 text-primary" />
          <CardTitle className="text-3xl">Choose Your Character</CardTitle>
        </div>
        <CardDescription>Select an avatar for your video.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {characters.map((character) => (
            <div
              key={character.id}
              className={cn(
                "relative cursor-pointer rounded-lg border-2 p-2 transition-all duration-200 ease-in-out hover:shadow-xl",
                selectedCharacterId === character.id ? 'border-primary scale-105 shadow-2xl ring-2 ring-primary' : 'border-transparent hover:border-accent'
              )}
              onClick={() => {
                setUncontrolledId(character.id);
                onSelectId?.(character.id);
                onSelectHint?.(character.dataAiHint);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { setUncontrolledId(character.id); onSelectId?.(character.id); onSelectHint?.(character.dataAiHint); } }}
              aria-pressed={selectedCharacterId === character.id}
              aria-label={`Select character ${character.name}`}
            >
              <Image
                src={character.imageUrl}
                alt={character.name}
                width={150}
                height={150}
                className="rounded-md aspect-square object-cover"
                data-ai-hint={character.dataAiHint}
              />
              <p className="mt-2 text-center text-sm font-medium text-foreground">{character.name}</p>
              {selectedCharacterId === character.id && (
                <div className="absolute top-1 right-1 bg-primary rounded-full p-0.5">
                  <CheckCircle2 className="h-5 w-5 text-primary-foreground" />
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
