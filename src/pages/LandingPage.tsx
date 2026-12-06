import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Package,
  ShoppingCart,
  Warehouse,
  BarChart3,
  CheckCircle2,
  ShieldCheck,
  ReceiptIndianRupee,
  Truck,
} from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { useAuth } from '@/src/hooks/useAuth';

export default function LandingPage() {
  const { session } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B]">
      {/* Top Bar: strict 3-zone layout */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#64748B]">
            <a href="#features" className="hover:text-[#14213D] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#previews" className="hover:text-[#14213D] transition-colors whitespace-nowrap shrink-0">
              Modules
            </a>
            <a href="#benefits" className="hover:text-[#14213D] transition-colors whitespace-nowrap shrink-0">
              Benefits
            </a>
            <Link to="/setup-guide" className="hover:text-[#14213D] transition-colors whitespace-nowrap shrink-0">
              Setup Guide
            </Link>
            <Link to="/login" className="hover:text-[#14213D] transition-colors whitespace-nowrap shrink-0">
              Login
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={session ? '/dashboard' : '/register'}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
            >
              <span>{session ? 'Open Dashboard' : 'Register Free'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#2563EB] tracking-wide mb-3">
              STOCKIFY · Digital Inventory &amp; Sales Management System
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#14213D] tracking-tight leading-[1.12] [text-wrap:balance]">
              Manage Your Business Smarter with Stockify
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#64748B] leading-relaxed max-w-xl">
              A complete digital solution to manage inventory, sales, purchases, customers and
              business performance in one place.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to={session ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-lg bg-[#14213D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E2F56] transition-colors whitespace-nowrap"
              >
                <span>{session ? 'Go to Dashboard' : 'Create Business Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-[#14213D] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Login to Workspace
              </Link>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-3 gap-4 text-left">
              <div>
                <p className="font-mono text-lg font-semibold text-[#14213D] tabular-nums">₹ INR</p>
                <p className="text-xs text-[#64748B] mt-0.5">GST &amp; Indian Rupee ready</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-[#14213D] tabular-nums">Firestore</p>
                <p className="text-xs text-[#64748B] mt-0.5">Atomic stock transactions</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-[#14213D] tabular-nums">Rules Secured</p>
                <p className="text-xs text-[#64748B] mt-0.5">Multi-tenant Firebase auth</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-xl border border-slate-200 overflow-hidden bg-[#F8FAFC]">
              <img
                src="/src/assets/images/hero_inventory_workspace_1796538244000.jpg"
                alt="Stockify wholesale showroom and live inventory workspace"
                referrerPolicy="no-referrer"
                className="w-full h-full min-h-[300px] lg:h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14213D] tracking-tight">
            Built to replace manual registers and fragile spreadsheets
          </h2>
          <p className="mt-3 text-[#64748B] text-base">
            Every sale, purchase order, stock adjustment, and payment updates your Cloud Firestore
            ledger atomically so stock quantities and financial balances stay accurate.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: Package,
              title: 'Product & SKU Catalog',
              desc: 'Track SKUs, barcodes, purchase and selling prices, minimum thresholds, and product images stored in Firebase Storage.',
            },
            {
              icon: Warehouse,
              title: 'Zero-Negative Inventory',
              desc: 'Atomic Firestore transactions prevent overselling, log every stock movement, and alert you before items run out.',
            },
            {
              icon: ReceiptIndianRupee,
              title: 'GST Invoices & Sales',
              desc: 'Create drafts or confirmed invoices with multi-item billing, discounts, taxes, UPI/Cash/Bank receipts, and PDF downloads.',
            },
            {
              icon: Truck,
              title: 'Purchases & Suppliers',
              desc: 'Issue supplier purchase orders, receive stock into inventory only upon delivery, and track supplier payables.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="w-10 h-10 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-semibold text-[#14213D]">{feat.title}</h3>
                <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Module Previews */}
      <section id="previews" className="bg-white border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-[#2563EB] mb-2">01. Product &amp; Inventory Control</p>
              <h3 className="font-display text-2xl font-bold text-[#14213D]">
                Real-time stock valuation &amp; movement history
              </h3>
              <p className="mt-3 text-sm text-[#64748B] leading-relaxed">
                Monitor available units, low-stock warnings, and out-of-stock SKUs across categories.
                Every Stock In, Stock Out, Sale, and Return writes an immutable audit entry.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[#1E293B]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>Unique SKU enforcement per business</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>Automatic low-stock &amp; out-of-stock notifications</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>Firebase Storage image uploads with validation</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-[#F8FAFC]">
                <img
                  src="/src/assets/images/product_electronics_desk_1796538245600.jpg"
                  alt="Product catalog photography preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-56 object-cover"
                />
                <div className="p-4 bg-white border-t border-slate-200">
                  <p className="text-xs text-[#64748B]">Electronics · SKU-LAP-101</p>
                  <p className="font-display text-sm font-semibold text-[#14213D] mt-0.5">
                    ProBook 14 Business Laptop
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="font-mono font-semibold text-[#14213D]">₹54,990.00</span>
                    <span className="text-[#16A34A] font-medium">15 in stock</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#64748B]">Sales &amp; Profit Preview</span>
                    <BarChart3 className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <p className="font-mono text-2xl font-bold text-[#14213D] mt-3 tabular-nums">
                    ₹3,01,976.16
                  </p>
                  <p className="text-xs text-[#16A34A] mt-1">Confirmed Revenue · COGS Tracked</p>
                </div>

                <div className="mt-6 space-y-3 border-t border-slate-200 pt-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">INV-2026-001 · Aarav Retail</span>
                    <span className="font-mono font-medium text-[#14213D] tabular-nums">₹1,92,304.60</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">INV-2026-002 · Priya Nair</span>
                    <span className="font-mono font-medium text-[#14213D] tabular-nums">₹67,238.76</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Gross Margin (Net - COGS)</span>
                    <span className="font-mono font-semibold text-[#16A34A] tabular-nums">22.4%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Second Preview Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-6">
              <div className="flex items-center gap-2.5 text-[#14213D] mb-2">
                <ShoppingCart className="w-5 h-5 text-[#2563EB]" />
                <h4 className="font-display text-lg font-semibold">Sales &amp; Printable PDF Invoices</h4>
              </div>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Draft quotes without deducting stock, confirm sales with atomic inventory validation,
                accept split UPI/Cash/Bank payments, and print or download GST-ready invoices.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-6">
              <div className="flex items-center gap-2.5 text-[#14213D] mb-2">
                <ShieldCheck className="w-5 h-5 text-[#2563EB]" />
                <h4 className="font-display text-lg font-semibold">15 Financial &amp; Inventory Reports</h4>
              </div>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Daily, weekly, monthly, yearly, customer, supplier, payment, and Gross Profit
                reports calculated from Cost of Goods Sold—with instant PDF and CSV/Excel exports.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits & CTA */}
      <section id="benefits" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="rounded-2xl bg-[#14213D] text-white p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Ready to digitize your inventory and sales?
            </h2>
            <p className="mt-3 text-slate-300 text-sm sm:text-base">
              Manage Stock. Track Sales. Grow Smarter. Deploy on Vercel with Firebase Firestore in
              minutes using our built-in setup guide.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
            >
              Get Started Now
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/setup-guide"
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Firebase &amp; Vercel Guide
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#64748B]">
          <div className="flex items-center gap-3">
            <BrandLogo />
            <span className="hidden sm:inline">·</span>
            <span>Manage Stock. Track Sales. Grow Smarter.</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/setup-guide" className="hover:text-[#14213D]">
              Deployment Guide
            </Link>
            <Link to="/login" className="hover:text-[#14213D]">
              Login
            </Link>
            <Link to="/register" className="hover:text-[#14213D]">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
