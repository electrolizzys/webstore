import { Link, Route, Routes } from 'react-router';
import { useCart } from './cart/CartContext.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { CartPage } from './pages/CartPage.jsx';
import { OrderPage } from './pages/OrderPage.jsx';
import { OrdersPage } from './pages/OrdersPage.jsx';

export function App() {
  const { itemCount } = useCart();

  return (
    <>
      <nav>
        <Link to="/">Products</Link>
        <Link to="/cart">Cart ({itemCount})</Link>
        <Link to="/orders">Orders</Link>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:id" element={<OrderPage />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  );
}
