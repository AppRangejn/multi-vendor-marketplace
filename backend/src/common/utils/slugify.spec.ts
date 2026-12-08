import { slugify, transliterate } from './slugify.js';

describe('transliterate', () => {
  it.each([
    ['Київ', 'kyiv'],
    ['Згорани', 'zghorany'],
    ['Єнакієве', 'yenakiieve'],
    ['Їжакевич', 'yizhakevych'],
    ['Йосипівка', 'yosypivka'],
    ['Юрій', 'yurii'],
    ['Яготин', 'yahotyn'],
    ['Знам’янка', 'znamianka'],
    ['Ґалаґан', 'galagan'],
    ['Щербухи', 'shcherbukhy'],
  ])(
    'follows the official Ukrainian romanization: %s → %s',
    (input, expected) => {
      expect(transliterate(input)).toBe(expected);
    },
  );
});

describe('slugify', () => {
  it.each([
    ['Побутова техніка', 'pobutova-tekhnika'],
    ['Дитячі іграшки & ігри', 'dytiachi-ihrashky-ihry'],
    ['  Books -- Comics!  ', 'books-comics'],
    ['Café Crème', 'cafe-creme'],
    ['TV 4K / 8K', 'tv-4k-8k'],
    ['日本', ''],
  ])('turns %j into %j', (input, expected) => {
    expect(slugify(input, 120)).toBe(expected);
  });

  it('cuts to the max length without a trailing dash', () => {
    expect(slugify('abc def ghi', 8)).toBe('abc-def');
  });
});
