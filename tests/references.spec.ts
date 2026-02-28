import { test, expect } from '@playwright/test';

test.describe('Reference Library', () => {
    test.setTimeout(90000); // 1.5 minutes

    test('Navigate and Verify Library', async ({ page }) => {
        // Login
        await page.goto('http://localhost:3000/#/');
        // Check if login needed
        // Wait for potential redirect
        await page.waitForTimeout(1000);

        // Check if we are on login page
        if (page.url().includes('/login')) {
            console.log('On login page, logging in...');
            await page.fill('input[type="text"]', 'admin');
            await page.fill('input[type="password"]', 'admin123');
            await page.click('button:has-text("Sign In")');
            await expect(page).toHaveURL(/.*#\/$/, { timeout: 10000 }); // Wait for redirect to dashboard
            console.log('Login successful, at Dashboard');
        } else {
            console.log('Already at Dashboard');
        }

        // Navigate to Library
        console.log('Navigating to References...');
        await page.goto('http://localhost:3000/#/references');
        await expect(page).toHaveURL(/.*#\/references/, { timeout: 5000 });

        // Verify Structure
        console.log('Checking for header...');
        // Use more specific selector to avoid ambiguity with Layout header
        await expect(page.locator('h1.text-2xl:has-text("Reference Library")')).toBeVisible({ timeout: 15000 });
        await expect(page.locator('text=Acts')).toBeVisible();
        await expect(page.locator('text=Rules')).toBeVisible();

        // Expand Acts
        await page.click('text=Acts'); // Should toggle
        await page.waitForTimeout(500);

        // Check for specific Act if seeded, or just structure
        // Assuming partial text match for any Act content
        const searchInput = page.locator('input[placeholder*="Search"]');
        await expect(searchInput).toBeVisible();

        console.log('Reference Library Loaded Successfully');
    });
});
