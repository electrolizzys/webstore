import { db } from '../db.js';

export function toProductDto(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    priceCents: row.price_cents,
    stock: row.stock,
    imageUrl: row.image_url,
  };
}

export async function listProducts(conn = db) {
  const rows = await conn('products').select('*').orderBy('id');
  return rows.map(toProductDto);
}

export async function findProductById(id, conn = db) {
  const row = await conn('products').where({ id }).first();
  return row ? toProductDto(row) : null;
}


export async function findProductsByIds(ids, conn = db) {
  const rows = await conn('products').whereIn('id', ids).orderBy('id');
  return rows.map(toProductDto);
}
