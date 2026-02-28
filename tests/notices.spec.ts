import { test, expect } from '@playwright/test';

test.describe('Notice Management Workflow', () => {
  test.setTimeout(60000);

  test('Create, Filter, and View Notice', async ({ page }) => {
    // 1. LOGIN
    await page.goto('http://localhost:3000');
    // Check for lockout
    const lockout = page.locator('text=Account temporarily locked');
    if (await lockout.count() > 0) await page.waitForTimeout(31000);

    await page.fill('input[type="text"]', 'admin');
    await page.fill('input[type="password"]', 'admin123');
    // Button text changed from "Login" to "Sign In"
    await page.click('button:has-text("Sign In")');
    await page.waitForTimeout(2000);

    // 2. CREATE NOTICE
    await page.click('button:has-text("New Notice")');
    await expect(page.locator('h3:has-text("Create New Notice")')).toBeVisible();

    const uniqueNum = `AUTO-${Date.now()}`;
    await page.fill('input[name="gstin"]', '29ABCDE1234F1Z5');
    await page.fill('input[name="noticeNumber"]', uniqueNum);
    await page.fill('input[name="dateOfIssue"]', new Date().toISOString().split('T')[0]);

    await page.click('button:has-text("Create Notice")');
    await page.waitForTimeout(1000);

    // 3. VERIFY IN LIST
    await page.fill('input[placeholder*="Search"]', uniqueNum);
    await page.waitForTimeout(500);
    await expect(page.locator(`text=${uniqueNum}`)).toBeVisible();

    // 4. VIEW DETAIL
    await page.click(`text=${uniqueNum}`);
    await page.waitForTimeout(1000);
    await expect(page.locator('h1')).toContainText(uniqueNum);

    console.log('Notice Workflow Passed');
  });
});
