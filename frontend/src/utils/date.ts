import { LOCALE } from '@/constants/money';

const dateFormatter = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium' });
const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const formatDate = (iso: string): string =>
  dateFormatter.format(new Date(iso));
export const formatDateTime = (iso: string): string =>
  dateTimeFormatter.format(new Date(iso));
