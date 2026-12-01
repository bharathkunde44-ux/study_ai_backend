import type {
  IQuizProvider,
  QuizGenerationRequest,
  QuizGenerationResult,
  QuizQuestion,
} from '../../core/types';

export class GeminiQuizProvider implements IQuizProvider {
  name = 'gemini';
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model: string = 'gemini-3-flash-preview') {
    this.apiKey = apiKey;
    this.model = model;
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async generateQuiz(request: QuizGenerationRequest): Promise<QuizGenerationResult> {
    if (!this.isAvailable()) {
      throw new Error('GEMINI_API_KEY is missing or unconfigured.');
    }

    const count = request.count || 5;
    const difficulty = request.difficulty || 'Medium';
    const questionType = request.questionType || 'MCQ';
    const topic = request.topic || request.materialName?.replace(/\.[^/.]+$/, '') || 'General Knowledge';
    const content = request.materialContent ? request.materialContent.slice(0, 15000) : '';

    const prompt = `You are an expert exam creator. Generate a strict JSON quiz with exactly ${count} questions testing concepts on "${topic}".

DIFFICULTY: ${difficulty}
QUESTION TYPE: ${questionType}

REQUIREMENTS:
1. Every question must test real concepts with clarity.
2. For MCQ: provide exactly 4 options ("A) ...", "B) ...", "C) ...", "D) ...").
3. For True/False: provide exactly 2 options ("True", "False").
4. "correctIndex" MUST be the 0-indexed integer (0 for A/True, 1 for B/False, 2 for C, 3 for D).
5. "explanation" MUST explain why the correct option is right.
6. "sourceConcept" MUST name the specific subtopic.
7. Return ONLY a valid JSON array of question objects without extra text or markdown formatting.

JSON SCHEMA:
[
  {
    "id": "q1",
    "question": "Question text?",
    "options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],
    "correctIndex": 0,
    "explanation": "Detailed explanation.",
    "sourceConcept": "Concept Name"
  }
]

${content ? `CONTEXT DOCUMENT:\n${content}` : ''}`;

    const modelsToTry = Array.from(new Set([this.model, 'gemini-3-flash-preview', 'gemini-3.5-flash']));
    let lastError: Error | null = null;

    for (const currentModel of modelsToTry) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${this.apiKey}`;
        const payload = {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const err = await res.text();
          throw new Error(`Gemini Quiz error (${res.status}): ${err}`);
        }

        const data = await res.json();
        const candidate = data.candidates?.[0];
        const parts = candidate?.content?.parts;
        const rawJson = Array.isArray(parts)
          ? parts.filter((p: any) => !p.thought && p.text).map((p: any) => p.text).join('')
          : candidate?.content?.parts?.[0]?.text || '[]';

        const cleaned = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

        let questions: QuizQuestion[] = [];
        try {
          const parsed = JSON.parse(cleaned);
          const list = Array.isArray(parsed) ? parsed : parsed.questions || [];
          questions = list.map((q: any, idx: number) => {
            const rawOptions: string[] = Array.isArray(q.options) ? q.options.map(String) : [];
            const options = rawOptions.length >= 4
              ? rawOptions.slice(0, 4)
              : rawOptions.length >= 2
                ? rawOptions
                : ['A) Option 1', 'B) Option 2', 'C) Option 3', 'D) Option 4'];

            const correctIdx = typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < options.length
              ? q.correctIndex
              : 0;

            const correctAnswer = q.correctAnswer && options.includes(q.correctAnswer)
              ? q.correctAnswer
              : options[correctIdx];

            return {
              id: q.id || `q_${Date.now()}_${idx}`,
              question: q.question || `Question ${idx + 1}`,
              options,
              correctIndex: correctIdx,
              correctAnswer,
              explanation: q.explanation || 'Verified study concept from curriculum.',
              sourceConcept: q.sourceConcept || topic,
            };
          });
        } catch (parseErr) {
          console.warn('[GeminiQuizProvider] Failed to parse Gemini Quiz JSON:', parseErr);
          throw new Error('Failed to parse structured JSON quiz response from model.');
        }

        if (questions.length === 0) {
          throw new Error('Model returned an empty question list.');
        }

        return {
          title: `${topic} — ${difficulty} Quiz`,
          difficulty,
          questionType,
          questions: questions.slice(0, count),
          provider: 'gemini',
          model: currentModel,
        };
      } catch (err: any) {
        lastError = err;
        console.warn(`[GeminiQuizProvider] generateQuiz failed with model ${currentModel}: ${err.message}. Trying next candidate...`);
      }
    }

    throw lastError || new Error('All Gemini models failed to generate quiz.');
  }
}
