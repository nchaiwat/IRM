'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth, getLandingPage } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { SpokeCopilotWidget } from '@/components/common/SpokeCopilotWidget';
import { ForcedPasswordChangeModal } from '@/components/common/ForcedPasswordChangeModal';
import { IdleTimeoutWarningModal } from '@/components/common/IdleTimeoutWarningModal';
import { useIdleTimeout } from '@/hooks/useIdleTimeout';
import { triggerCoordinatedIdleLogout } from '@/lib/idle-logout';
import { MenuNode } from '@/types';
import { ShieldAlert } from 'lucide-react';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, refreshUser, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menus, setMenus] = useState<MenuNode[]>([]);
  const [fetchingMenus, setFetchingMenus] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState<number>(30);
  const [idleWarningSeconds, setIdleWarningSeconds] = useState<number>(60);
  const [ciamBaseUrl, setCiamBaseUrl] = useState<string>('');

  useEffect(() => {
    api.get('/api/auth/sso/config')
      .then((res) => {
        if (typeof res.data?.idle_timeout_minutes === 'number') {
          setIdleTimeoutMinutes(res.data.idle_timeout_minutes);
        }
        if (typeof res.data?.idle_warning_seconds === 'number') {
          setIdleWarningSeconds(res.data.idle_warning_seconds);
        }
        if (res.data?.sso_enabled && !res.data?.break_glass_active && res.data?.ciam_base_url) {
          setCiamBaseUrl(String(res.data.ciam_base_url).replace(/\/+$/, ''));
        } else {
          setCiamBaseUrl('');
        }
      })
      .catch(() => {});
  }, []);

  const handleIdleExtend = useCallback(() => {
    api.post('/api/auth/heartbeat').catch(() => {});
  }, []);

  const handleIdleTimeout = useCallback(() => {
    triggerCoordinatedIdleLogout(pathname || '/dashboard', ciamBaseUrl);
  }, [pathname, ciamBaseUrl]);

  const { isWarning: isIdleWarning, secondsRemaining: idleSecondsRemaining, resetActivity: resetIdleActivity } = useIdleTimeout({
    enabled: Boolean(user && !loading),
    idleTimeoutMinutes,
    warningSeconds: idleWarningSeconds,
    onTimeout: handleIdleTimeout,
    onExtend: handleIdleExtend,
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('irm_sidebar_collapsed');
      if (saved !== null) {
        setSidebarCollapsed(saved === 'true');
      }
    }
  }, []);

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('irm_sidebar_collapsed', String(next));
      }
      return next;
    });
  };

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  // Automatically close mobile menu when navigating to a new path
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const fetchMenus = async () => {
    if (!user) return;
    try {
      const res = await api.get<MenuNode[]>('/api/menus');
      setMenus(res.data);
    } catch (err) {
      console.error('Failed to fetch menus:', err);
    } finally {
      setFetchingMenus(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchMenus();
    }
  }, [user]);

  // Check if current route is authorized for this user (CIAM v2.20.0 Strict Admin-Only Settings)
  const isAuthorized = useMemo(() => {
    if (!user) return false;
    const uname = (user.username || '').toLowerCase();
    const gname = (user.group_name || '').toLowerCase();
    const isStrictAdmin = uname === 'admin' || ['admin', 'super_admin', 'super admin'].includes(gname);
    const isAuditor = gname === 'auditor';

    if (isStrictAdmin) return true;
    if (!pathname || pathname === '/') return true;

    // Auditor may view System Blueprint under /admin/settings/blueprint (Section 15.2)
    if (pathname === '/admin/settings/blueprint' || pathname.startsWith('/admin/settings/blueprint/')) {
      return isAuditor;
    }

    // All other /admin/settings routes are strictly Admin-only (Section 17.1)
    if (pathname === '/admin/settings' || pathname.startsWith('/admin/settings/')) {
      return false;
    }

    // Check if the current pathname matches a menu in user permissions
    const matchingPerm = user.permissions.find(
      (p) => p.menu_path && (pathname === p.menu_path || pathname.startsWith(p.menu_path + '/'))
    );

    // If this route is governed by a menu permission in Auth Matrix
    if (matchingPerm) {
      return matchingPerm.can_view;
    }

    // Default: allow if not a restricted menu
    return true;
  }, [user, pathname]);

  if (loading || fetchingMenus) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 border-2 border-sky-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm font-medium">กำลังเตรียมระบบ...</span>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen flex bg-slate-100 print:min-h-0 print:bg-white print:block">
      {/* Sidebar (Desktop Collapsible/Permanent + Mobile Drawer Overlay) */}
      <div className="print:hidden">
        <Sidebar
          menus={menus}
          isOpenMobile={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleSidebar}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden print:overflow-visible print:block print:w-full">
        <div className="print:hidden">
          <Header
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            isSidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={handleToggleSidebar}
          />
        </div>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0 print:m-0 print:overflow-visible print:block print:w-full">
          {!isAuthorized ? (
            <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-8 bg-white rounded-2xl border border-slate-200 shadow-sm max-w-xl mx-auto mt-8">
              <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-500 mb-4 shadow-sm">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-bold text-slate-800 tracking-tight">ไม่มีสิทธิ์เข้าถึงหน้านี้ (Access Denied)</h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mt-2 leading-relaxed">
                กลุ่มผู้ใช้งาน <b className="text-slate-700">{user.group_name || 'ของคุณ'}</b> ไม่ได้รับสิทธิ์ในการเข้าถึงหน้านี้ตามที่กำหนดไว้ในตารางสิทธิ์ (Auth Matrix)
              </p>
              <button
                onClick={() => router.push(getLandingPage(user))}
                className="mt-6 px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-lg shadow-sky-600/20 transition cursor-pointer"
              >
                กลับสู่หน้าหลักที่ได้รับสิทธิ์
              </button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      <SpokeCopilotWidget />

      {/* Enterprise ISO 27001 / CIAM v2.12.0: 90-Day Forced Password Rotation Modal */}
      {user?.must_change_password && !user?.use_ad_auth && (
        <ForcedPasswordChangeModal
          username={user.username}
          isExpired={user.must_change_password}
          onSuccess={refreshUser}
        />
      )}

      {/* Enterprise ISO 27001 / CIAM v2.15.0: Configurable Idle Session Timeout Warning Modal */}
      {isIdleWarning && (
        <IdleTimeoutWarningModal
          secondsRemaining={idleSecondsRemaining}
          idleTimeoutMinutes={idleTimeoutMinutes}
          onExtend={resetIdleActivity}
          onLogoutNow={logout}
        />
      )}
    </div>
  );
}
