export type PersonalityMode = 'Friendly' | 'Academic';

export interface AttachmentPayload {
  name: string;
  type: 'docx' | 'doc' | 'pdf' | 'text' | 'image' | 'unsupported';
  mimeType: string;
  content?: string;
  imageData?: string; // Base64 string for vision
}

/* ============================================================
   TEXT / ANSWER DOMAIN
   ============================================================ */

export interface TextGenerationRequest {
  question: string;
  persona?: PersonalityMode;
  attachment?: AttachmentPayload;
  history?: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
  stream?: boolean;
  documentIds?: string[];
  ragEnabled?: boolean;
}

export interface TextGenerationResult {
  text: string;
  provider: string;
  model: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface ITextProvider {
  name: string;
  isAvailable(): boolean;
  generateAnswer(request: TextGenerationRequest): Promise<TextGenerationResult>;
  streamAnswer?(
    request: TextGenerationRequest,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<TextGenerationResult>;
}

/* ============================================================
   IMAGE GENERATION DOMAIN
   ============================================================ */

export interface ImageGenerationRequest {
  prompt: string;
  style?: 'diagram' | 'educational' | 'realistic' | 'digital-art';
  width?: number;
  height?: number;
  seed?: number;
}

export interface ImageGenerationResult {
  imageUrl: string;
  mimeType: string;
  provider: string;
  prompt: string;
  revisedPrompt?: string;
}

export interface IImageProvider {
  name: string;
  isAvailable(): boolean;
  generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult>;
}

/* ============================================================
   PDF INTELLIGENCE DOMAIN
   ============================================================ */

export interface PdfSummaryRequest {
  materialName: string;
  materialContent: string;
  mode?: 'Comprehensive' | 'ExamFocused' | 'QuickReview';
  persona?: PersonalityMode;
  attachment?: AttachmentPayload;
}

export interface PdfSummaryResult {
  summary: string;
  provider: string;
  model?: string;
  keyPoints: string[];
  importantConcepts?: string[];
  examPoints?: string[];
  sampleQuestions?: Array<{ question: string; answer: string }>;
}

export interface IPdfProvider {
  name: string;
  isAvailable(): boolean;
  summarizePdf(request: PdfSummaryRequest): Promise<PdfSummaryResult>;
  askPdf?(question: string, documentContent: string): Promise<string>;
}

/* ============================================================
   QUIZ GENERATION DOMAIN
   ============================================================ */

export type QuizDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Mixed';
export type QuizQuestionType = 'MCQ' | 'TF' | 'Mixed';

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  correctAnswer?: string;
  explanation: string;
  sourceConcept: string;
}

export interface QuizGenerationRequest {
  topic?: string;
  materialName?: string;
  materialContent?: string;
  count?: number;
  difficulty?: QuizDifficulty;
  questionType?: QuizQuestionType;
  isExamMode?: boolean;
}

export interface QuizGenerationResult {
  title: string;
  difficulty: QuizDifficulty;
  questionType: QuizQuestionType;
  questions: QuizQuestion[];
  provider: string;
  model?: string;
}

export interface IQuizProvider {
  name: string;
  isAvailable(): boolean;
  generateQuiz(request: QuizGenerationRequest): Promise<QuizGenerationResult>;
}

/* ============================================================
   SPEECH-TO-TEXT DOMAIN
   ============================================================ */

export interface SttRequest {
  audioBase64?: string;
  mimeType?: string;
  language?: string;
  fileName?: string;
}

export interface SttResult {
  text: string;
  language?: string;
  durationSeconds?: number;
  provider: string;
}

export interface ISttProvider {
  name: string;
  isAvailable(): boolean;
  transcribe(request: SttRequest): Promise<SttResult>;
}

/* ============================================================
   TEXT-TO-SPEECH DOMAIN
   ============================================================ */

export interface TtsRequest {
  text: string;
  voice?: string;
  speed?: number;
  persona?: PersonalityMode;
}

export interface TtsResult {
  audioUrl?: string;
  audioBase64?: string;
  mimeType: string;
  provider: string;
}

export interface ITtsProvider {
  name: string;
  isAvailable(): boolean;
  synthesize(request: TtsRequest): Promise<TtsResult>;
}

/* ============================================================
   WEB SEARCH DOMAIN
   ============================================================ */

export interface SearchRequest {
  query: string;
  maxResults?: number;
  includeSummary?: boolean;
}

export interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
}

export interface SearchResult {
  query: string;
  results: SearchResultItem[];
  summary?: string;
  provider: string;
}

export interface ISearchProvider {
  name: string;
  isAvailable(): boolean;
  search(request: SearchRequest): Promise<SearchResult>;
}

/* ============================================================
   TASK ROUTER DOMAIN
   ============================================================ */

export type StudyTaskType =
  | 'answer'
  | 'image'
  | 'pdf_summarize'
  | 'quiz'
  | 'stt'
  | 'tts'
  | 'search';

export interface TaskRouteDecision {
  taskType: StudyTaskType;
  confidence: number;
  rationale: string;
  suggestedPrompt: string;
  provider: string;
}

/* ============================================================
   API STANDARD RESPONSE ENVELOPES
   ============================================================ */

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

/* ============================================================
   RAG / EMBEDDING DOMAIN
   ============================================================ */

export interface EmbeddingRequest {
  texts: string[];
}

export interface EmbeddingResult {
  embeddings: number[][];
  provider: string;
  model?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface IEmbeddingProvider {
  name: string;
  isAvailable(): boolean;
  embed(request: EmbeddingRequest): Promise<EmbeddingResult>;
}

export interface RagDocument {
  id: string;
  userId: string;
  materialId: string;
  materialName: string;
  content: string;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export interface RagChunk {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  embedding: number[];
  metadata?: Record<string, unknown>;
}

export interface RagRetrieveRequest {
  query: string;
  documentIds?: string[]; // Optional filter by document IDs
  topK?: number;
  similarityThreshold?: number;
}

export interface RagRetrieveResult {
  chunks: RagChunk[];
  query: string;
  provider: string;
  model?: string;
}
