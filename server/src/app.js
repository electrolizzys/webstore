import express from 'express';
import { db } from './db.js';
import { HttpError, notFound } from './errors.js';
import { cartRouter } from './routes/cart.js';
import { ordersRouter } from './routes/orders.js';
import { productsRouter } from './routes/products.js';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', async (req, res) => {
    await db.raw('select 1');
    res.json({ status: 'ok' });
  });

  app.use('/api/products', productsRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/orders', ordersRouter);

  // Unknown routes
  app.use((req, res, next) => next(notFound(`Route ${req.method} ${req.path} not found`)));

  // Central error handler: every error leaves the API in the same JSON shape.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({
        error: { code: err.code, message: err.message, details: err.details },
      });
    }
    if (err.type === 'entity.parse.failed') {
      return res
        .status(400)
        .json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
    }

    console.error(err);
    res
      .status(500)
      .json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
  });

  return app;
}
