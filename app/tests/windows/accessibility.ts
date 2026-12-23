import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export async function checkScreen(page: Page, screen: string) {
  const result = await new AxeBuilder({ page }).setLegacyMode().analyze();
  expect
    .soft(
      result.violations.map((v) => ({
        rule: v.id,
        target: v.nodes[0].target,
        detail: v.nodes[0].failureSummary,
      })),
      screen,
    )
    .toEqual([]);
}
