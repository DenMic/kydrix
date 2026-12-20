import { expect, test } from "@playwright/test";

// Proves that every CI system can launch the browser the Kydrix runner will use.
test("launches a browser and finds an element by its data-kydrix name", async ({ page }) => {
  await page.setContent('<button data-kydrix="Send">Send</button>');
  await expect(page.locator('[data-kydrix="Send"]')).toBeVisible();
});
