import { z } from 'zod';
import { HttpError } from './errors.js';
import { ORDER_STATUSES } from './services/orderStatus.js';

export const MAX_QUANTITY_PER_ITEM = 100;

export const idParamSchema = z.coerce.number().int().positive();

export const cartItemsSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().positive().max(MAX_QUANTITY_PER_ITEM),
      }),
    )
    .min(1, 'Cart must contain at least one item')
    .max(50, 'Cart cannot contain more than 50 different items'),
});

export const createOrderSchema = cartItemsSchema.extend({
  customer: z.object({
    name: z.string().trim().min(1, 'Name is required').max(100),
    email: z.string().trim().toLowerCase().max(254).pipe(z.email('Email is invalid')),
  }),
});

export const idempotencyKeySchema = z
  .string()
  .regex(/^[\w-]{8,100}$/, 'Idempotency-Key must be 8-100 letters, digits, "-" or "_"')
  .optional();

export const updateStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

/** Validates input; on failure throws a 400 with a list of what is wrong. */
export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'Request is invalid',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}
