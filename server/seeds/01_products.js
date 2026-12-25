const PRODUCTS = [
  {
    name: 'Wireless Headphones',
    description: 'Over-ear Bluetooth headphones with noise cancellation.',
    price_cents: 12999,
    stock: 15,
    image_url: '/images/headphones.jpg',

  },
  {
    name: 'Mechanical Keyboard',
    description: 'Compact 75% keyboard with hot-swappable switches.',
    price_cents: 8950,
    stock: 10,
    image_url: '/images/keyboard.jpg',
  },
  {
    name: 'Ergonomic Mouse',
    description: 'Vertical wireless mouse designed for all-day comfort.',
    price_cents: 4599,
    stock: 25,
    image_url: '/images/mouse.jpg',
  },
  {
    name: 'USB-C Hub',
    description: '7-in-1 hub with HDMI, USB-A, SD card reader and power delivery.',
    price_cents: 3499,
    stock: 40,
    image_url: '/images/usb-hub.jpg',
  },
  {
    name: '27" 4K Monitor',
    description: 'IPS panel, 60Hz, USB-C input with 65W charging.',
    price_cents: 32900,
    stock: 5,
    image_url: '/images/monitor.jpg',
  },
  {
    name: 'Laptop Stand',
    description: 'Adjustable aluminium stand for laptops up to 17".',
    price_cents: 2999,
    stock: 30,
    image_url: '/images/laptop-stand.jpg',
  },
  {
    name: 'Webcam 1080p',
    description: 'Full HD webcam with built-in privacy shutter.',
    price_cents: 5499,
    stock: 3,
    image_url: '/images/webcam.jpg',
  },
  {
    name: 'Desk Mat',
    description: 'Large water-resistant desk mat, 90 x 40 cm.',
    price_cents: 1999,
    stock: 0,
    image_url: '/images/desk-mat.jpg',
  },
];

/**
 * Inserts sample products only when the catalog is empty, so restarting the app
 * never wipes existing data. Use `npm run db:reset` for a completely fresh database.
 */
export async function seed(knex) {
  const [{ count }] = await knex('products').count({ count: '*' });
  if (Number(count) > 0) return;

  await knex('products').insert(PRODUCTS);
}
