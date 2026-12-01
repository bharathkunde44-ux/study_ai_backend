import type { IPdfProvider, PdfSummaryRequest, PdfSummaryResult } from '../../core/types';

export class GeminiPdfProvider implements IPdfProvider {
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

  async summarizePdf(request: PdfSummaryRequest): Promise<PdfSummaryResult> {
    if (!this.isAvailable()) {
      throw new Error('GEMINI_API_KEY is missing or unconfigured.');
    }

    const mode = request.mode || 'Comprehensive';
    const persona = request.persona || 'Academic';
    const content = request.materialContent ? request.materialContent.slice(0, 25000) : '';

    const prompt = `You are an elite educational AI and curriculum analyzer. Analyze the following document named "${request.materialName}" and generate a structured ${mode} study synthesis with the following 6 mandatory sections:

# 📌 1. Executive Overview
(High-level executive summary of the document's core thesis, scope, and objectives.)

# ⚡ 2. Core Concepts & Definitions
(List each foundational concept as bullet points: • **Concept Name**: Definition and explanation.)

# 🎯 3. Key Takeaways & Bullet Points
(Bullet points of the most crucial factual takeaways: • Takeaway detail.)

# 📐 4. Essential Formulas, Rules & Principles
(Formulas, mathematical models, architectural rules, or core mechanisms.)

# 📝 5. Exam Tips & Revision Points
(High-yield exam tips, common student mistakes to avoid, and essential revision triggers: • Revision point.)

# ❓ 6. Practice Questions & Answers
(At least 2 practice questions grounded in this text with answers:
Q1: Question?
A1: Direct answer based on text.
Q2: Question?
A2: Direct answer based on text.)

Format strictly in clean GitHub Flavored Markdown. Ground all content directly in the text provided.

DOCUMENT CONTENT:
${content}`;

    const modelsToTry = Array.from(new Set([this.model, 'gemini-3-flash-preview', 'gemini-3.5-flash']));
    let lastError: Error | null = null;

    for (const currentModel of modelsToTry) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${this.apiKey}`;
        const payload = {
          systemInstruction: {
            parts: [
              {
                text: `You are an elite academic analyzer. Produce deeply structured study summaries grounded in document evidence.`,
              },
            ],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: persona === 'Academic' ? 0.2 : 0.6,
            maxOutputTokens: 4096,
          },
        };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const err = await res.text();
          throw new Error(`Gemini PDF error (${res.status}): ${err}`);
        }

        const data = await res.json();
        const candidate = data.candidates?.[0];
        const parts = candidate?.content?.parts;
        const summary = Array.isArray(parts)
          ? parts.filter((p: any) => !p.thought && p.text).map((p: any) => p.text).join('')
          : candidate?.content?.parts?.[0]?.text || '';

        // Extract key points
        const bulletMatches = summary.match(/^[•\-\*]\s*(.+)$/gm) || [];
        const keyPoints = bulletMatches.slice(0, 8).map((b: string) => b.replace(/^[•\-\*]\s*/, '').trim());

        // Extract concepts
        const conceptMatches = summary.match(/\*\*(.*?)\*\*:/g) || [];
        const importantConcepts = conceptMatches.slice(0, 6).map((c: string) => c.replace(/\*\*/g, '').replace(':', '').trim());

        // Extract exam points
        let examPoints: string[] = [];
        const examSection = summary.split(/(?:#+.*?(?:Exam|Revision)|Exam Tips|Revision Points)/i)[1]?.split(/#+/)[0];
        if (examSection) {
          const matched = examSection.match(/^[•\-\*]\s*(.+)$/gm);
          if (matched) {
            examPoints = matched.slice(0, 6).map((b: string) => b.replace(/^[•\-\*]\s*/, '').trim());
          }
        }
        if (examPoints.length === 0 && bulletMatches.length >= 4) {
          examPoints = bulletMatches.slice(Math.floor(bulletMatches.length / 2), Math.min(bulletMatches.length, Math.floor(bulletMatches.length / 2) + 4)).map((b: string) => b.replace(/^[•\-\*]\s*/, '').trim());
        }

        return {
          summary,
          provider: 'gemini',
          model: currentModel,
          keyPoints: keyPoints.length > 0 ? keyPoints : ['Document successfully analyzed.'],
          importantConcepts: importantConcepts.length > 0 ? importantConcepts : undefined,
          examPoints: examPoints.length > 0 ? examPoints : undefined,
        };
      } catch (err: any) {
        lastError = err;
        console.warn(`[GeminiPdfProvider] summarizePdf failed with model ${currentModel}: ${err.message}. Trying next candidate...`);
      }
    }

    throw lastError || new Error('All Gemini models failed for PDF summarization.');
  }

  async askPdf(question: string, documentContent: string): Promise<string> {
    if (!this.isAvailable()) {
      throw new Error('GEMINI_API_KEY is missing or unconfigured.');
    }

    const modelsToTry = Array.from(new Set([this.model, 'gemini-3-flash-preview', 'gemini-3.5-flash']));
    let lastError: Error | null = null;

    for (const currentModel of modelsToTry) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${this.apiKey}`;
        const payload = {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `You are a precision educational assistant. Answer the user question accurately and exclusively using the provided document context below. If the answer cannot be found in the document, state so clearly.\n\nDOCUMENT CONTEXT:\n${documentContent.slice(0, 25000)}\n\nQUESTION: ${question}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1024,
          },
        };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const err = await res.text();
          throw new Error(`Gemini Ask PDF error (${res.status}): ${err}`);
        }

        const data = await res.json();
        const candidate = data.candidates?.[0];
        const parts = candidate?.content?.parts;
        const answer = Array.isArray(parts)
          ? parts.filter((p: any) => !p.thought && p.text).map((p: any) => p.text).join('')
          : candidate?.content?.parts?.[0]?.text || 'No answer generated.';

        return answer;
      } catch (err: any) {
        lastError = err;
        console.warn(`[GeminiPdfProvider] askPdf failed with model ${currentModel}: ${err.message}. Trying next candidate...`);
      }
    }

    throw lastError || new Error('All Gemini models failed for Ask PDF.');
  }
}
