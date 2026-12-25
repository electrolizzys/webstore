import { Router } from 'express';
import { notFound } from '../errors.js';
import { findProductById, listProducts } from '../repositories/products.js';
import { idParamSchema, parse } from '../validation.js';

export const productsRouter = Router();

productsRouter.get('/', async (req, res) => {
  res.json({ products: await listProducts() });
});

productsRouter.get('/:id', async (req, res) => {
  const id = parse(idParamSchema, req.params.id);
  const product = await findProductById(id);
  if (!product) throw notFound(`Product ${id} not found`);
  res.json({ product });
});
