import type { Locator, Page } from '@playwright/test';

export const productStock = (page: Page, text: string): Locator =>
  page.locator(
    `xpath=//main//*[normalize-space(text())="${text}"][not(ancestor::a)]`,
  );
