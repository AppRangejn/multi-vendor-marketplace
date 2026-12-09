const formatter = new Intl.NumberFormat('uk-UA', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export const formatRate = (rate: number): string => formatter.format(rate);
