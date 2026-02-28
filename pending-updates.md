# Pending Update Suggestions

This file tracks the pending architectural and UX improvements that are yet to be implemented.

### 1. UX & Capabilities
- [ ] **Discussion Attachments:** Add native generic file upload handling for specific discussion logs in the new Client Discussion tab.

### 2. Security & Architecture Improvements (from `update-security-fix` workflow)
- [ ] **Electron Security Hardening (P0):** Disable `nodeIntegration` and implement a secure `contextBridge` via a `preload.js` script to protect against XSS/RCE vulnerabilities in the desktop app.
- [ ] **LAN Sync Pre-requisite:** Add an `updatedAt` timestamp to all core entities (`Notice`, `Taxpayer`, `PaymentLog`, `ReconciliationRecord`) and hook it into Dexie's `.put()` operations to allow delta synchronization.
- [ ] **Performance / Code Splitting:** Wrap all authenticated pages in `App.tsx` with `React.lazy()` to reduce the initial load bundle size.
- [ ] **Resilience:** Implement a per-route `<ErrorBoundary>` with a reusable fallback UI so a single widget failure doesn't crash the whole app.
- [ ] **State Management:** Migrate table filter states (e.g., in `NoticeList.tsx`) from local memory to URL `searchParams` so filters survive page reloads.
- [ ] **File Structure Modularization:** Break down the monolithic `types.ts` into domain-specific modules (e.g., `types/auth.ts`, `types/notice.ts`), and split `db.ts` into a `db/` directory.
- [ ] **Dependency Cleanup:** Remove the redundant and unmaintained `xlsx` package explicitly, standardizing on the active `xlsx-js-style` dependency.
- [ ] **Automated Tests:** Update existing Playwright logic to handle the new hashed DB credentials for login testing.
