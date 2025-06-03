
"use client";

import { Header } from '@/components/layout/header';
import { ScriptGenerationForm } from '@/components/animed/script-generation-form';
import { CharacterGallery } from '@/components/animed/character-gallery';
import { LanguageSelector } from '@/components/animed/language-selector';
import { QuizSection } from '@/components/animed/quiz-section';
import React, { useState, useEffect } from 'react';

export default function HomePage() {
  const [currentYear, setCurrentYear] = useState<number | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<string>('en');

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col" suppressHydrationWarning={true}>
      <Header />
      <main className="flex-grow container mx-auto px-4 py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">
          <div className="lg:col-span-2 space-y-8 lg:space-y-12">
            <ScriptGenerationForm selectedLanguage={selectedLanguage} />
          </div>
          <div className="space-y-8 lg:space-y-12">
            <CharacterGallery />
            <LanguageSelector selectedLanguage={selectedLanguage} onLanguageChange={setSelectedLanguage} />
          </div>
           <div className="lg:col-span-3 space-y-8 lg:space-y-12"> {/* Quiz Section spans full width below */}
            <QuizSection />
          </div>
        </div>
      </main>
      <footer className="py-6 text-center text-muted-foreground">
        {currentYear !== null ? (
          <p>&copy; {currentYear} AnimEd. All rights reserved.</p>
        ) : (
          <p>&copy; AnimEd. All rights reserved.</p>
        )}
      </footer>
    </div>
  );
}
