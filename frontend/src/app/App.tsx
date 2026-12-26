import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Link, Route, Switch, useLocation } from 'wouter';
import { Toaster } from '@/features/shared/ui/sonner';
import { Home } from '@/features/catalog/pages/Home';
import { Shop } from '@/features/catalog/pages/Shop';
import { ProductDetail } from '@/features/catalog/pages/ProductDetail';
import { CartPage } from '@/features/cart/pages/Cart';
import { Checkout } from '@/features/cart/pages/Checkout';
import { AuthPage } from '@/features/auth/pages/AuthPage';
import { ForgotPassword } from '@/features/auth/pages/ForgotPassword';
import { ResetPassword } from '@/features/auth/pages/ResetPassword';
import { Account } from '@/features/account/pages/Account';
import { Admin } from '@/features/admin/pages/Admin';
import NotFound from '@/features/shared/components/NotFound';
import { ErrorBoundary } from '@/features/shared/components/ErrorBoundary';

const client = new QueryClient();

export default function App() {
  const [, setLocation] = useLocation();

  return (
    <QueryClientProvider client={client}>
      <ErrorBoundary resetKey={window.location.pathname}>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/shop" component={Shop} />
          <Route path="/product/:id" component={ProductDetail} />
          <Route path="/cart" component={CartPage} />
          <Route path="/checkout" component={Checkout} />
          <Route path="/account/login" component={() => <AuthPage register={false} />} />
          <Route path="/account/register" component={() => <AuthPage register={true} />} />
          <Route path="/account/forgot-password" component={ForgotPassword} />
          <Route path="/account/reset-password" component={ResetPassword} />
          <Route path="/account" component={Account} />
          <Route path="/admin" component={Admin} />
          <Route component={NotFound} />
        </Switch>
      </ErrorBoundary>
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}