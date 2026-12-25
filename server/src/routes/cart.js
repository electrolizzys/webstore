import { Router } from 'express';
import { buildQuote } from '../services/cart.js';
import { cartItemsSchema, parse } from '../validation.js';

export const cartRouter = Router();

/** Prices the client's cart on the server. Nothing is saved. */
cartRouter.post('/quote', async (req, res) => {
  const { items } = parse(cartItemsSchema, req.body);
  res.json({ quote: await buildQuote(items) });
});
