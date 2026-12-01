import type { IPdfProvider, PdfSummaryRequest, PdfSummaryResult } from '../../core/types';

export class MockPdfProvider implements IPdfProvider {
  name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async summarizePdf(request: PdfSummaryRequest): Promise<PdfSummaryResult> {
    const title = request.materialName.replace(/\.[^/.]+$/, '');
    const content = request.materialContent || '';
    const lines = content
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 20 && !l.startsWith('#'));

    const keyPoints = lines.slice(0, 5).map((l) => l.slice(0, 100));

    const summary = `# Comprehensive Study Summary: ${title}

## 📌 Executive Overview
This document covers foundational principles and structured methodologies essential for academic mastery of **${title}**.

## ⚡ Core Concepts & Findings
${keyPoints.map((p, idx) => `${idx + 1}. **Concept ${idx + 1}**: ${p}`).join('\n')}

## 📐 Methodologies & Formulations
The analytical framework emphasizes systematic review, reproducible steps, and empirical verification.

## 🎯 Exam & Revision Strategy
- Focus on foundational definitions in Section 1.
- Memorize key relationships and boundary conditions.
- Practice applying concepts to novel edge cases.`;

    return {
      summary,
      provider: 'mock',
      keyPoints: keyPoints.length > 0 ? keyPoints : ['Fundamental overview of the material', 'Core operational tenets'],
    };
  }

  async askPdf(question: string, documentContent: string): Promise<string> {
    const preview = documentContent.slice(0, 300);
    return `Based on the provided document context:\n\n> "${preview}..."\n\nIn response to your inquiry: **"${question}"**, the text indicates that the primary mechanisms align with the established principles detailed in the document.`;
  }
}
