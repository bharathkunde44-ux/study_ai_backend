import express from 'express';
import cors from 'cors';
import { config } from './config/providers';
import { aiRouter } from './routes/aiRoutes';
import { ragRouter } from './routes/ragRoutes';

const app = express();

const allowedExactOrigins = new Set(
  [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    process.env.FRONTEND_URL,
    ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
  ]
    .filter((value): value is string => Boolean(value && value.trim()))
    .map((value) => value.trim().replace(/\/+$/, ''))
);

const vercelStudyAiPattern = /^https:\/\/study-ai(?:-[a-z0-9-]+)?\.vercel\.app$/;

// Enable CORS for local Vite dev server and deployed StudyAI frontend origins
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.trim().replace(/\/+$/, '');
      if (allowedExactOrigins.has(normalized) || vercelStudyAiPattern.test(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

// Body parsers with large limit for study materials and base64 images
app.use(express.json({ limit: '35mb' }));
app.use(express.urlencoded({ extended: true, limit: '35mb' }));

// Mount AI Service Layer
app.use('/api/ai', aiRouter);
app.use('/api/ai/rag', ragRouter);

// Root informational endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'StudyAI Multi-API AI Study Platform API',
    version: '2.0.0',
    status: 'online',
    endpoints: [
      'GET  /api/ai/health',
      'POST /api/ai/route',
      'POST /api/ai/answer',
      'POST /api/ai/image',
      'POST /api/ai/pdf/summarize',
      'POST /api/ai/pdf/ask',
      'POST /api/ai/quiz',
      'POST /api/ai/speech-to-text',
      'POST /api/ai/text-to-speech',
      'POST /api/ai/search',
      'POST /api/ai/rag/ingest',
      'GET  /api/ai/rag/status',
      'POST /api/ai/rag/retrieve',
    ],
  });
});

const PORT = config.port;

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 StudyAI Multi-API AI Backend Server is live!`);
    console.log(`📡 URL: http://localhost:${PORT}`);
    console.log(`🔗 Health Check: http://localhost:${PORT}/api/ai/health`);
    console.log(`======================================================\n`);
  });
}

export { app };
export default app;
