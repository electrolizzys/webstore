/** Products available in the catalog. Money is stored as integer cents. */
export async function up(knex) {
  await knex.schema.createTable('products', (table) => {
    table.increments('id').primary();
    table.string('name').notNullable();
    table.text('description').notNullable().defaultTo('');
    table.integer('price_cents').notNullable();
    table.integer('stock').notNullable().defaultTo(0);
    table.string('image_url');
    table.timestamps(true, true);

    table.check('?? >= 0', ['price_cents'], 'products_price_non_negative');
    // The database itself guarantees stock can never go below zero.
    table.check('?? >= 0', ['stock'], 'products_stock_non_negative');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('products');
}
