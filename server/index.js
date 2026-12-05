import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pathToFileURL } from 'node:url';
import studentRoutes from './routes/studentRoutes.js';
import learningRoutes from './routes/learningRoutes.js';
import assessmentRoutes from './routes/assessmentRoutes.js';
import progressRoutes from './routes/progressRoutes.js';
import automationRoutes from './routes/automationRoutes.js';
import authRoutes from './routes/authRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { isSupabaseConfigured } from './services/supabaseService.js';
import { getConfiguredModel, isGeminiConfigured, verifyConfiguredModel } from './services/geminiService.js';
import { isBraveConfigured } from './tools/braveSearch.js';
import { isBrevoConfigured } from './services/brevoService.js';
import { startAutomationScheduler } from './services/automationScheduler.js';
import { logger } from './utils/logger.js';

export function createApp() {
  const app = express();
  const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

  app.use(helmet());
  app.use(
    cors({
      origin: CLIENT_URL.split(',').map((u) => u.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Request timeout protection (90s to accommodate AI generation)
  app.use((req, res, next) => {
    req.setTimeout(90000);
    res.setTimeout(90000);
    next();
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'shikshasetu-ai-backend',
      integrations: {
        supabaseConfigured: isSupabaseConfigured(),
        geminiConfigured: isGeminiConfigured(),
        geminiModel: getConfiguredModel(),
        braveSearchConfigured: isBraveConfigured(),
        brevoConfigured: isBrevoConfigured(),
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/learning', learningRoutes);
  app.use('/api/assessment', assessmentRoutes);
  app.use('/api/progress', progressRoutes);
  app.use('/api/automations', automationRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  app.use(errorHandler);
  return app;
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  const PORT = Number(process.env.PORT) || 5000;
  const app = createApp();
  app.listen(PORT, () => {
    startAutomationScheduler(15000);
    if (isGeminiConfigured()) {
      verifyConfiguredModel().catch((err) => {
        logger.warn('Startup Gemini model verification warning', { error: err.message });
      });
    }
    logger.info(`ShikshaSetu AI backend listening on port ${PORT}`, {
      supabaseConfigured: isSupabaseConfigured(),
      geminiConfigured: isGeminiConfigured(),
      geminiModel: getConfiguredModel(),
      braveConfigured: isBraveConfigured(),
      brevoConfigured: isBrevoConfigured(),
    });
  });
}
