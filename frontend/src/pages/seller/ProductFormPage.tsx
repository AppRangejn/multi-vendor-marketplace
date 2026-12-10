import Alert from '@mui/material/Alert';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { FormikHelpers } from 'formik';
import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { QueryError } from '@/components/feedback/QueryError';
import { StatusChip } from '@/components/orders/StatusChip';
import {
  ProductForm,
  type ProductFormValues,
  type SubmitIntent,
} from '@/components/seller/ProductForm';
import { PRODUCT_TYPE } from '@/constants/catalog';
import { ERROR_CODE } from '@/constants/messages';
import { ROUTES } from '@/constants/routes';
import {
  AUCTION_TERMS_EDITABLE_STATUSES,
  PRODUCT_EDITABLE_STATUSES,
  PRODUCT_STATUS,
  PRODUCT_STATUS_COLOR,
  PRODUCT_STATUS_LABEL,
  PRODUCT_SUBMITTABLE_STATUSES,
} from '@/constants/seller';
import { useGetCategoriesQuery } from '@/store/api/catalog.api';
import {
  useCreateProductMutation,
  useGetSellerProductQuery,
  useProductActionMutation,
  useUpdateProductMutation,
} from '@/store/api/seller.api';
import type {
  AuctionTermsInput,
  ProductInput,
  SellerProduct,
} from '@/types/seller';
import { errorMessage, fieldErrors, toApiError } from '@/utils/api-error';
import { flattenCategories } from '@/utils/categories';
import { fromLocalInput, toLocalInput } from '@/utils/datetime';
import { parseMajor, toMajor, toMinor } from '@/utils/money';

const EMPTY_VALUES: ProductFormValues = {
  type: PRODUCT_TYPE.FIXED_PRICE,
  categoryId: '',
  title: '',
  description: '',
  price: '',
  stock: '',
  startPrice: '',
  bidStep: '',
  startsAt: '',
  endsAt: '',
};

const majorText = (minor: number | null | undefined) =>
  minor === null || minor === undefined ? '' : String(toMajor(minor));

function toFormValues(product: SellerProduct): ProductFormValues {
  return {
    type: product.type,
    categoryId: product.category.id,
    title: product.title,
    description: product.description,
    price: majorText(product.price),
    stock: String(product.stock),
    startPrice: majorText(product.auction?.startPrice),
    bidStep: majorText(product.auction?.bidStep),
    startsAt: toLocalInput(product.auction?.startsAt),
    endsAt: toLocalInput(product.auction?.endsAt),
  };
}

function contentOf(values: ProductFormValues): ProductInput {
  const fixed = values.type === PRODUCT_TYPE.FIXED_PRICE;
  return {
    categoryId: values.categoryId,
    title: values.title.trim(),
    description: values.description.trim(),
    ...(fixed
      ? {
          price: toMinor(parseMajor(values.price)),
          stock: Number(values.stock),
        }
      : {}),
  };
}

function auctionOf(values: ProductFormValues): AuctionTermsInput {
  const endsAt = fromLocalInput(values.endsAt) ?? values.endsAt;
  return {
    startPrice: toMinor(parseMajor(values.startPrice)),
    bidStep: toMinor(parseMajor(values.bidStep)),
    startsAt: fromLocalInput(values.startsAt),
    endsAt,
  };
}

export function ProductFormPage() {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const editing = productId !== undefined;
  const categoriesQuery = useGetCategoriesQuery();
  const productQuery = useGetSellerProductQuery(productId ?? '', {
    skip: !editing,
    refetchOnMountOrArgChange: true,
  });
  const [createProduct] = useCreateProductMutation();
  const [updateProduct] = useUpdateProductMutation();
  const [productAction] = useProductActionMutation();

  const categories = useMemo(
    () => flattenCategories(categoriesQuery.data ?? []),
    [categoriesQuery.data],
  );
  const product = productQuery.data;
  const initialValues = useMemo(
    () => (product ? toFormValues(product) : EMPTY_VALUES),
    [product],
  );

  const auctionLocked =
    product !== undefined &&
    !AUCTION_TERMS_EDITABLE_STATUSES.includes(product.status);
  const canSubmitForModeration =
    !product || PRODUCT_SUBMITTABLE_STATUSES.includes(product.status);

  const save = async (
    values: ProductFormValues,
    intent: SubmitIntent,
    helpers: FormikHelpers<ProductFormValues>,
  ) => {
    helpers.setStatus(undefined);
    const auction = values.type === PRODUCT_TYPE.AUCTION;
    try {
      const saved = product
        ? await updateProduct({
            id: product.id,
            body: {
              version: product.version,
              ...contentOf(values),
              ...(auction && !auctionLocked
                ? { auction: auctionOf(values) }
                : {}),
            },
          }).unwrap()
        : await createProduct({
            type: values.type,
            ...contentOf(values),
            ...(auction ? { auction: auctionOf(values) } : {}),
          }).unwrap();
      if (intent === 'submit') {
        await productAction({ id: saved.id, action: 'submit' }).unwrap();
      }
      void navigate(ROUTES.SELLER_PRODUCTS);
    } catch (error) {
      if (toApiError(error)?.code === ERROR_CODE.STALE_VERSION) {
        void productQuery.refetch();
      }
      helpers.setErrors(fieldErrors(error));
      helpers.setStatus(errorMessage(error));
    }
  };

  const loadError = categoriesQuery.error ?? productQuery.error;
  const loading = !categoriesQuery.data || (editing && !product);

  return (
    <Stack spacing={2} sx={{ maxWidth: 760 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="h5" component="h1">
          {editing ? 'Редагування товару' : 'Новий товар'}
        </Typography>
        {product && (
          <StatusChip
            status={product.status}
            labels={PRODUCT_STATUS_LABEL}
            colors={PRODUCT_STATUS_COLOR}
          />
        )}
      </Stack>
      {loadError ? (
        <QueryError
          error={loadError}
          onRetry={() => {
            void categoriesQuery.refetch();
            if (editing) void productQuery.refetch();
          }}
        />
      ) : loading ? (
        <Skeleton variant="rounded" height={420} />
      ) : product && !PRODUCT_EDITABLE_STATUSES.includes(product.status) ? (
        <Alert severity="info">
          Товар у статусі «{PRODUCT_STATUS_LABEL[product.status]}» зараз не
          можна редагувати.
        </Alert>
      ) : product?.auction && product.auction.bidsCount > 0 ? (
        <Alert severity="info">
          На лот уже зроблено ставки, тому редагувати його не можна.
        </Alert>
      ) : (
        <Paper variant="outlined" sx={{ p: 3 }}>
          <Stack spacing={2}>
            {product?.status === PRODUCT_STATUS.ACTIVE && (
              <Alert severity="warning">
                Зміна назви, опису чи категорії поверне товар на модерацію.
              </Alert>
            )}
            {product?.status === PRODUCT_STATUS.REJECTED &&
              product.moderationNote && (
                <Alert severity="error">
                  Причина відхилення: {product.moderationNote}
                </Alert>
              )}
            <ProductForm
              initialValues={initialValues}
              categories={categories}
              typeLocked={editing}
              auctionLocked={auctionLocked}
              canSubmitForModeration={canSubmitForModeration}
              onSubmit={save}
            />
          </Stack>
        </Paper>
      )}
    </Stack>
  );
}
