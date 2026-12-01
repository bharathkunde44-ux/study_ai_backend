import type { TaskRouteDecision, StudyTaskType } from '../core/types';
import { answerService } from './answerService';
import { imageService } from './imageService';
import { pdfService } from './pdfService';
import { quizService } from './quizService';
import { searchService } from './searchService';
import { sttService } from './sttService';
import { ttsService } from './ttsService';

export class TaskRouter {
  public routeQuery(query: string, hasAttachment: boolean = false): TaskRouteDecision {
    const q = query.trim().toLowerCase();

    // 1. Image / Diagram generation
    if (
      q.startsWith('draw') ||
      q.startsWith('create a diagram') ||
      q.startsWith('generate a diagram') ||
      q.startsWith('generate an image') ||
      q.startsWith('show me a diagram') ||
      q.includes('diagram of') ||
      q.includes('illustration of') ||
      q.includes('generate image')
    ) {
      return {
        taskType: 'image',
        confidence: 0.95,
        rationale: 'User explicitly requested a visual diagram or illustration.',
        suggestedPrompt: query.replace(/^(please\s+)?(draw|create a diagram of|generate an image of|show a diagram of)\s*/i, ''),
        provider: imageService.getActiveProviderName(),
      };
    }

    // 2. Quiz generation
    if (
      q.startsWith('quiz me') ||
      q.startsWith('create a quiz') ||
      q.startsWith('generate a quiz') ||
      q.includes('test my knowledge') ||
      q.includes('mcq questions') ||
      q.includes('practice exam')
    ) {
      return {
        taskType: 'quiz',
        confidence: 0.92,
        rationale: 'User requested knowledge testing or quiz creation.',
        suggestedPrompt: query,
        provider: quizService.getActiveProviderName(),
      };
    }

    // 3. Document / PDF Summarization
    if (
      (q.includes('summarize') || q.includes('revision notes') || q.includes('key points')) &&
      (hasAttachment || q.includes('this document') || q.includes('this pdf') || q.includes('uploaded file'))
    ) {
      return {
        taskType: 'pdf_summarize',
        confidence: 0.9,
        rationale: 'User requested document synthesis or summarization.',
        suggestedPrompt: query,
        provider: pdfService.getActiveProviderName(),
      };
    }

    // 4. Web Search
    if (
      q.startsWith('search the web') ||
      q.startsWith('search for') ||
      q.startsWith('google') ||
      q.startsWith('find latest') ||
      q.includes('latest news') ||
      q.includes('recent research in 202')
    ) {
      return {
        taskType: 'search',
        confidence: 0.88,
        rationale: 'User requested external real-time web information.',
        suggestedPrompt: query.replace(/^(please\s+)?(search the web for|search for|find latest)\s*/i, ''),
        provider: searchService.getActiveProviderName(),
      };
    }

    // 5. Speech-to-Text / Audio request
    if (q.includes('listen to my audio') || q.includes('transcribe this')) {
      return {
        taskType: 'stt',
        confidence: 0.85,
        rationale: 'User requested audio transcription.',
        suggestedPrompt: query,
        provider: sttService.getActiveProviderName(),
      };
    }

    // 6. Text-to-Speech request
    if (q.startsWith('read aloud') || q.startsWith('speak this') || q.includes('read the answer out loud')) {
      return {
        taskType: 'tts',
        confidence: 0.85,
        rationale: 'User requested voice speech synthesis.',
        suggestedPrompt: query,
        provider: ttsService.getActiveProviderName(),
      };
    }

    // Default: Knowledge & Answer Tutor
    return {
      taskType: 'answer',
      confidence: 1.0,
      rationale: 'Conceptual or academic question routed to primary Answer Service.',
      suggestedPrompt: query,
      provider: answerService.getActiveProviderName(),
    };
  }
}

export const taskRouter = new TaskRouter();
