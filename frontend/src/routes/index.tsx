import {
  createBrowserRouter,
  Navigate,
  Outlet,
  type RouteObject,
} from 'react-router';
import { PageLoader } from '@/components/feedback/PageLoader';
import { NewSellerOrderToast } from '@/components/seller/NewSellerOrderToast';
import { ROLE } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { AuthLayout } from '@/layouts/AuthLayout';
import {
  type DashboardNavItem,
  DashboardLayout,
} from '@/layouts/DashboardLayout';
import { MainLayout } from '@/layouts/MainLayout';
import { RootLayout } from '@/layouts/RootLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { OAuthCallbackPage } from '@/pages/auth/OAuthCallbackPage';
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { CartPage } from '@/pages/cart/CartPage';
import { CheckoutSuccessPage } from '@/pages/cart/CheckoutSuccessPage';
import { CatalogPage } from '@/pages/catalog/CatalogPage';
import { NotFoundPage } from '@/pages/errors/NotFoundPage';
import { RouteErrorPage } from '@/pages/errors/RouteErrorPage';
import { ProductPage } from '@/pages/product/ProductPage';
import { GuestOnly } from './GuestOnly';
import { lazyPage } from './lazy-page';
import { RequireAuth } from './RequireAuth';

const ACCOUNT_NAV: DashboardNavItem[] = [
  { to: ROUTES.ACCOUNT_ORDERS, label: 'Замовлення' },
  { to: ROUTES.ACCOUNT_DISPUTES, label: 'Спори' },
  { to: ROUTES.ACCOUNT_PROFILE, label: 'Профіль' },
];

const ADMIN_NAV: DashboardNavItem[] = [
  { to: ROUTES.ADMIN, label: 'Аналітика', end: true },
  { to: ROUTES.ADMIN_SELLERS, label: 'Продавці' },
  { to: ROUTES.ADMIN_PRODUCTS, label: 'Товари' },
  { to: ROUTES.ADMIN_CATEGORIES, label: 'Категорії' },
  { to: ROUTES.ADMIN_DISPUTES, label: 'Спори' },
];

