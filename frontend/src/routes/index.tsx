import { createBrowserRouter, type RouteObject } from 'react-router';
import { ROLE } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { AuthLayout } from '@/layouts/AuthLayout';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { MainLayout } from '@/layouts/MainLayout';
import { RootLayout } from '@/layouts/RootLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { OAuthCallbackPage } from '@/pages/auth/OAuthCallbackPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { CartPage } from '@/pages/cart/CartPage';
import { CheckoutSuccessPage } from '@/pages/cart/CheckoutSuccessPage';
import { NotFoundPage } from '@/pages/errors/NotFoundPage';
import { CatalogPage } from '@/pages/catalog/CatalogPage';
import { ProductPage } from '@/pages/product/ProductPage';
import { GuestOnly } from './GuestOnly';
import { RequireAuth } from './RequireAuth';

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: ROUTES.HOME, element: <CatalogPage /> },
          { path: ROUTES.PRODUCT, element: <ProductPage /> },
          {
            element: (
              <GuestOnly>
                <AuthLayout />
              </GuestOnly>
            ),
            children: [
              { path: ROUTES.LOGIN, element: <LoginPage /> },
              { path: ROUTES.REGISTER, element: <RegisterPage /> },
            ],
          },
          {
            element: <AuthLayout />,
            children: [
              { path: ROUTES.OAUTH_CALLBACK, element: <OAuthCallbackPage /> },
            ],
          },
          {
            path: ROUTES.CART,
            element: (
              <RequireAuth roles={[ROLE.CUSTOMER]}>
                <CartPage />
              </RequireAuth>
            ),
          },
          {
            path: ROUTES.CHECKOUT_SUCCESS,
            element: (
              <RequireAuth roles={[ROLE.CUSTOMER]}>
                <CheckoutSuccessPage />
              </RequireAuth>
            ),
          },
          {
            path: ROUTES.ACCOUNT,
            element: (
              <RequireAuth>
                <DashboardLayout title="Мій кабінет" navItems={[]} />
              </RequireAuth>
            ),
          },
          {
            path: ROUTES.SELLER,
            element: (
              <RequireAuth roles={[ROLE.SELLER]}>
                <DashboardLayout title="Кабінет продавця" navItems={[]} />
              </RequireAuth>
            ),
          },
          {
            path: ROUTES.ADMIN,
            element: (
              <RequireAuth roles={[ROLE.ADMIN]}>
                <DashboardLayout title="Адмін-панель" navItems={[]} />
              </RequireAuth>
            ),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
