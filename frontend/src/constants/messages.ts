export const ERROR_CODE = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  OAUTH_PROVIDER_DISABLED: 'OAUTH_PROVIDER_DISABLED',
  OAUTH_FAILED: 'OAUTH_FAILED',
  OAUTH_EMAIL_NOT_VERIFIED: 'OAUTH_EMAIL_NOT_VERIFIED',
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
} as const;
