export const ERROR_CODE = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  OAUTH_PROVIDER_DISABLED: 'OAUTH_PROVIDER_DISABLED',
  OAUTH_FAILED: 'OAUTH_FAILED',
  OAUTH_EMAIL_NOT_VERIFIED: 'OAUTH_EMAIL_NOT_VERIFIED',
  NOT_FOUND: 'NOT_FOUND',
  FORBIDDEN: 'FORBIDDEN',
  CONFLICT: 'CONFLICT',
  AUCTION_ENDED: 'AUCTION_ENDED',
  AUCTION_NOT_ACTIVE: 'AUCTION_NOT_ACTIVE',
  AUCTION_NOT_WON_BY_USER: 'AUCTION_NOT_WON_BY_USER',
  BID_TOO_LOW: 'BID_TOO_LOW',
  CANNOT_BID_OWN_AUCTION: 'CANNOT_BID_OWN_AUCTION',
  PRODUCT_UNAVAILABLE: 'PRODUCT_UNAVAILABLE',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
} as const;

export const NETWORK_ERROR_MESSAGE =
  'Немає з’єднання з сервером. Перевірте мережу.';
export const UNKNOWN_ERROR_MESSAGE = 'Щось пішло не так. Спробуйте ще раз.';

export const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  [ERROR_CODE.VALIDATION_FAILED]: 'Перевірте правильність заповнення полів.',
  [ERROR_CODE.RATE_LIMITED]:
    'Забагато спроб. Зачекайте трохи та спробуйте знову.',
  [ERROR_CODE.INVALID_CREDENTIALS]: 'Невірний email або пароль.',
  [ERROR_CODE.EMAIL_TAKEN]: 'Акаунт з таким email вже існує.',
  [ERROR_CODE.OAUTH_PROVIDER_DISABLED]: 'Вхід через Google зараз недоступний.',
  [ERROR_CODE.OAUTH_FAILED]: 'Не вдалося увійти через Google.',
  [ERROR_CODE.OAUTH_EMAIL_NOT_VERIFIED]:
    'Email вашого Google-акаунта не підтверджений.',
  [ERROR_CODE.NOT_FOUND]: 'Не знайдено.',
  [ERROR_CODE.FORBIDDEN]: 'Недостатньо прав для цієї дії.',
  [ERROR_CODE.CONFLICT]: 'Дані змінилися. Оновіть сторінку та спробуйте знову.',
  [ERROR_CODE.AUCTION_ENDED]: 'Аукціон уже завершився.',
  [ERROR_CODE.AUCTION_NOT_ACTIVE]: 'Аукціон ще не відкритий для ставок.',
  [ERROR_CODE.AUCTION_NOT_WON_BY_USER]:
    'Оформити покупку може лише переможець аукціону.',
  [ERROR_CODE.BID_TOO_LOW]: 'Ставку вже перебили. Мінімальна сума оновлена.',
  [ERROR_CODE.CANNOT_BID_OWN_AUCTION]: 'Не можна робити ставки на власний лот.',
  [ERROR_CODE.PRODUCT_UNAVAILABLE]: 'Товар недоступний.',
  [ERROR_CODE.IDEMPOTENCY_KEY_REUSED]:
    'Запит уже обробляється. Спробуйте ще раз.',
};

export const VALIDATION_MESSAGES = {
  REQUIRED: 'Обов’язкове поле',
  EMAIL: 'Некоректний email',
  tooShort: (min: number) => `Мінімум ${min} символів`,
  tooLong: (max: number) => `Максимум ${max} символів`,
  PASSWORDS_MISMATCH: 'Паролі не збігаються',
  NUMBER: 'Введіть число',
  NOT_NEGATIVE: 'Не може бути від’ємним',
  tooBig: (max: string) => `Не більше ${max}`,
  PRICE_RANGE: 'Мінімальна ціна більша за максимальну',
  minAmount: (min: string) => `Мінімум ${min}`,
  KOPIYKAS: 'Не більше двох знаків після коми',
} as const;
