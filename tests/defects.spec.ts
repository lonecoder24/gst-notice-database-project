import { test, expect } from '@playwright/test';

test.describe('Defects & Payments Workflow', () => {
    // Set timeout to 2 minutes for this suite
    test.setTimeout(120000);

    test('Complete Workflow: Setup, Payment Modal, Waiver Modal, Balance', async ({ page }) => {
        console.log('Starting Consolidated Workflow Test...');

        // 1. LOGIN & NAVIGATION
        await page.goto('http://localhost:3000');
        await page.fill('input[type="text"]', 'admin');
        await page.fill('input[type="password"]', 'admin123');
        await page.click('button:has-text("Login")');
        await page.waitForTimeout(2000);

        // Go to Notices
        await page.click('text=Notices');
        await page.waitForTimeout(1000);

        // 2. DATA SETUP (Notice)
        const rowCount = await page.locator('tr.cursor-pointer').count();
        if (rowCount === 0) {
            console.log('No notices found. Creating a test notice...');
            await page.click('button:has-text("New Notice")');
            await page.waitForTimeout(1000);
            await page.fill('input[name="gstin"]', '27ABCDE1234F1Z5');
            await page.fill('input[name="noticeNumber"]', `TEST-${Date.now()}`);
            await page.click('button:has-text("Create Notice")');
            await page.waitForTimeout(2000);
        } else {
            // Click first available notice
            await page.locator('tr.cursor-pointer').first().click();
            await page.waitForTimeout(2000);
        }

        // Go to Defects Tab
        await page.click('button:has-text("Defects & Payments")');
        await page.waitForTimeout(1000);

        // 3. DATA SETUP (Defect)
        const editBtnsCount = await page.locator('button[title="Edit"]').count();
        if (editBtnsCount === 0) {
            console.log('No defects found. Creating a test defect...');
            await page.click('button:has-text("Add Defect")');
            await page.waitForTimeout(1000);
            await page.fill('input[placeholder="e.g., Short Payment"]', 'Test Defect');
            await page.fill('input[placeholder="e.g., Section 73"]', 'Section 73');
            const numInput = page.locator('input[type="number"]').first();
            await numInput.fill('1000');
            await page.click('button:has-text("Save Defect")');
            await page.waitForTimeout(1000);
        }

        // 4. VERIFY RECORD PAYMENT MODAL
        console.log('Verifying Record Payment Modal...');
        // Ensure "Pay" button is visible before clicking
        // Sometimes button might be hidden if already paid, but new defect is unpaid
        const payBtn = page.locator('button[title="Record Payment"]').first();
        await expect(payBtn).toBeVisible({ timeout: 5000 });
        await payBtn.click();

        await expect(page.locator('h3:has-text("Record Payment")')).toBeVisible();
        await expect(page.locator('input[placeholder="CPIN..."]')).toBeVisible();

        // Close modal
        await page.click('button:has-text("Cancel")');
        await page.waitForTimeout(500);

        // 5. VERIFY WAIVE DEMAND MODAL
        console.log('Verifying Waive Demand Modal...');
        const waiveBtn = page.locator('button[title="Waive Demand"]').first();
        await expect(waiveBtn).toBeVisible();
        await waiveBtn.click();

        await expect(page.locator('h3:has-text("Waive Demand")')).toBeVisible();
        await expect(page.locator('textarea[placeholder*="Reply accepted"]')).toBeVisible();

        // Close modal
        await page.click('button:has-text("Cancel")');
        await page.waitForTimeout(500);

        // 6. VERIFY BALANCE SUMMARY CARD
        console.log('Verifying Balance Summary...');
        const balanceText = page.locator('text=Balance Summary').first();
        await expect(balanceText).toBeVisible();
        await expect(page.locator('text=Total Demand')).toBeVisible();

        console.log('Workflow Test Completed Successfully.');
    });
});
