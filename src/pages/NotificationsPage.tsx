import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  RefreshCw,
  ScanSearch,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';
import {
  deleteNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  runLowStockScan,
} from '@/src/services/notifications';
import { extractErrorMessage } from '@/src/services/firebase';
import { formatDateDDMMYYYY } from '@/src/utils/formatters';
import type { AppNotification } from '@/src/types/database';

type FilterTab = 'all' | 'unread' | 'stock';

export default function NotificationsPage() {
  const { business, refreshNotificationCount } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [filter, setFilter] = useState<FilterTab>('all');

  const loadNotifications = useCallback(async () => {
    if (!business?.id) return;
    setLoading(true);
    try {
      const data = await fetchNotifications(business.id);
      setItems(data);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, [business?.id, showToast]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const filteredItems = useMemo(() => {
    if (filter === 'unread') return items.filter((n) => !n.is_read);
    if (filter === 'stock') {
      return items.filter((n) => n.type === 'low_stock' || n.type === 'out_of_stock');
    }
    return items;
  }, [items, filter]);

  const unreadCount = useMemo(() => items.filter((n) => !n.is_read).length, [items]);

  const handleScanLowStock = async () => {
    if (!business?.id) return;
    setScanning(true);
    try {
      const count = await runLowStockScan(business.id);
      await Promise.all([loadNotifications(), refreshNotificationCount()]);
      if (count === 0) {
        showToast('success', 'All active products are above their minimum stock threshold.');
      } else {
        showToast('info', `Generated ${count} low/out-of-stock alert${count > 1 ? 's' : ''}.`);
      }
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Low stock scan failed.'));
    } finally {
      setScanning(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    if (!business?.id) return;
    try {
      await markNotificationRead(business.id, id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      await refreshNotificationCount();
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not mark notification as read.'));
    }
  };

  const handleMarkAllRead = async () => {
    if (!business?.id) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(business.id);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      await refreshNotificationCount();
      showToast('success', 'All notifications marked as read.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Failed to mark all as read.'));
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!business?.id) return;
    try {
      await deleteNotification(business.id, id);
      setItems((prev) => prev.filter((n) => n.id !== id));
      await refreshNotificationCount();
      showToast('success', 'Notification removed.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not delete notification.'));
    }
  };

  const renderSeverityIcon = (severity: AppNotification['severity']) => {
    if (severity === 'danger') return <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />;
    if (severity === 'warning') return <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0" />;
    if (severity === 'success') return <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" />;
    return <Info className="w-5 h-5 text-[#2563EB] shrink-0" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14213D]">Notifications &amp; Alerts</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Low-stock warnings, order confirmations, and business activity alerts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleScanLowStock}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            <ScanSearch className="w-4 h-4" />
            {scanning ? 'Scanning Stock...' : 'Scan Low Stock Now'}
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#14213D] hover:bg-slate-50 disabled:opacity-60"
            >
              <CheckCheck className="w-4 h-4 text-[#16A34A]" />
              {markingAll ? 'Updating...' : 'Mark All Read'}
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadNotifications()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          {(
            [
              ['all', `All (${items.length})`],
              ['unread', `Unread (${unreadCount})`],
              ['stock', 'Stock Alerts'],
            ] as [FilterTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                filter === key
                  ? 'bg-[#14213D] text-white'
                  : 'bg-white border border-slate-200 text-[#64748B] hover:text-[#14213D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-20 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-[#64748B] flex items-center justify-center mx-auto">
            <Bell className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-semibold text-[#14213D]">No notifications found</h2>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">
            {filter === 'unread'
              ? 'You are all caught up! Switch to All to review past alerts.'
              : 'Run a low stock scan anytime to check for SKUs below their minimum stock threshold.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 sm:p-5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                n.is_read ? 'border-slate-200' : 'border-[#2563EB]/40 bg-blue-50/20'
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="mt-0.5">{renderSeverityIcon(n.severity)}</div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-sm font-semibold text-[#14213D]">{n.title}</h3>
                    {!n.is_read && (
                      <span className="text-[11px] font-semibold text-[#2563EB]">New</span>
                    )}
                    <span className="text-xs text-[#64748B] tabular-nums">
                      {formatDateDDMMYYYY(n.created_at)}
                    </span>
                  </div>
                  <p className="text-sm text-[#1E293B] mt-1">{n.message}</p>
                  {n.reference_type === 'product' && (
                    <Link
                      to="/inventory"
                      className="inline-block mt-1.5 text-xs font-medium text-[#2563EB] hover:underline"
                    >
                      Adjust Stock in Inventory &rarr;
                    </Link>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => void handleMarkRead(n.id)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#14213D] hover:bg-slate-50"
                  >
                    Mark Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDelete(n.id)}
                  className="rounded-lg p-2 text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 transition-colors"
                  aria-label="Delete notification"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
