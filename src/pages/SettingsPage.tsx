import { useEffect, useState } from 'react';
import {
  Building2,
  FileText,
  User,
  Database,
  Upload,
  Save,
  LogOut,
  CheckCircle2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import { deleteBusinessFileByUrl, uploadBusinessFile } from '@/src/services/storage';
import {
  loadDemoDataForBusiness,
  updateBusinessProfile,
  updateBusinessSettings,
  updateUserProfile,
} from '@/src/services/settings';
import { extractErrorMessage } from '@/src/services/firebase';

export default function SettingsPage() {
  const { business, settings, profile, user, role, refreshWorkspace, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Business Profile state
  const [bizName, setBizName] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizPhone, setBizPhone] = useState('');
  const [bizGstin, setBizGstin] = useState('');
  const [bizAddress, setBizAddress] = useState('');
  const [bizCity, setBizCity] = useState('');
  const [bizState, setBizState] = useState('');
  const [bizPostal, setBizPostal] = useState('');
  const [bizCurrency, setBizCurrency] = useState('INR');
  const [savingBiz, setSavingBiz] = useState(false);
  const [logoProgress, setLogoProgress] = useState<number | null>(null);
  const [avatarProgress, setAvatarProgress] = useState<number | null>(null);

  // Invoice & Inventory Settings state
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [poPrefix, setPoPrefix] = useState('PO');
  const [defaultTaxRate, setDefaultTaxRate] = useState(18);
  const [defaultMinStock, setDefaultMinStock] = useState(5);
  const [enableLowStockAlerts, setEnableLowStockAlerts] = useState(true);
  const [compactProductTable, setCompactProductTable] = useState(false);
  const [invoiceFooter, setInvoiceFooter] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Owner Profile state
  const [fullName, setFullName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Demo seeding state
  const [seedingDemo, setSeedingDemo] = useState(false);

  useEffect(() => {
    if (business) {
      setBizName(business.name);
      setBizEmail(business.email ?? '');
      setBizPhone(business.phone ?? '');
      setBizGstin(business.gstin ?? '');
      setBizAddress(business.address ?? '');
      setBizCity(business.city ?? '');
      setBizState(business.state ?? '');
      setBizPostal(business.postal_code ?? '');
      setBizCurrency(business.currency || 'INR');
    }
  }, [business]);

  useEffect(() => {
    if (settings) {
      setInvoicePrefix(settings.invoice_prefix);
      setPoPrefix(settings.po_prefix);
      setDefaultTaxRate(settings.default_tax_rate);
      setDefaultMinStock(settings.default_min_stock);
      setEnableLowStockAlerts(settings.enable_low_stock_alerts);
      setCompactProductTable(settings.compact_product_table);
      setInvoiceFooter(settings.invoice_footer ?? '');
    }
  }, [settings]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name);
      setUserPhone(profile.phone ?? '');
    }
  }, [profile]);

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id) return;
    if (!bizName.trim()) {
      showToast('error', 'Business name cannot be empty.');
      return;
    }
    setSavingBiz(true);
    try {
      await updateBusinessProfile(business.id, {
        name: bizName,
        email: bizEmail || null,
        phone: bizPhone || null,
        gstin: bizGstin || null,
        address: bizAddress || null,
        city: bizCity || null,
        state: bizState || null,
        postal_code: bizPostal || null,
        currency: bizCurrency || 'INR',
      });
      await refreshWorkspace();
      showToast('success', 'Business profile updated.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to update business profile.'));
    } finally {
      setSavingBiz(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !business?.id) return;
    setLogoProgress(0);
    try {
      const url = await uploadBusinessFile({
        bucket: 'business-logos',
        businessId: business.id,
        file,
        previousUrl: business.logo_url,
        onProgress: (pct) => setLogoProgress(pct),
      });
      await updateBusinessProfile(business.id, { logo_url: url });
      await refreshWorkspace();
      showToast('success', 'Business logo uploaded to Firebase Storage.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to upload business logo.'));
    } finally {
      setLogoProgress(null);
    }
  };

  const handleRemoveLogo = async () => {
    if (!business?.id || !business.logo_url) return;
    const oldUrl = business.logo_url;
    try {
      await updateBusinessProfile(business.id, { logo_url: null });
      await deleteBusinessFileByUrl(oldUrl);
      await refreshWorkspace();
      showToast('success', 'Business logo removed.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to remove business logo.'));
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?.id) return;
    setSavingSettings(true);
    try {
      await updateBusinessSettings(business.id, {
        invoice_prefix: invoicePrefix || 'INV',
        po_prefix: poPrefix || 'PO',
        default_tax_rate: Number(defaultTaxRate),
        default_min_stock: Number(defaultMinStock),
        enable_low_stock_alerts: enableLowStockAlerts,
        compact_product_table: compactProductTable,
        default_currency: bizCurrency || 'INR',
        invoice_footer: invoiceFooter,
      });
      await refreshWorkspace();
      showToast('success', 'Invoice and inventory preferences saved.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to save preferences.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveUserProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    if (!fullName.trim()) {
      showToast('error', 'Full name is required.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateUserProfile(user.uid, {
        full_name: fullName,
        phone: userPhone || null,
      });
      await refreshWorkspace();
      showToast('success', 'Account profile updated.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to update account profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !business?.id || !user?.uid) return;
    setAvatarProgress(0);
    try {
      const url = await uploadBusinessFile({
        bucket: 'avatars',
        businessId: business.id,
        file,
        previousUrl: profile?.avatar_url,
        onProgress: (pct) => setAvatarProgress(pct),
      });
      await updateUserProfile(user.uid, { avatar_url: url });
      await refreshWorkspace();
      showToast('success', 'Profile photo uploaded to Firebase Storage.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to upload profile photo.'));
    } finally {
      setAvatarProgress(null);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.uid || !profile?.avatar_url) return;
    const oldUrl = profile.avatar_url;
    try {
      await updateUserProfile(user.uid, { avatar_url: null });
      await deleteBusinessFileByUrl(oldUrl);
      await refreshWorkspace();
      showToast('success', 'Profile photo removed.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to remove profile photo.'));
    }
  };

  const handleSeedDemo = async () => {
    if (!business?.id) return;
    setSeedingDemo(true);
    try {
      await loadDemoDataForBusiness(business.id);
      await refreshWorkspace();
      showToast('success', 'Sample Indian business inventory, sales & purchases loaded.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to load sample data.'));
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#14213D]">Business &amp; Account Settings</h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Manage company details, GSTIN, invoice numbering, stock thresholds, and owner profile
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Business Profile + Invoice Preferences */}
        <div className="lg:col-span-8 space-y-6">
          {/* Business Profile */}
          <form
            onSubmit={handleSaveBusiness}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-[#14213D]">Business Profile</h2>
                  <p className="text-xs text-[#64748B]">Shown on PDF tax invoices and exported reports</p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#14213D] cursor-pointer hover:bg-slate-100">
                <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                {logoProgress !== null ? `Uploading ${logoProgress}%...` : 'Upload Logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  disabled={logoProgress !== null}
                  className="hidden"
                />
              </label>
            </div>

            {business?.logo_url && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={business.logo_url}
                    alt={business.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-lg object-contain bg-white border border-slate-200 p-1 shrink-0"
                  />
                  <div className="text-xs min-w-0">
                    <p className="font-medium text-[#14213D]">Active Business Logo</p>
                    <p className="text-[#64748B]">Stored in Firebase Storage (JPG/PNG/WebP, max 5MB).</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveLogo()}
                  className="text-xs font-medium text-[#DC2626] hover:underline shrink-0"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Business Name *</label>
                <input
                  type="text"
                  required
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Business Email</label>
                <input
                  type="email"
                  value={bizEmail}
                  onChange={(e) => setBizEmail(e.target.value)}
                  placeholder="billing@yourstore.in"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Business Phone</label>
                <input
                  type="text"
                  value={bizPhone}
                  onChange={(e) => setBizPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">GSTIN</label>
                <input
                  type="text"
                  value={bizGstin}
                  onChange={(e) => setBizGstin(e.target.value.toUpperCase())}
                  placeholder="27AABCS1429B1Z5"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Currency Code</label>
                <input
                  type="text"
                  value={bizCurrency}
                  onChange={(e) => setBizCurrency(e.target.value.toUpperCase())}
                  maxLength={8}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Street Address</label>
                <input
                  type="text"
                  value={bizAddress}
                  onChange={(e) => setBizAddress(e.target.value)}
                  placeholder="Shop 14, MG Road Commercial Complex"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">City</label>
                <input
                  type="text"
                  value={bizCity}
                  onChange={(e) => setBizCity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">State</label>
                  <input
                    type="text"
                    value={bizState}
                    onChange={(e) => setBizState(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B] mb-1">PIN Code</label>
                  <input
                    type="text"
                    value={bizPostal}
                    onChange={(e) => setBizPostal(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingBiz}
                className="inline-flex items-center gap-2 rounded-lg bg-[#14213D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2F56] disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {savingBiz ? 'Saving...' : 'Save Business Profile'}
              </button>
            </div>
          </form>

          {/* Invoice & Inventory Preferences */}
          <form
            onSubmit={handleSaveSettings}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <div className="w-8 h-8 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#14213D]">
                  Invoice &amp; Inventory Preferences
                </h2>
                <p className="text-xs text-[#64748B]">Document prefixes, default GST%, and low-stock rules</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Invoice Prefix</label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Purchase Order Prefix</label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={poPrefix}
                  onChange={(e) => setPoPrefix(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Default GST / Tax (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={defaultTaxRate}
                  onChange={(e) => setDefaultTaxRate(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B] mb-1">
                  Default Minimum Stock Level
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={defaultMinStock}
                  onChange={(e) => setDefaultMinStock(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1E293B] mb-1">Invoice Footer Note</label>
                <input
                  type="text"
                  maxLength={300}
                  value={invoiceFooter}
                  onChange={(e) => setInvoiceFooter(e.target.value)}
                  placeholder="Thank you for your business. Powered by STOCKIFY."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2.5 text-sm text-[#1E293B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableLowStockAlerts}
                  onChange={(e) => setEnableLowStockAlerts(e.target.checked)}
                  className="rounded border-slate-300 text-[#2563EB]"
                />
                <span>Enable automatic low-stock and out-of-stock alerts</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm text-[#1E293B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={compactProductTable}
                  onChange={(e) => setCompactProductTable(e.target.checked)}
                  className="rounded border-slate-300 text-[#2563EB]"
                />
                <span>Use compact row spacing in Product Catalog</span>
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {savingSettings ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Account Profile + Sample Data */}
        <div className="lg:col-span-4 space-y-6">
          {/* Owner Profile */}
          <form
            onSubmit={handleSaveUserProfile}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#14213D] flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#14213D]">Owner Account</h2>
                <p className="text-xs text-[#64748B]">Role: {role ?? 'owner'}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <img
                src={profile?.avatar_url || '/src/assets/images/avatar_business_owner_1796538244757.jpg'}
                alt={profile?.full_name ?? 'Owner'}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-slate-200"
              />
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#14213D] cursor-pointer hover:bg-slate-100">
                <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                {avatarProgress !== null ? `Uploading ${avatarProgress}%...` : 'Change Photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarUpload}
                  disabled={avatarProgress !== null}
                  className="hidden"
                />
              </label>
              {profile?.avatar_url && (
                <button
                  type="button"
                  onClick={() => void handleRemoveAvatar()}
                  className="text-xs font-medium text-[#DC2626] hover:underline"
                >
                  Remove
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1">Phone Number</label>
              <input
                type="text"
                value={userPhone}
                onChange={(e) => setUserPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 p-3 text-xs">
              <p className="text-[#64748B]">Verified Google Email</p>
              <p className="font-medium text-[#14213D] mt-0.5 flex items-center gap-1.5 break-all">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                {profile?.email ?? user?.email}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14213D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2F56] disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingProfile ? 'Saving...' : 'Update Profile'}
              </button>
            </div>
          </form>

          {/* Optional Sample Indian Business Data */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#14213D]">Sample Demo Data</h2>
                <p className="text-xs text-[#64748B]">Optional Indian catalog &amp; ledger starter</p>
              </div>
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Load 15 realistic Indian SKUs, 5 categories, 4 suppliers, 5 customers, 3 confirmed
              invoices, 2 received POs, and stock alerts (tagged <code className="font-mono">isDemo</code>).
              Can be loaded once per business.
            </p>
            <button
              type="button"
              onClick={handleSeedDemo}
              disabled={seedingDemo}
              className="w-full rounded-lg border border-[#2563EB] px-4 py-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-50 disabled:opacity-60"
            >
              {seedingDemo ? 'Loading Sample Dataset...' : 'Load Sample Indian Dataset'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
