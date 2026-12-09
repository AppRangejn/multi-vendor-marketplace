import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import { Form, Formik, type FormikHelpers } from 'formik';
import { useRef } from 'react';
import { FormStatusAlert } from '@/components/forms/FormStatusAlert';
import { FormTextField } from '@/components/forms/FormTextField';
import { BID_QUICK_STEPS } from '@/constants/auction';
import { ERROR_CODE } from '@/constants/messages';
import { usePlaceBidMutation } from '@/store/api/auction.api';
import type { Auction } from '@/types/auction';
import { errorMessage, toApiError } from '@/utils/api-error';
import { newIdempotencyKey } from '@/utils/idempotency';
import { formatMoney, toMajor } from '@/utils/money';
import { bidAmountToMinor, bidSchema } from '@/validations/auction';

interface BidValues {
  amount: string;
}

const DEFINITIVE = new Set<string>([
  ERROR_CODE.BID_TOO_LOW,
  ERROR_CODE.AUCTION_ENDED,
  ERROR_CODE.AUCTION_NOT_ACTIVE,
  ERROR_CODE.CANNOT_BID_OWN_AUCTION,
  ERROR_CODE.VALIDATION_FAILED,
]);

export function BidForm({
  auction,
  onPlaced,
}: {
  auction: Auction;
  onPlaced?: () => void;
}) {
  const [placeBid] = usePlaceBidMutation();
  const attempt = useRef<{ amount: number; key: string } | null>(null);
  const schema = bidSchema(auction.minNextBid);

  const keyFor = (amount: number) => {
    if (attempt.current?.amount !== amount) {
      attempt.current = { amount, key: newIdempotencyKey() };
    }
    return attempt.current.key;
  };

  const submit = async (
    values: BidValues,
    helpers: FormikHelpers<BidValues>,
  ) => {
    helpers.setStatus(undefined);
    const amount = bidAmountToMinor(schema.cast(values).amount);
    try {
      await placeBid({
        productId: auction.productId,
        amount,
        idempotencyKey: keyFor(amount),
      }).unwrap();
      attempt.current = null;
      helpers.resetForm({ values: { amount: '' } });
      onPlaced?.();
    } catch (error) {
      if (DEFINITIVE.has(toApiError(error)?.code ?? '')) attempt.current = null;
      helpers.setStatus(errorMessage(error));
    }
  };

  return (
    <Formik<BidValues>
      initialValues={{ amount: '' }}
      validationSchema={schema}
      onSubmit={submit}
    >
      {({ isSubmitting, setFieldValue }) => (
        <Stack component={Form} noValidate spacing={1.5}>
          <FormStatusAlert />
          <Stack
            direction="row"
            spacing={1}
            sx={{ flexWrap: 'wrap', rowGap: 1 }}
          >
            {BID_QUICK_STEPS.map((steps) => {
              const amount = auction.minNextBid + (steps - 1) * auction.bidStep;
              return (
                <Chip
                  key={steps}
                  label={formatMoney(amount)}
                  onClick={() =>
                    void setFieldValue('amount', String(toMajor(amount)))
                  }
                  variant="outlined"
                />
              );
            })}
          </Stack>
          <FormTextField
            name="amount"
            label="Ваша ставка, ₴"
            inputMode="decimal"
            helperText={`Мінімум ${formatMoney(auction.minNextBid)}`}
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            loading={isSubmitting}
          >
            Зробити ставку
          </Button>
        </Stack>
      )}
    </Formik>
  );
}
