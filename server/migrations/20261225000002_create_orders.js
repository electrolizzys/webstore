// Kept local on purpose: a migration must not change if app code changes later.
const ORDER_STATUSES = ['pending', 'paid', 'shipped', 'cancelled'];

/** Orders. Totals are calculated on the server and stored at purchase time. */
export async function up(knex) {
  await knex.schema.createTable('orders', (table) => {
    table.increments('id').primary();
    table.string('status').notNullable().defaultTo('pending');
    table.string('customer_name').notNullable();
    table.string('customer_email').notNullable();
    table.integer('subtotal_cents').notNullable();
    table.integer('shipping_cents').notNullable().defaultTo(0);
    table.integer('total_cents').notNullable();
    table.timestamps(true, true);

    table.check(
      `?? IN (${ORDER_STATUSES.map(() => '?').join(', ')})`,
      ['status', ...ORDER_STATUSES],
      'orders_status_valid',
    );
    table.check('?? >= 0', ['subtotal_cents'], 'orders_subtotal_non_negative');
    table.check('?? >= 0', ['total_cents'], 'orders_total_non_negative');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('orders');
}
