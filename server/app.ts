import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { ensureSeededDatabase } from './lib/bootstrap.ts';
import { requireCsrfHeader } from './lib/security.ts';
import authRoutes from './routes/auth.ts';
import publicRoutes from './routes/public.ts';
import memberRoutes from './routes/member.ts';
import adminRoutes from './routes/admin.ts';

let seedPromise: Promise<void> | null = null;

export function ensureInitializedOnce(): Promise<void> {
  if (!seedPromise) {
    seedPromise = ensureSeededDatabase().catch((err) => {
      console.error('Database bootstrap warning:', err);
      seedPromise = null;
    });
  }
  return seedPromise;
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()'
    );
    next();
  });

  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true, limit: '4mb' }));
  app.use('/api', requireCsrfHeader);

  app.use('/api', async (_req, _res, next) => {
    await ensureInitializedOnce();
    next();
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await db.execute(sql`SELECT 1`);
      res.json({ status: 'ok', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'error', database: 'disconnected' });
    }
  });

  app.use(authRoutes);
  app.use(publicRoutes);
  app.use(memberRoutes);
  app.use(adminRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large') {
        res.status(413).json({ error: 'Request payload is too large.' });
        return;
      }
      if (err) {
        console.error('Unhandled API error:', err);
        res.status(err.status || 500).json({ error: 'Unexpected server error.' });
        return;
      }
      next();
    }
  );

  return app;
}
