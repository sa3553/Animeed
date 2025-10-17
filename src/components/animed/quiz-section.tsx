"use client";

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { HelpCircle, Loader2, PlayCircle, RefreshCcw } from 'lucide-react';
import type { GenerateEducationalScriptOutput, QuizQuestion } from '@/ai/schemas';
import { generateQuiz } from '@/ai/flows/generate-quiz-flow';

interface QuizSectionProps {
  script: GenerateEducationalScriptOutput | null;
  languageCode: string;
}

export function QuizSection({ script, languageCode }: QuizSectionProps) {
  const { toast } = useToast();
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, number | null>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleGenerate = async () => {
    if (!script) {
      toast({ title: 'No Script', description: 'Generate a video first.' });
      return;
    }
    setIsGenerating(true);
    setIsSubmitted(false);
    try {
      const res = await generateQuiz({ script, languageCode, numQuestions: 5 });
      setQuestions(res.questions);
      setAnswers({});
    } catch (e) {
      toast({ title: 'Quiz Error', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setIsGenerating(false);
    }
  };

  const score = () => {
    if (!questions) return 0;
    return questions.reduce((acc, q, idx) => (answers[idx] === q.answerIndex ? acc + 1 : acc), 0);
  };

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <div className="flex items-center gap-3">
          <HelpCircle className="h-8 w-8 text-primary" />
          <CardTitle className="text-3xl">Test Your Knowledge!</CardTitle>
        </div>
        <CardDescription>Generate a quiz from your latest script.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center gap-3">
          <Button onClick={handleGenerate} disabled={!script || isGenerating}>
            {isGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
            {questions ? 'Regenerate Quiz' : 'Generate Quiz'}
          </Button>
          {questions && (
            <Button variant="outline" onClick={() => { setQuestions(null); setAnswers({}); setIsSubmitted(false); }}>
              <RefreshCcw className="mr-2 h-4 w-4" />
              Reset
            </Button>
          )}
        </div>

        {!questions && (
          <p className="text-muted-foreground">{script ? 'Click Generate to create a quiz.' : 'Generate a video first to unlock the quiz.'}</p>
        )}

        {questions && (
          <div className="space-y-6">
            {questions.map((q, idx) => (
              <div key={idx} className="p-4 rounded-lg border bg-card">
                <p className="font-medium mb-3">Q{idx + 1}. {q.question}</p>
                <RadioGroup
                  value={answers[idx]?.toString() ?? ''}
                  onValueChange={(val) => setAnswers((prev) => ({ ...prev, [idx]: Number(val) }))}
                  className="space-y-2"
                >
                  {q.options.map((opt, oIdx) => {
                    const selected = answers[idx] === oIdx;
                    const correct = isSubmitted && oIdx === q.answerIndex;
                    const incorrect = isSubmitted && selected && oIdx !== q.answerIndex;
                    return (
                      <div key={oIdx} className={`flex items-center gap-2 p-2 rounded-md ${correct ? 'bg-green-100' : ''} ${incorrect ? 'bg-red-100' : ''}`}>
                        <RadioGroupItem id={`q${idx}-o${oIdx}`} value={oIdx.toString()} disabled={isSubmitted} />
                        <Label htmlFor={`q${idx}-o${oIdx}`}>{opt}</Label>
                      </div>
                    );
                  })}
                </RadioGroup>
                {isSubmitted && (
                  <p className="mt-2 text-sm text-muted-foreground">{q.explanation}</p>
                )}
              </div>
            ))}

            {!isSubmitted ? (
              <Button
                onClick={() => {
                  if (questions.some((_, i) => answers[i] == null)) {
                    toast({ title: 'Incomplete', description: 'Please answer all questions.' });
                    return;
                  }
                  setIsSubmitted(true);
                  const s = score();
                  toast({ title: 'Quiz Submitted', description: `Score: ${s}/${questions.length}` });
                }}
              >
                Submit
              </Button>
            ) : (
              <div className="text-sm text-muted-foreground">Score: {score()}/{questions.length}</div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
