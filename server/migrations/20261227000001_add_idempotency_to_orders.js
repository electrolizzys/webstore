export async function up(knex) {
  await knex.schema.alterTable('orders', (table) => {
    table.string('idempotency_key', 100);
    table.string('request_hash', 64);
    // NULLs don't conflict in a unique index, so orders without a key are unaffected.
    table.unique(['idempotency_key'], { indexName: 'orders_idempotency_key_unique' });
  });
}

export async function down(knex) {
  await knex.schema.alterTable('orders', (table) => {
    table.dropUnique(['idempotency_key'], 'orders_idempotency_key_unique');
    table.dropColumn('request_hash');
    table.dropColumn('idempotency_key');
  });
}
