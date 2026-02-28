import { test, expect } from '@playwright/test';

test.describe('Authentication', () => {
    test('Login with valid credentials', async ({ page }) => {
        await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });

        // Check if already logged in (dashboard visible)
        const isDashboard = await page.locator('text=Dashboard').count() > 0;
        if (!isDashboard) {
            // Ensure not locked out
            const lockout = page.locator('text=Account temporarily locked');
            if (await lockout.count() > 0) {
                await page.waitForTimeout(31000); // wait for 30s lockout
            }
            await page.fill('input[type="text"]', 'admin');
            await page.fill('input[type="password"]', 'admin123');
            // Button text changed from "Login" to "Sign In"
            await page.click('button:has-text("Sign In")');
        }

        await expect(page.locator('text=Dashboard')).toBeVisible({ timeout: 10000 });
    });
});
