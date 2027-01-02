import { test, expect } from "@playwright/test";

test("visible demo distinguishes AI status from logical simulation", async ({ page }) => {
  await page.goto("http://localhost:5173");
  await expect(page.getByText(/Fixture mode|AI provider unavailable/)).toBeVisible();
  await expect(page.getByText(/Simulation-only/i)).toBeVisible();
});
