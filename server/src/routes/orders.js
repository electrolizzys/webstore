import { Router } from 'express';
import { notFound } from '../errors.js';
import { findOrderById } from '../repositories/orders.js';
import { createOrder } from '../services/orders.js';
import { createOrderSchema, idParamSchema, parse } from '../validation.js';

export const ordersRouter = Router();

ordersRouter.post('/', async (req, res) => {
  const input = parse(createOrderSchema, req.body);
  const order = await createOrder(input);
  res.status(201).json({ order });
});

ordersRouter.get('/:id', async (req, res) => {
  const id = parse(idParamSchema, req.params.id);
  const order = await findOrderById(id);
  if (!order) throw notFound(`Order ${id} not found`);
  res.json({ order });
});
