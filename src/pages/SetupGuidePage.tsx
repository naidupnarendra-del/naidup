import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  Cloud,
  BookOpen,
  Terminal,
  ArrowRight,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { getFirebaseProjectInfo } from '@/src/services/firebase';
import { useAuth } from '@/src/hooks/useAuth';

export default function SetupGuidePage() {
  const { user, business } = useAuth();
  const firebaseInfo = getFirebaseProjectInfo();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B]">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to={user && business ? '/dashboard' : '/login'}
              className="text-sm font-medium text-[#64748B] hover:text-[#14213D]"
            >
              {user && business ? 'Back to Dashboard' : 'Login'}
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              {user && !business ? 'Complete Setup' : 'Get Started'}
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Overview Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-white rounded-xl border border-slate-200 p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-[#2563EB] mb-1">Cloud Architecture &amp; Operations Manual</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#14213D]">
              Firebase Setup, Vercel Deployment &amp; Stockify User Guide
            </h1>
            <p className="mt-2 text-sm text-[#64748B] max-w-2xl">
              Follow these steps to verify your Firebase project (Cloud Firestore, Google Auth, and
              Storage), deploy the frontend on Vercel, and operate Stockify for real-time inventory,
              billing, and financial reporting.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-4 py-3 shrink-0 min-w-[260px]">
            <p className="text-xs font-medium text-[#64748B]">Firebase Backend Status</p>
            <p className="mt-1 text-sm font-semibold flex items-center gap-1.5 text-[#16A34A]">
              <CheckCircle2 className="w-4 h-4" />
              Connected &amp; Provisioned
            </p>
            <div className="mt-1.5 space-y-0.5 text-[11px] font-mono text-[#64748B]">
              <p className="truncate">Project: {firebaseInfo.projectId}</p>
              <p className="truncate">DB: {firebaseInfo.databaseId}</p>
            </div>
          </div>
        </div>

        {/* Part 1: Firebase Backend Setup */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#14213D]">
                Part 1: Firebase Database, Authentication &amp; Storage Setup
              </h2>
              <p className="text-xs text-[#64748B]">
                Cloud Firestore transactions + Google Sign-In + Firebase Storage + Hardened Security Rules
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg p-4 font-mono">
            <div>
              <span className="text-[#64748B]">Project ID:</span>{' '}
              <span className="text-[#14213D] font-semibold">{firebaseInfo.projectId}</span>
            </div>
            <div>
              <span className="text-[#64748B]">Firestore Database ID:</span>{' '}
              <span className="text-[#14213D] font-semibold">{firebaseInfo.databaseId}</span>
            </div>
            <div>
              <span className="text-[#64748B]">Auth Domain:</span>{' '}
              <span className="text-[#14213D] font-semibold">{firebaseInfo.authDomain}</span>
            </div>
            <div>
              <span className="text-[#64748B]">Storage Bucket:</span>{' '}
              <span className="text-[#14213D] font-semibold">{firebaseInfo.storageBucket}</span>
            </div>
          </div>

          <ol className="space-y-3 text-sm text-[#1E293B] list-decimal pl-5">
            <li>
              <strong>Firebase Configuration File:</strong> Client configuration is loaded directly from{' '}
              <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">firebase-applet-config.json</code>{' '}
              and initialized in{' '}
              <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">src/services/firebase.ts</code>{' '}
              against the named Firestore database instance and default Storage bucket.
            </li>
            <li>
              <strong>Authentication Providers (Email/Password &amp; Google):</strong> In{' '}
              <strong>Firebase Console &rarr; Authentication &rarr; Sign-in method</strong>, both{' '}
              <strong>Email/Password</strong> and <strong>Google</strong> are supported. Email/Password
              registrations automatically receive a Firebase verification email before accessing the
              workspace, matching the verified-email gate in Firestore rules.
            </li>
            <li>
              <strong>Firestore Security Rules:</strong> Strict owner-scoped rules live in{' '}
              <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">firestore.rules</code>{' '}
              (enforcing verified emails, server timestamps, strict field allowlists, and append-only audit/movement logs).
            </li>
            <li>
              <strong>Firebase Storage Production Rules (<code className="font-mono text-xs">storage.rules</code>):</strong>{' '}
              Because Firebase Storage buckets created in <strong>Production mode</strong> deny all reads/writes by default,
              publish the rules below in <strong>Firebase Console &rarr; Storage &rarr; Rules</strong> to enable product
              photos, business logos, and owner avatars under <code className="font-mono text-xs">users/&#123;uid&#125;/...</code>:
            </li>
          </ol>

          <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#14213D]">storage.rules (Copy &amp; Publish in Firebase Console)</span>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    'storage-rules',
                    `rules_version = '2';\nservice firebase.storage {\n  match /b/{bucket}/o {\n    match /{allPaths=**} {\n      allow read, write: if false;\n    }\n    match /users/{userId}/{folder}/{businessId}/{fileName} {\n      allow read: if request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId;\n      allow write: if request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId && folder in ['product-images', 'business-logos', 'avatars', 'documents'] && (request.resource == null || ((folder in ['product-images', 'business-logos', 'avatars'] && request.resource.size <= 5 * 1024 * 1024 && request.resource.contentType in ['image/jpeg', 'image/png', 'image/webp']) || (folder == 'documents' && request.resource.size <= 10 * 1024 * 1024 && request.resource.contentType in ['application/pdf', 'image/jpeg', 'image/png'])));\n    }\n  }\n}`
                  )
                }
                className="text-xs text-[#2563EB] flex items-center gap-1"
              >
                {copiedId === 'storage-rules' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy Rules
              </button>
            </div>
            <pre className="text-[11px] font-mono text-[#1E293B] overflow-x-auto leading-relaxed">
{`rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} {
      allow read, write: if false;
    }
    match /users/{userId}/{folder}/{businessId}/{fileName} {
      allow read: if request.auth != null
                   && request.auth.token.email_verified == true
                   && request.auth.uid == userId;
      allow write: if request.auth != null
                   && request.auth.token.email_verified == true
                   && request.auth.uid == userId
                   && folder in ['product-images', 'business-logos', 'avatars', 'documents']
                   && (
                     request.resource == null || (
                       (folder in ['product-images', 'business-logos', 'avatars'] &&
                        request.resource.size <= 5 * 1024 * 1024 &&
                        request.resource.contentType in ['image/jpeg', 'image/png', 'image/webp']) ||
                       (folder == 'documents' &&
                        request.resource.size <= 10 * 1024 * 1024 &&
                        request.resource.contentType in ['application/pdf', 'image/jpeg', 'image/png'])
                     )
                   );
    }
  }
}`}
            </pre>
          </div>
        </section>

        {/* Part 2: Local Environment & Vercel Deployment */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#14213D]">
                Part 2: Local Environment &amp; Deploying to Vercel
              </h2>
              <p className="text-xs text-[#64748B]">
                Seamless cloud hosting with Vite + SPA routing via vercel.json + Firebase Authorized Domains
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#14213D] flex items-center gap-1.5">
                  <Terminal className="w-4 h-4 text-[#2563EB]" />
                  Local Development Setup
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyText('local', 'npm install\nnpm run lint\nnpm run build\nnpm run dev')
                  }
                  className="text-xs text-[#2563EB] flex items-center gap-1"
                >
                  {copiedId === 'local' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy
                </button>
              </div>
              <pre className="text-xs font-mono text-[#1E293B] overflow-x-auto leading-relaxed">
{`# Ensure firebase-applet-config.json is present
npm install
npm run lint
npm run build
npm run dev   # Runs on http://localhost:3000`}
              </pre>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
              <span className="text-xs font-semibold text-[#14213D] flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-[#2563EB]" />
                Vercel Production Deployment
              </span>
              <ol className="text-xs text-[#1E293B] space-y-1.5 list-decimal pl-4 leading-relaxed">
                <li>Push this repository to GitHub, GitLab, or Bitbucket.</li>
                <li>
                  In Vercel, click <strong>Add New &rarr; Project</strong> and import your repository.
                </li>
                <li>
                  Set Framework Preset to <strong>Vite</strong>, Build Command{' '}
                  <code className="font-mono">npm run build</code>, and Output Directory{' '}
                  <code className="font-mono">dist</code>.
                </li>
                <li>
                  Click <strong>Deploy</strong>. The included{' '}
                  <code className="font-mono">vercel.json</code> rewrites all client routes to{' '}
                  <code className="font-mono">/index.html</code>.
                </li>
                <li>
                  <strong>Critical Step:</strong> Copy your deployed Vercel domain (e.g.{' '}
                  <code className="font-mono">stockify-app.vercel.app</code>) and add it under{' '}
                  <strong>Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains</strong>{' '}
                  so Google Sign-In works in production.
                </li>
              </ol>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3 text-xs text-[#1E293B]">
            <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#14213D]">Zero Secret Keys in Frontend Env</p>
              <p className="mt-0.5 text-[#64748B]">
                Because Stockify uses Firebase Client SDK + Cloud Firestore Security Rules, no private
                database secrets or service-role keys are ever exposed in browser bundles or Vercel
                environment variables.
              </p>
            </div>
          </div>
        </section>

        {/* Part 3: Step-by-Step Stockify Application Guide */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#14213D]">
                Part 3: How to Use Stockify Step by Step
              </h2>
              <p className="text-xs text-[#64748B]">
                End-to-end daily workflow for real-time inventory accuracy and financial tracking
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            {[
              {
                step: '01. Sign In & Create Business',
                body: 'Sign in with Google on /login and complete your Business Setup on /register. Update your GSTIN, business address, logo, and default tax rate anytime in Settings.',
              },
              {
                step: '02. Categories, Suppliers & Products',
                body: 'Organize product categories, add suppliers, and register SKUs with purchase price, selling price, opening stock, and minimum stock alert thresholds.',
              },
              {
                step: '03. Receive Stock via Purchases',
                body: 'Create Purchase Orders for restocking. Draft and Ordered POs do not inflate inventory until you click Receive Stock, which atomically increments quantities.',
              },
              {
                step: '04. Create Invoices & Confirm Sales',
                body: 'Build multi-item invoices with discounts and GST. Saving as Draft leaves stock untouched; Confirming atomically deducts stock and blocks negative balances.',
              },
              {
                step: '05. Collect Dues & Pay Suppliers',
                body: 'Settle unpaid or partially paid invoices and supplier bills in Payments. Built-in transaction guards prevent accidental overpayment unless marked as advance.',
              },
              {
                step: '06. Monitor Alerts & Export Reports',
                body: 'Use Notifications to scan low/out-of-stock SKUs in real time, review Dashboard KPIs, and export all 15 financial & inventory reports to PDF or CSV.',
              },
            ].map((item) => (
              <div key={item.step} className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4">
                <h3 className="font-display text-sm font-semibold text-[#14213D]">{item.step}</h3>
                <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="pt-2 flex justify-end">
            <Link
              to={user && business ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14213D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2F56]"
            >
              {user && business ? 'Open Dashboard' : 'Proceed to Sign In'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
