import { Router } from 'express';
import { notFound } from '../errors.js';
import { findOrderById, listOrders } from '../repositories/orders.js';
import { createOrder, updateOrderStatus } from '../services/orders.js';
import {
  createOrderSchema,
  idempotencyKeySchema,
  idParamSchema,
  parse,
  updateStatusSchema,
} from '../validation.js';

export const ordersRouter = Router();

ordersRouter.get('/', async (req, res) => {
  res.json({ orders: await listOrders() });
});

ordersRouter.post('/', async (req, res) => {
  const input = parse(createOrderSchema, req.body);
  const idempotencyKey = parse(idempotencyKeySchema, req.get('Idempotency-Key'));
  const { order, replayed } = await createOrder(input, { idempotencyKey, log: req.log });
  res.status(replayed ? 200 : 201).json({ order });
});

ordersRouter.get('/:id', async (req, res) => {
  const id = parse(idParamSchema, req.params.id);
  const order = await findOrderById(id);
  if (!order) throw notFound(`Order ${id} not found`);
  res.json({ order });
});

ordersRouter.patch('/:id/status', async (req, res) => {
  const id = parse(idParamSchema, req.params.id);
  const { status } = parse(updateStatusSchema, req.body);
  res.json({ order: await updateOrderStatus(id, status, req.log) });
});
