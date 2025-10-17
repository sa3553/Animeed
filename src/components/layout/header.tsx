import { Sparkles } from 'lucide-react';

export function Header() {
  return (
    <header className="py-6 bg-primary shadow-md">
      <div className="container mx-auto px-4 flex items-center gap-3">
        <Sparkles className="h-10 w-10 text-accent" />
        <h1 className="text-4xl font-bold text-primary-foreground">Masu AI</h1>
      </div>
    </header>
  );
}
