/**
 * Line items of an order. unit_price_cents is a snapshot of the product price
 * at purchase time, so later price changes don't alter past orders.
 */
export async function up(knex) {
  await knex.schema.createTable('order_items', (table) => {
    table.increments('id').primary();
    table
      .integer('order_id')
      .notNullable()
      .references('id')
      .inTable('orders')
      .onDelete('CASCADE');
    table
      .integer('product_id')
      .notNullable()
      .references('id')
      .inTable('products')
      .onDelete('RESTRICT');
    table.integer('quantity').notNullable();
    table.integer('unit_price_cents').notNullable();
    table.integer('line_total_cents').notNullable();

    table.unique(['order_id', 'product_id']);
    table.index(['order_id']);
    table.check('?? > 0', ['quantity'], 'order_items_quantity_positive');
    table.check('?? >= 0', ['unit_price_cents'], 'order_items_price_non_negative');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('order_items');
}
