import { test, expect } from "@playwright/test";

test("visible demo distinguishes fixture AI from logical simulation", async ({ page }) => {
  await page.goto("http://localhost:5173");
  await expect(page.getByText("Fixture mode")).toBeVisible();
  await expect(page.getByText(/Simulation-only/i)).toBeVisible();
});
