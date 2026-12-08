const UKRAINIAN: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'h',
  ґ: 'g',
  д: 'd',
  е: 'e',
  є: 'ie',
  ж: 'zh',
  з: 'z',
  и: 'y',
  і: 'i',
  ї: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ь: '',
  ю: 'iu',
  я: 'ia',
  ы: 'y',
  э: 'e',
  ё: 'io',
  ъ: '',
  "'": '',
  '’': '',
  ʼ: '',
};

const WORD_START: Readonly<Record<string, string>> = {
  є: 'ye',
  ї: 'yi',
  й: 'y',
  ю: 'yu',
  я: 'ya',
};

const APOSTROPHES = new Set(["'", '’', 'ʼ']);

const continuesWord = (char: string | undefined) =>
  !!char && (/\p{L}/u.test(char) || APOSTROPHES.has(char));

export function transliterate(input: string): string {
  const text = input.toLowerCase().replace(/зг/g, 'zgh');
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const atWordStart = !continuesWord(text[i - 1]);
    result +=
      (atWordStart ? WORD_START[char] : undefined) ?? UKRAINIAN[char] ?? char;
  }
  return result;
}

export function slugify(input: string, maxLength: number): string {
  return transliterate(input)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, maxLength)
    .replace(/^-+|-+$/g, '');
}
