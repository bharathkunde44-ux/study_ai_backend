import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file in root
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface ProviderSettings {
  port: number;
  textProvider: string;
  imageProvider: string;
  pdfProvider: string;
  quizProvider: string;
  sttProvider: string;
  ttsProvider: string;
  searchProvider: string;
  ragEnabled: boolean;
  embeddingProvider: string;
  embeddingModel: string;
  embeddingApiKey: string;

  // API Keys (never exposed to client)
  geminiApiKey: string;
  geminiModel: string;
  groqApiKey: string;
  groqModel: string;
  tavilyApiKey: string;
  openrouterApiKey: string;
  imageApiKey: string;
  cloudflareAccountId: string;
  cloudflareApiToken: string;
  freeLlmApiKey: string;
  freeLlmBaseUrl: string;
  freeLlmModel: string;
}

export const config: ProviderSettings = {
  port: parseInt(process.env.PORT || '5000', 10),
  textProvider: (process.env.TEXT_PROVIDER || 'gemini').toLowerCase(),
  imageProvider: (process.env.IMAGE_PROVIDER || 'pollinations').toLowerCase(),
  pdfProvider: (process.env.PDF_PROVIDER || 'gemini').toLowerCase(),
  quizProvider: (process.env.QUIZ_PROVIDER || 'gemini').toLowerCase(),
  sttProvider: (process.env.STT_PROVIDER || 'groq').toLowerCase(),
  ttsProvider: (process.env.TTS_PROVIDER || 'edge-tts').toLowerCase(),
  searchProvider: (process.env.SEARCH_PROVIDER || 'duckduckgo').toLowerCase(),
  ragEnabled: process.env.RAG_ENABLED === 'true',
  embeddingProvider: (process.env.EMBEDDING_PROVIDER || 'mock').toLowerCase(),
  embeddingModel: process.env.EMBEDDING_MODEL || 'deterministic-hash-v1',
  embeddingApiKey: process.env.EMBEDDING_API_KEY || '',

  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3-flash-preview',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'qwen/qwen3.8-27b',
  tavilyApiKey: process.env.TAVILY_API_KEY || '',
  openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
  imageApiKey: process.env.IMAGE_API_KEY || '',
  cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID || '',
  cloudflareApiToken: process.env.CLOUDFLARE_API_TOKEN || '',
  freeLlmApiKey: process.env.FREELLMAPI_API_KEY || '',
  freeLlmBaseUrl: process.env.FREELLMAPI_BASE_URL || 'http://localhost:3001/v1',
  freeLlmModel: process.env.FREELLMAPI_MODEL || 'auto',
};

export const getActiveProvidersSummary = () => {
  return {
    text: {
      provider: config.textProvider,
      hasKey: Boolean(config.geminiApiKey || config.groqApiKey || config.freeLlmApiKey || config.openrouterApiKey),
    },
    image: {
      provider: config.imageProvider,
      hasKey: config.imageProvider === 'pollinations' ? true : Boolean(config.imageApiKey),
    },
    pdf: {
      provider: config.pdfProvider,
      hasKey: Boolean(config.geminiApiKey || config.groqApiKey),
    },
    quiz: {
      provider: config.quizProvider,
      hasKey: Boolean(config.geminiApiKey || config.groqApiKey),
    },
    stt: {
      provider: config.sttProvider,
      hasKey: Boolean(config.groqApiKey),
    },
    tts: {
      provider: config.ttsProvider,
      hasKey: true, // Edge TTS / Web Speech requires no paid key
    },
    search: {
      provider: config.searchProvider,
      hasKey: config.searchProvider === 'duckduckgo' ? true : Boolean(config.tavilyApiKey),
    },
    rag: {
      enabled: config.ragEnabled,
      provider: config.embeddingProvider,
      hasKey: Boolean(config.embeddingApiKey || config.embeddingProvider === 'mock'),
    },
    backup: {
      freeLlm: {
        hasKey: Boolean(config.freeLlmApiKey),
        baseUrl: config.freeLlmBaseUrl,
        model: config.freeLlmModel,
      },
    },
  };
};
