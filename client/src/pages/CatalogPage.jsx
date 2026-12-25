import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useCart } from '../cart/CartContext.jsx';
import { formatPrice } from '../money.js';

export function CatalogPage() {
  const { items, add } = useCart();
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.listProducts().then(setProducts).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="error">Could not load products: {error}</p>;
  if (!products) return <p>Loading…</p>;

  const quantityInCart = (productId) =>
    items.find((item) => item.productId === productId)?.quantity ?? 0;

  return (
    <>
      <h1>Products</h1>
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Price</th>
            <th>In stock</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => {
            const inCart = quantityInCart(product.id);
            const canAdd = inCart < product.stock;
            return (
              <tr key={product.id}>
                <td>
                  {product.imageUrl && (
                  <img src={product.imageUrl} alt={product.name} className="product-image" />
                  )}
                  <strong>{product.name}</strong>
                  <div className="muted">{product.description}</div>
                </td>
                <td>{formatPrice(product.priceCents)}</td>
                <td>{product.stock === 0 ? 'Out of stock' : product.stock}</td>
                <td>
                  <button onClick={() => add(product)} disabled={!canAdd}>
                    Add to cart
                  </button>
                  {inCart > 0 && <div className="muted">{inCart} in cart</div>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
