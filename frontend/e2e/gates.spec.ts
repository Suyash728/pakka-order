import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoSeriousA11yViolations(page: Page) {
  // Scan the settled UI: reduced motion turns off entrance animations that fade text in.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(300);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const blocking = violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(
      (v) =>
        `${v.impact}: ${v.id} (${v.nodes.length}) ${v.helpUrl}\n  ${v.nodes.map((n) => `${n.target.join(" ")} :: ${n.failureSummary?.split("\n")[1] ?? ""}`).join("\n  ")}`,
    );
  expect(blocking, blocking.join("\n")).toEqual([]);
}

/** Open the app and wait until it has hydrated and loaded the first day of orders. */
async function gotoReady(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Orders" }).getByText("PO-0101")).toBeVisible({
    timeout: 20_000,
  });
}

async function ledgerTotal(page: Page) {
  const text = await page.getByRole("status").filter({ hasText: "protected" }).innerText();
  return Number(text.replace(/[^0-9]/g, ""));
}

test.describe.configure({ mode: "serial", timeout: 90_000 });

test("Gate 1: cod_high_risk -> check -> pay -> counter +200 (R2, R3, R8, R10)", async ({
  page,
}) => {
  await gotoReady(page);
  await page.getByRole("button", { name: /COD high risk/ }).click();
  const seller = page.getByRole("region", { name: "Seller co-founder" });
  await seller.getByRole("button", { name: "Run COD check" }).click();

  await expect(seller.getByText("High risk")).toBeVisible({ timeout: 30_000 });
  const pay = page
    .getByRole("region", { name: "Buyer chat" })
    .getByRole("button", { name: /Pay .* by UPI/ });
  await expect(pay).toBeVisible({ timeout: 30_000 });

  const trace = page.getByRole("region", { name: "Agent trace" });
  // R10: each beat adds at least 3 trace rows
  await expect
    .poll(() => trace.getByRole("listitem").count(), { timeout: 15_000 })
    .toBeGreaterThanOrEqual(3);

  const before = await ledgerTotal(page);
  await pay.click();
  await expect(page.getByText("Converted to prepaid. Ships today.")).toBeVisible({
    timeout: 20_000,
  });
  await expect.poll(() => ledgerTotal(page), { timeout: 10_000 }).toBe(before + 200);
  await expect(seller.getByText("Pakka · Paid")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test("Gate 2: return_wardrobing -> challenge -> upload -> BLOCK +120 (R4, R5, R7, R8)", async ({
  page,
}) => {
  await gotoReady(page);
  await page.getByRole("button", { name: /Wardrobing return/ }).click();
  const buyer = page.getByRole("region", { name: "Buyer chat" });
  await expect(buyer.getByLabel("Reason")).toBeVisible();
  await buyer.getByLabel("Reason").selectOption("NOT_AS_DESCRIBED");
  await buyer.getByRole("button", { name: "Request return" }).click();

  await expect(page.getByTestId("challenge-card")).toBeVisible();
  // Upload inputs are labelled (R5)
  await buyer.getByLabel("Whole item").setInputFiles("../seed/photos/PO-0402_whole.jpg");
  await buyer.getByLabel(/with gesture/).setInputFiles("../seed/photos/PO-0402_tag.jpg");

  const before = await ledgerTotal(page);
  await buyer.getByRole("button", { name: "Send photos" }).click();

  const seller = page.getByRole("region", { name: "Seller co-founder" });
  await expect(seller.getByTestId("verdict-card")).toBeVisible({ timeout: 60_000 });
  await expect(seller.getByText("Blocked", { exact: true })).toBeVisible();
  await expect.poll(() => ledgerTotal(page), { timeout: 10_000 }).toBe(before + 120);
  await expectNoSeriousA11yViolations(page);
});

test("Seller override is keyboard reachable and writes a trace row (R9)", async ({ page }) => {
  await gotoReady(page);
  await page.getByRole("button", { name: /COD high risk/ }).click();
  const seller = page.getByRole("region", { name: "Seller co-founder" });
  await seller.getByRole("button", { name: "Run COD check" }).click();
  const ship = seller.getByRole("button", { name: "Ship anyway" });
  await expect(ship).toBeEnabled({ timeout: 60_000 });
  await ship.focus();
  await expect(ship).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(seller.getByText("Cleared to ship").first()).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Agent trace" })
      .getByText("Seller override", { exact: true })
      .first(),
  ).toBeVisible();
});
