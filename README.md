# STOCKIFY — Digital Inventory and Sales Management System

**Manage Stock. Track Sales. Grow Smarter.**

STOCKIFY is a production-grade cloud inventory, billing, purchase order, customer/supplier ledger, and financial reporting web application built with **React, TypeScript, Vite, Tailwind CSS v4**, and backed entirely by **Firebase (Cloud Firestore, Firebase Authentication with Google Sign-In, and Firebase Storage)**.

---

## 1. Environment & Firebase Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Firebase Configuration (`firebase-applet-config.json`):**
   Client SDK initialization is already configured in `src/services/firebase.ts` reading from `firebase-applet-config.json` (`projectId`, `firestoreDatabaseId`, `authDomain`, `storageBucket`).
3. **Firebase Authentication:**
   In **Firebase Console → Authentication → Sign-in method**, both **Email/Password** and **Google** providers are supported. New Email/Password users receive a verification link before accessing Firestore.
4. **Firestore & Storage Security Rules (`firestore.rules` & `storage.rules`):**
   - `firestore.rules` enforces verified emails, server timestamps, strict schemas, and append-only audit/movement logs.
   - `storage.rules` restricts file uploads (product images, business logos, owner avatars) to `users/{userId}/{folder}/{businessId}/{fileName}` with verified owner checks, 5 MB image limits, and strict JPG/PNG/WebP MIME allowlists. Publish `storage.rules` in **Firebase Console → Storage → Rules** (required for Storage buckets created in production mode).
5. **Run locally:**
   ```bash
   npm run dev
   ```
   Opens at `http://localhost:3000`.

---

## 2. Deploying to Vercel

1. Push your codebase to GitHub, GitLab, or Bitbucket.
2. Open **Vercel → Add New → Project** and import your repository.
3. Verify build settings:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Click **Deploy**. The included `vercel.json` handles all SPA routes (`/dashboard`, `/sales`, `/reports`, etc.).
5. **Add Authorized Domain in Firebase (Required for Google Sign-In):**
   - Copy your deployed Vercel URL (e.g., `your-app.vercel.app`).
   - Go to **Firebase Console → Authentication → Settings → Authorized domains** and add your Vercel domain.

---

## 3. Step-by-Step Application Guide

1. **Sign In & Business Onboarding (`/login` → `/register`):**
   Sign in with Google and enter your owner name and business name to initialize your private workspace and default settings.
2. **Configure Business & Preferences (`/settings`):**
   Add your business GSTIN, address, phone, business logo, invoice/PO prefixes (`INV`, `PO`), default GST%, and minimum stock thresholds. Optionally click **Load Sample Indian Dataset** to populate 15 sample SKUs, categories, suppliers, customers, invoices, and alerts.
3. **Catalog & Partners (`/categories`, `/suppliers`, `/products`, `/customers`):**
   Set up categories and suppliers first, then add products with SKU, purchase price, selling price, opening stock, and minimum stock alert threshold.
4. **Receive Stock via Purchases (`/purchases`):**
   Create Purchase Orders (`draft` or `ordered`). Click **Receive Stock** when goods arrive to atomically increment inventory and log stock movements.
5. **Sales Invoicing (`/sales`):**
   Create multi-item sales invoices with GST and discounts. Saving as `draft` leaves stock untouched; clicking **Confirm Sale** runs an atomic Firestore transaction that deducts stock and prevents negative balances. Export tax invoices to PDF anytime.
6. **Payments & Inventory Adjustments (`/payments`, `/inventory`):**
   Record customer receipts or supplier payouts (automatically capped at outstanding dues unless marked as advance) and log manual stock adjustments (`Stock In`, `Stock Out`, `Correction`) with required reasons.
7. **Real-Time Alerts & 15 Financial Reports (`/notifications`, `/reports`):**
   Scan low/out-of-stock SKUs in **Notifications**, monitor live KPIs on **Dashboard**, and export any of the **15 reports** (including Net Sales Revenue − COGS Gross Profit) to **PDF** or **CSV**.
