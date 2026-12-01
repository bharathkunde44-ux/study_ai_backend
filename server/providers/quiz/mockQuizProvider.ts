import type {
  IQuizProvider,
  QuizGenerationRequest,
  QuizGenerationResult,
  QuizQuestion,
} from '../../core/types';

export class MockQuizProvider implements IQuizProvider {
  name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async generateQuiz(request: QuizGenerationRequest): Promise<QuizGenerationResult> {
    const count = request.count || 5;
    const difficulty = request.difficulty || 'Medium';
    const questionType = request.questionType || 'MCQ';
    const topic = request.topic || request.materialName?.replace(/\.[^/.]+$/, '') || 'General Study Material';

    const questions: QuizQuestion[] = [];

    for (let i = 0; i < count; i++) {
      const qNum = i + 1;
      if (questionType === 'TF' || (questionType === 'Mixed' && i % 2 === 1)) {
        questions.push({
          id: `q_mock_${qNum}`,
          question: `True or False: In ${topic}, concept principle #${qNum} requires strict adherence to baseline constraints.`,
          options: ['True', 'False'],
          correctIndex: 0,
          explanation: `This follows directly from the foundational rules of ${topic}.`,
          sourceConcept: `${topic} Core Concepts`,
        });
      } else {
        questions.push({
          id: `q_mock_${qNum}`,
          question: `Which of the following best characterizes the primary function of step ${qNum} in ${topic}?`,
          options: [
            `A) Optimizes state transitions and maintains invariant integrity`,
            `B) Deprecates legacy synchronization locks`,
            `C) Bypasses standard verification cycles`,
            `D) Operates entirely asynchronously without validation`,
          ],
          correctIndex: 0,
          explanation: `Step ${qNum} in ${topic} guarantees invariant preservation and predictable system behavior.`,
          sourceConcept: `${topic} Mechanisms`,
        });
      }
    }

    return {
      title: `${topic} — ${difficulty} Quiz`,
      difficulty,
      questionType,
      questions,
      provider: 'mock',
    };
  }
}
