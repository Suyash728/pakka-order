import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoSeriousA11yViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const blocking = violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.helpUrl}`);
  expect(blocking, blocking.join("\n")).toEqual([]);
}

test("demo path: load sample day -> 3 regions visible -> axe clean", async ({ page }) => {
  await page.goto("/");

  // 1. Verify 3 core landmarks per AGENTS.md / openapi.yaml
  await expect(page.getByRole("region", { name: "Buyer chat" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Agent trace" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Seller co-founder" })).toBeVisible();

  // 2. Click load sample day button and wait for orders
  const loadDayBtn = page.getByRole("button", { name: "Load sample day" });
  await expect(loadDayBtn).toBeVisible();
  await loadDayBtn.click();
  await expect(
    page.getByRole("region", { name: "Buyer chat" }).getByText("PO-0101")
  ).toBeVisible();

  // 3. Verify accessibility with axe
  await expectNoSeriousA11yViolations(page);
});
