import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { ROLE } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { AuthLayout } from '@/layouts/AuthLayout';
import {
  type DashboardNavItem,
  DashboardLayout,
} from '@/layouts/DashboardLayout';
import { DisputesPage } from '@/pages/account/DisputesPage';
import { OrderDetailsPage } from '@/pages/account/OrderDetailsPage';
import { OrdersPage } from '@/pages/account/OrdersPage';
import { ProfilePage } from '@/pages/account/ProfilePage';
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
import { AdminAnalyticsPage } from '@/pages/admin/AdminAnalyticsPage';
import { AdminCategoriesPage } from '@/pages/admin/AdminCategoriesPage';
import { AdminDisputePage } from '@/pages/admin/AdminDisputePage';
import { AdminDisputesPage } from '@/pages/admin/AdminDisputesPage';
import { AdminProductsPage } from '@/pages/admin/AdminProductsPage';
import { AdminSellersPage } from '@/pages/admin/AdminSellersPage';
import { ProductFormPage } from '@/pages/seller/ProductFormPage';
import { SellerApplyPage } from '@/pages/seller/SellerApplyPage';
import { SellerAuctionsPage } from '@/pages/seller/SellerAuctionsPage';
import { SellerDashboardPage } from '@/pages/seller/SellerDashboardPage';
import { SellerDisputesPage } from '@/pages/seller/SellerDisputesPage';
import { SellerFinancePage } from '@/pages/seller/SellerFinancePage';
import { SellerOrderPage } from '@/pages/seller/SellerOrderPage';
import { SellerOrdersPage } from '@/pages/seller/SellerOrdersPage';
import { SellerProductsPage } from '@/pages/seller/SellerProductsPage';
import { NewSellerOrderToast } from '@/components/seller/NewSellerOrderToast';
import { GuestOnly } from './GuestOnly';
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
                <DashboardLayout title="Мій кабінет" navItems={ACCOUNT_NAV} />
              </RequireAuth>
            ),
            children: [
              {
                index: true,
                element: <Navigate to={ROUTES.ACCOUNT_ORDERS} replace />,
              },
              {
                path: ROUTES.ACCOUNT_ORDERS,
                element: (
                  <RequireAuth roles={[ROLE.CUSTOMER]}>
                    <OrdersPage />
                  </RequireAuth>
                ),
              },
              {
                path: ROUTES.ACCOUNT_ORDER,
                element: (
                  <RequireAuth roles={[ROLE.CUSTOMER]}>
                    <OrderDetailsPage />
                  </RequireAuth>
                ),
              },
              {
                path: ROUTES.ACCOUNT_DISPUTES,
                element: (
                  <RequireAuth roles={[ROLE.CUSTOMER]}>
                    <DisputesPage />
                  </RequireAuth>
                ),
              },
              { path: ROUTES.ACCOUNT_PROFILE, element: <ProfilePage /> },
            ],
          },
          {
            path: ROUTES.SELLER_APPLY,
            element: (
              <RequireAuth>
                <SellerApplyPage />
              </RequireAuth>
            ),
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
              { index: true, element: <SellerDashboardPage /> },
              { path: ROUTES.SELLER_PRODUCTS, element: <SellerProductsPage /> },
              { path: ROUTES.SELLER_PRODUCT_NEW, element: <ProductFormPage /> },
              {
                path: ROUTES.SELLER_PRODUCT_EDIT,
                element: <ProductFormPage />,
              },
              { path: ROUTES.SELLER_AUCTIONS, element: <SellerAuctionsPage /> },
              { path: ROUTES.SELLER_ORDERS, element: <SellerOrdersPage /> },
              { path: ROUTES.SELLER_ORDER, element: <SellerOrderPage /> },
              { path: ROUTES.SELLER_DISPUTES, element: <SellerDisputesPage /> },
              { path: ROUTES.SELLER_FINANCE, element: <SellerFinancePage /> },
            ],
          },
          {
            path: ROUTES.ADMIN,
            element: (
              <RequireAuth roles={[ROLE.ADMIN]}>
                <DashboardLayout title="Адмін-панель" navItems={ADMIN_NAV} />
              </RequireAuth>
            ),
            children: [
              { index: true, element: <AdminAnalyticsPage /> },
              { path: ROUTES.ADMIN_SELLERS, element: <AdminSellersPage /> },
              { path: ROUTES.ADMIN_PRODUCTS, element: <AdminProductsPage /> },
              {
                path: ROUTES.ADMIN_CATEGORIES,
                element: <AdminCategoriesPage />,
              },
              { path: ROUTES.ADMIN_DISPUTES, element: <AdminDisputesPage /> },
              { path: ROUTES.ADMIN_DISPUTE, element: <AdminDisputePage /> },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