const SELLER_NAV: DashboardNavItem[] = [
  { to: ROUTES.SELLER, label: 'Огляд', end: true },
  { to: ROUTES.SELLER_PRODUCTS, label: 'Товари' },
  { to: ROUTES.SELLER_AUCTIONS, label: 'Аукціони' },
  { to: ROUTES.SELLER_ORDERS, label: 'Замовлення' },
  { to: ROUTES.SELLER_DISPUTES, label: 'Спори' },
  { to: ROUTES.SELLER_FINANCE, label: 'Фінанси' },
];

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    hydrateFallbackElement: <PageLoader />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <MainLayout />,
        children: [
          {
            errorElement: <RouteErrorPage />,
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
                  {
                    path: ROUTES.OAUTH_CALLBACK,
                    element: <OAuthCallbackPage />,
                  },
                  { path: ROUTES.VERIFY_EMAIL, element: <VerifyEmailPage /> },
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
                    <DashboardLayout
                      title="Мій кабінет"
                      navItems={ACCOUNT_NAV}
                    />
                  </RequireAuth>
                ),
                children: [
                  {
                    index: true,
                    element: <Navigate to={ROUTES.ACCOUNT_ORDERS} replace />,
                  },
                  {
                    element: (
                      <RequireAuth roles={[ROLE.CUSTOMER]}>
                        <Outlet />
                      </RequireAuth>
                    ),
                    children: [
                      {
                        path: ROUTES.ACCOUNT_ORDERS,
                        lazy: lazyPage(
                          () => import('@/pages/account/OrdersPage'),
                          (module) => module.OrdersPage,
                        ),
                      },
                      {
                        path: ROUTES.ACCOUNT_ORDER,
                        lazy: lazyPage(
                          () => import('@/pages/account/OrderDetailsPage'),
                          (module) => module.OrderDetailsPage,
                        ),
                      },
                      {
                        path: ROUTES.ACCOUNT_DISPUTES,
                        lazy: lazyPage(
                          () => import('@/pages/account/DisputesPage'),
                          (module) => module.DisputesPage,
                        ),
                      },
                    ],
                  },
                  {
                    path: ROUTES.ACCOUNT_PROFILE,
                    lazy: lazyPage(
                      () => import('@/pages/account/ProfilePage'),
                      (module) => module.ProfilePage,
                    ),
                  },
                ],
              },
              {
                element: (
                  <RequireAuth>
                    <Outlet />
                  </RequireAuth>
                ),
                children: [
                  {
                    path: ROUTES.SELLER_APPLY,
                    lazy: lazyPage(
                      () => import('@/pages/seller/SellerApplyPage'),
                      (module) => module.SellerApplyPage,
                    ),
                  },
                ],
              },
              {
                path: ROUTES.SELLER,
                element: (
                  <RequireAuth
                    roles={[ROLE.SELLER]}
                    fallback={<Navigate to={ROUTES.SELLER_APPLY} replace />}
                  >
                    <DashboardLayout
                      title="Кабінет продавця"
                      navItems={SELLER_NAV}
                    />
                    <NewSellerOrderToast />
                  </RequireAuth>
                ),
                children: [
                  {
                    index: true,
                    lazy: lazyPage(
                      () => import('@/pages/seller/SellerDashboardPage'),
                      (module) => module.SellerDashboardPage,
                    ),
                  },
                  {
                    path: ROUTES.SELLER_PRODUCTS,
                    lazy: lazyPage(
                      () => import('@/pages/seller/SellerProductsPage'),
                      (module) => module.SellerProductsPage,
                    ),
                  },
                  {
                    path: ROUTES.SELLER_PRODUCT_NEW,
                    lazy: lazyPage(
                      () => import('@/pages/seller/ProductFormPage'),
                      (module) => module.ProductFormPage,
                    ),
                  },
                  {
                    path: ROUTES.SELLER_PRODUCT_EDIT,
                    lazy: lazyPage(
                      () => import('@/pages/seller/ProductFormPage'),
                      (module) => module.ProductFormPage,
                    ),
                  },
                  {
                    path: ROUTES.SELLER_AUCTIONS,
                    lazy: lazyPage(
                      () => import('@/pages/seller/SellerAuctionsPage'),
                      (module) => module.SellerAuctionsPage,
                    ),
                  },
                  {
                    path: ROUTES.SELLER_ORDERS,
                    lazy: lazyPage(
                      () => import('@/pages/seller/SellerOrdersPage'),
                      (module) => module.SellerOrdersPage,
                    ),
                  },
                  {
                    path: ROUTES.SELLER_ORDER,
                    lazy: lazyPage(
                      () => import('@/pages/seller/SellerOrderPage'),
                      (module) => module.SellerOrderPage,
                    ),
                  },
                  {
                    path: ROUTES.SELLER_DISPUTES,
                    lazy: lazyPage(
                      () => import('@/pages/seller/SellerDisputesPage'),
                      (module) => module.SellerDisputesPage,
                    ),
                  },
                  {
                    path: ROUTES.SELLER_FINANCE,
                    lazy: lazyPage(
                      () => import('@/pages/seller/SellerFinancePage'),
                      (module) => module.SellerFinancePage,
                    ),
                  },
                ],
              },
              {
                path: ROUTES.ADMIN,
                element: (
                  <RequireAuth roles={[ROLE.ADMIN]}>
                    <DashboardLayout
                      title="Адмін-панель"
                      navItems={ADMIN_NAV}
                    />
                  </RequireAuth>
                ),
                children: [
                  {
                    index: true,
                    lazy: lazyPage(
                      () => import('@/pages/admin/AdminAnalyticsPage'),
                      (module) => module.AdminAnalyticsPage,
                    ),
                  },
                  {
                    path: ROUTES.ADMIN_SELLERS,
                    lazy: lazyPage(
                      () => import('@/pages/admin/AdminSellersPage'),
                      (module) => module.AdminSellersPage,
                    ),
                  },
                  {
                    path: ROUTES.ADMIN_PRODUCTS,
                    lazy: lazyPage(
                      () => import('@/pages/admin/AdminProductsPage'),
                      (module) => module.AdminProductsPage,
                    ),
                  },
                  {
                    path: ROUTES.ADMIN_CATEGORIES,
                    lazy: lazyPage(
                      () => import('@/pages/admin/AdminCategoriesPage'),
                      (module) => module.AdminCategoriesPage,
                    ),
                  },
                  {
                    path: ROUTES.ADMIN_DISPUTES,
                    lazy: lazyPage(
                      () => import('@/pages/admin/AdminDisputesPage'),
                      (module) => module.AdminDisputesPage,
                    ),
                  },
                  {
                    path: ROUTES.ADMIN_DISPUTE,
                    lazy: lazyPage(
                      () => import('@/pages/admin/AdminDisputePage'),
                      (module) => module.AdminDisputePage,
                    ),
                  },
                ],
              },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
