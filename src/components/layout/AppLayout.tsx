import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Warehouse,
  ShoppingCart,
  Truck,
  Users,
  Building2,
  CreditCard,
  BarChart3,
  Bell,
  Settings,
  LogOut,
  Search,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  BookOpen,
} from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { useAuth } from '@/src/hooks/useAuth';
import { formatDateDDMMYYYY, formatINR } from '@/src/utils/formatters';
import { auth, db } from '@/src/services/firebase';

interface SearchResult {
  id: string;
  label: string;
  sublabel: string;
  route: string;
  category: 'Product' | 'Customer' | 'Invoice';
}

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Products', to: '/products', icon: Package },
  { label: 'Categories', to: '/categories', icon: FolderTree },
  { label: 'Inventory', to: '/inventory', icon: Warehouse },
  { label: 'Sales', to: '/sales', icon: ShoppingCart },
  { label: 'Purchases', to: '/purchases', icon: Truck },
  { label: 'Customers', to: '/customers', icon: Users },
  { label: 'Suppliers', to: '/suppliers', icon: Building2 },
  { label: 'Payments', to: '/payments', icon: CreditCard },
  { label: 'Reports & Analytics', to: '/reports', icon: BarChart3 },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Settings', to: '/settings', icon: Settings },
];

export function AppLayout() {
  const { profile, business, unreadNotifications, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const qLower = searchQuery.trim().toLowerCase();
    const uid = auth.currentUser?.uid;
    if (!qLower || !business?.id || !uid) {
      setSearchResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const [prodSnap, custSnap, saleSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, `businesses/${business.id}/products`),
              where('ownerId', '==', uid),
              limit(60)
            )
          ),
          getDocs(
            query(
              collection(db, `businesses/${business.id}/customers`),
              where('ownerId', '==', uid),
              limit(60)
            )
          ),
          getDocs(
            query(
              collection(db, `businesses/${business.id}/sales`),
              where('ownerId', '==', uid),
              limit(60)
            )
          ),
        ]);

        if (cancelled) return;

        const matchedProds: SearchResult[] = prodSnap.docs
          .filter((d) => {
            const x = d.data();
            return `${x.name} ${x.sku}`.toLowerCase().includes(qLower);
          })
          .slice(0, 4)
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              label: String(x.name),
              sublabel: `${x.sku} · ${formatINR(Number(x.sellingPrice ?? 0))}`,
              route: '/products',
              category: 'Product',
            };
          });

        const matchedCusts: SearchResult[] = custSnap.docs
          .filter((d) => {
            const x = d.data();
            return `${x.fullName} ${x.phone}`.toLowerCase().includes(qLower);
          })
          .slice(0, 3)
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              label: String(x.fullName),
              sublabel: String(x.phone),
              route: '/customers',
              category: 'Customer',
            };
          });

        const matchedSales: SearchResult[] = saleSnap.docs
          .filter((d) => {
            const x = d.data();
            return `${x.invoiceNumber} ${x.customerName ?? ''}`.toLowerCase().includes(qLower);
          })
          .slice(0, 3)
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              label: String(x.invoiceNumber),
              sublabel: formatINR(Number(x.grandTotal ?? 0)),
              route: '/sales',
              category: 'Invoice',
            };
          });

        setSearchResults([...matchedProds, ...matchedCusts, ...matchedSales]);
        setSearchOpen(true);
      } catch {
        // Ignore transient search errors
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, business?.id]);

  const currentDate = useMemo(() => formatDateDDMMYYYY(new Date()), []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebarLinks = (isMobile = false) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const showUnread = item.to === '/notifications' && unreadNotifications > 0;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </span>
            {showUnread && (!collapsed || isMobile) && (
              <span className="font-mono text-xs tabular-nums text-white bg-red-600 px-1.5 py-0.5 rounded">
                {unreadNotifications}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex text-[#1E293B]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#14213D] text-white shrink-0 transition-[width] duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-white/10">
          <BrandLogo collapsed={collapsed} light />
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {renderSidebarLinks(false)}

        <div className="border-t border-white/10 p-3 space-y-1">
          <NavLink
            to="/setup-guide"
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Setup &amp; Deploy Guide</span>}
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-red-600/20 hover:text-red-200 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#14213D]/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#14213D] text-white flex flex-col h-full z-10">
            <div className="h-16 flex items-center justify-between px-4 border-b border-white/10">
              <BrandLogo light />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close navigation drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarLinks(true)}
            <div className="border-t border-white/10 p-3 space-y-1">
              <NavLink
                to="/setup-guide"
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Setup &amp; Deploy Guide</span>
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-red-600/20 hover:text-red-200"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-[#1E293B] hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:flex flex-col min-w-0 pr-2">
              <span className="font-display text-sm font-semibold text-[#14213D] truncate">
                {business?.name ?? 'STOCKIFY Business'}
              </span>
              <span className="text-xs text-[#64748B] tabular-nums">{currentDate}</span>
            </div>

            <div ref={searchRef} className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                placeholder="Search products, SKU, customers, invoices..."
                className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] pl-9 pr-3 py-2 text-sm text-[#1E293B] placeholder:text-[#64748B] focus:outline-none focus:border-[#2563EB] focus:bg-white transition-colors"
              />

              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden z-40">
                  {searchResults.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[#64748B]">
                      No matching products, customers, or invoices found.
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {searchResults.map((res) => (
                        <li key={`${res.category}-${res.id}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setSearchQuery('');
                              navigate(res.route);
                            }}
                            className="w-full text-left px-4 py-2.5 hover:bg-[#F8FAFC] flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#1E293B] truncate">{res.label}</p>
                              <p className="text-xs text-[#64748B] truncate">{res.sublabel}</p>
                            </div>
                            <span className="text-xs font-medium text-[#2563EB] shrink-0">{res.category}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative rounded-lg p-2 text-[#64748B] hover:bg-slate-100 hover:text-[#14213D] transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </button>

            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-100 transition-colors"
              >
                <img
                  src={
                    profile?.avatar_url || '/src/assets/images/avatar_business_owner_1796538244757.jpg'
                  }
                  alt={profile?.full_name ?? 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
                <div className="hidden md:block text-left">
                  <p className="text-xs font-semibold text-[#14213D] leading-tight whitespace-nowrap">
                    {profile?.full_name ?? 'Business Owner'}
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-tight truncate max-w-[140px]">
                    {profile?.email ?? ''}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-[#64748B] hidden md:block" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 z-40">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-[#14213D] truncate">{profile?.full_name}</p>
                    <p className="text-[11px] text-[#64748B] truncate">{business?.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigate('/settings');
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2"
                  >
                    <Settings className="w-4 h-4 text-[#64748B]" />
                    Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigate('/setup-guide');
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-[#1E293B] hover:bg-[#F8FAFC] flex items-center gap-2"
                  >
                    <BookOpen className="w-4 h-4 text-[#64748B]" />
                    Setup &amp; Deploy Guide
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-4 py-2 text-sm text-[#DC2626] hover:bg-red-50 flex items-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
