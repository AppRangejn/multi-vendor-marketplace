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
  OUT_OF_STOCK: 'OUT_OF_STOCK',
  PRICE_CHANGED: 'PRICE_CHANGED',
  CART_EMPTY: 'CART_EMPTY',
  CART_LIMIT_EXCEEDED: 'CART_LIMIT_EXCEEDED',
  CANNOT_BUY_OWN_PRODUCT: 'CANNOT_BUY_OWN_PRODUCT',
  PRODUCT_TYPE_MISMATCH: 'PRODUCT_TYPE_MISMATCH',
  REVIEW_NOT_ALLOWED: 'REVIEW_NOT_ALLOWED',
  REVIEW_EXISTS: 'REVIEW_EXISTS',
  DISPUTE_NOT_ALLOWED: 'DISPUTE_NOT_ALLOWED',
  DISPUTE_ALREADY_OPEN: 'DISPUTE_ALREADY_OPEN',
  STALE_VERSION: 'STALE_VERSION',
  PRODUCT_NOT_EDITABLE: 'PRODUCT_NOT_EDITABLE',
  AUCTION_LOCKED: 'AUCTION_LOCKED',
  SELLER_NOT_APPROVED: 'SELLER_NOT_APPROVED',
  STORE_NAME_TAKEN: 'STORE_NAME_TAKEN',
  SELLER_APPLICATION_EXISTS: 'SELLER_APPLICATION_EXISTS',
  INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
  REFUND_EXCEEDS_QUANTITY: 'REFUND_EXCEEDS_QUANTITY',
  SELF_MODERATION_FORBIDDEN: 'SELF_MODERATION_FORBIDDEN',
  CATEGORY_SLUG_TAKEN: 'CATEGORY_SLUG_TAKEN',
  CATEGORY_HAS_CHILDREN: 'CATEGORY_HAS_CHILDREN',
  CATEGORY_HAS_PRODUCTS: 'CATEGORY_HAS_PRODUCTS',
  CATEGORY_CYCLE: 'CATEGORY_CYCLE',
  CATEGORY_TOO_DEEP: 'CATEGORY_TOO_DEEP',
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
  [ERROR_CODE.OUT_OF_STOCK]: 'Недостатньо товару на складі.',
  [ERROR_CODE.PRICE_CHANGED]:
    'Ціни змінилися. Перевірте нову суму та підтвердьте ще раз.',
  [ERROR_CODE.CART_EMPTY]: 'Кошик порожній.',
  [ERROR_CODE.CART_LIMIT_EXCEEDED]:
    'У кошику може бути не більше 50 різних товарів.',
  [ERROR_CODE.CANNOT_BUY_OWN_PRODUCT]: 'Не можна купувати власні товари.',
  [ERROR_CODE.PRODUCT_TYPE_MISMATCH]: 'Лот аукціону не можна додати в кошик.',
  [ERROR_CODE.REVIEW_NOT_ALLOWED]:
    'Відгук можна залишити лише після отримання товару.',
  [ERROR_CODE.REVIEW_EXISTS]: 'Ви вже залишили відгук на цей товар.',
  [ERROR_CODE.DISPUTE_NOT_ALLOWED]:
    'Спір для цього замовлення відкрити неможливо: минув строк або кошти вже виплачені продавцю.',
  [ERROR_CODE.DISPUTE_ALREADY_OPEN]: 'Спір щодо цього замовлення вже відкрито.',
  [ERROR_CODE.STALE_VERSION]:
    'Товар змінився в іншій вкладці. Ми завантажили актуальну версію, перевірте та збережіть ще раз.',
  [ERROR_CODE.PRODUCT_NOT_EDITABLE]:
    'Товар на модерації, редагувати його зараз не можна.',
  [ERROR_CODE.AUCTION_LOCKED]: 'Лот уже має ставки, змінювати умови не можна.',
  [ERROR_CODE.SELLER_NOT_APPROVED]: 'Ваш магазин ще не схвалений.',
  [ERROR_CODE.STORE_NAME_TAKEN]: 'Магазин з такою назвою вже існує.',
  [ERROR_CODE.SELLER_APPLICATION_EXISTS]: 'Заявку вже подано.',
  [ERROR_CODE.INVALID_STATUS_TRANSITION]:
    'Цю дію не можна виконати в поточному статусі.',
  [ERROR_CODE.REFUND_EXCEEDS_QUANTITY]:
    'Не можна повернути більше, ніж було куплено.',
  [ERROR_CODE.SELF_MODERATION_FORBIDDEN]:
    'Не можна модерувати власну заявку чи товар.',
  [ERROR_CODE.CATEGORY_SLUG_TAKEN]: 'Категорія з таким slug вже існує.',
  [ERROR_CODE.CATEGORY_HAS_CHILDREN]:
    'Спочатку видаліть або перенесіть підкатегорії.',
  [ERROR_CODE.CATEGORY_HAS_PRODUCTS]:
    'У категорії є товари, видалити її не можна.',
  [ERROR_CODE.CATEGORY_CYCLE]:
    'Категорію не можна вкласти в саму себе чи свою підкатегорію.',
  [ERROR_CODE.CATEGORY_TOO_DEEP]:
    'Максимальна вкладеність категорій — 3 рівні.',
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
  INTEGER: 'Ціле число',
  POSITIVE: 'Має бути більше нуля',
  DATE: 'Вкажіть дату й час',
  FUTURE: 'Дата має бути в майбутньому',
  ENDS_AFTER_START: 'Завершення має бути пізніше за старт',
  minDuration: 'Аукціон триває щонайменше 1 хвилину',
  maxDuration: 'Аукціон триває не довше 30 днів',
  tooShortText: (min: number) => `Мінімум ${min} символи`,
  PICK_ITEMS: 'Оберіть хоча б одну позицію',
  SLUG: 'Лише малі латинські літери, цифри та дефіси',
  DATE_RANGE: 'Дата початку пізніша за дату завершення',
  maxPeriod: (days: number) => `Період не довший за ${days} днів`,
} as const;
