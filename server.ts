import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import adminRoutes from './src/routes/admin.ts';
import photographerRoutes from './src/routes/photographer.ts';
import sharedRoutes, { handleStripeWebhook } from './src/routes/shared.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Raw body route for signed Stripe webhook verification BEFORE express.json()
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    handleStripeWebhook
  );

  app.use(express.json({ limit: '10mb' }));

  // Serve uploaded files safely via path-confined handler in sharedRoutes
  app.use('/uploads', (req, res, next) => {
    req.url = `/uploads${req.url}`;
    sharedRoutes(req, res, next);
  });

  // API Routes
  app.use('/api/admin', adminRoutes);
  app.use('/api/photographer', photographerRoutes);
  app.use('/api', sharedRoutes);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SnapQR (snp-photo) server listening on http://localhost:${PORT}`);
  });
}

startServer();
