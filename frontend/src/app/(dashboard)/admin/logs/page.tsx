'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { TransactionLogItem, LogSummaryStats } from '@/types';
import {
  Activity,
  Calendar,
  RefreshCw,
  Search,
  Download,
  Send,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Clock,
  Database,
  Mail,
  FileJson,
  Users,
  MessageSquare,
  Settings,
  Copy,
  Check,
  Key,
  X,
  Eye,
  ChevronDown,
  ChevronRight,
  Shield,
} from 'lucide-react';

const EVENT_ID_OPTIONS: { code: string; label: string }[] = [
  { code: '4624', label: '4624 — Login Success' },
  { code: '4625', label: '4625 — Login Failed / Denied' },
  { code: '4634', label: '4634 — Manual Logout' },
  { code: '4647', label: '4647 — Idle Timeout' },
  { code: '4648', label: '4648 — SSO / OIDC Auth' },
  { code: '4719', label: '4719 — Policy / Setting Changed' },
  { code: '4720', label: '4720 — User Created' },
  { code: '4722', label: '4722 — User Enabled' },
  { code: '4723', label: '4723 — Password Changed' },
  { code: '4724', label: '4724 — Password Reset' },
  { code: '4725', label: '4725 — User Disabled' },
  { code: '4726', label: '4726 — User Deleted' },
  { code: '4728', label: '4728 — Privilege / Role Changed' },
  { code: '4738', label: '4738 — Profile Updated' },
  { code: '4740', label: '4740 — Rate Limit / Bot Block' },
  { code: '5105', label: '5105 — Blueprint Access' },
  { code: '5301', label: '5301 — Directory Sync' },
  { code: '5601', label: '5601 — Break-Glass Mode' },
  { code: '5602', label: '5602 — Data / Log Export' },
  { code: '5603', label: '5603 — Business / General' },
];

export default function TransactionLogsPage() {
  const [logs, setLogs] = useState<TransactionLogItem[]>([]);
  const [stats, setStats] = useState<LogSummaryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [total, setTotal] = useState(0);

  // Filters
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [eventIdFilter, setEventIdFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 50;

  // Modals, Expandable Row Drawer & Actions
  const [selectedLog, setSelectedLog] = useState<TransactionLogItem | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const fetchLogs = useCallback(async () => {
    try {
      const params: any = {
        page,
        page_size: pageSize,
      };
      if (activeCategory !== 'all') params.category = activeCategory;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (eventIdFilter !== 'all') params.event_id = Number(eventIdFilter);
      if (severityFilter !== 'all') params.severity = severityFilter;
      if (searchTerm.trim()) params.search = searchTerm.trim();
      const apiDateFrom = parseToApiDate(dateFrom);
      const apiDateTo = parseToApiDate(dateTo);
      if (apiDateFrom) params.date_from = apiDateFrom;
      if (apiDateTo) params.date_to = apiDateTo;

      const [logsRes, statsRes] = await Promise.all([
        api.get<{ items: TransactionLogItem[]; total: number }>('/api/logs', { params }),
        api.get<LogSummaryStats>('/api/logs/summary'),
      ]);

      setLogs(logsRes.data.items);
      setTotal(logsRes.data.total);
      setStats(statsRes.data);
    } catch (err) {
      console.error('Failed to fetch transaction logs:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, activeCategory, statusFilter, eventIdFilter, severityFilter, searchTerm, dateFrom, dateTo]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchLogs();
  };

  // Date Mask & Parsing Helpers (System Constraint: dd/mm/yyyy with Calendar Picker)
  const handleDateMask = (val: string): string => {
    let clean = val.replace(/[^0-9]/g, '');
    if (clean.length > 8) clean = clean.substring(0, 8);
    if (clean.length > 4) {
      return `${clean.substring(0, 2)}/${clean.substring(2, 4)}/${clean.substring(4)}`;
    } else if (clean.length > 2) {
      return `${clean.substring(0, 2)}/${clean.substring(2)}`;
    }
    return clean;
  };

  const parseToApiDate = (ddmmyyyy: string): string | null => {
    if (!ddmmyyyy) return null;
    const parts = ddmmyyyy.split('/');
    if (parts.length !== 3) return null;
    const [d, m, y] = parts;
    if (d.length === 2 && m.length === 2 && y.length === 4) {
      return `${y}-${m}-${d}`;
    }
    return null;
  };

  const formatDateThai = (isoStr: string) => {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case 'sap_sync':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
            <Database className="w-3 h-3 text-indigo-600 shrink-0" />
            <span>SAP Sync</span>
          </span>
        );
      case 'supplier_email':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200 inline-flex items-center gap-1">
            <Mail className="w-3 h-3 text-sky-600 shrink-0" />
            <span>Supplier Email</span>
          </span>
        );
      case 'pu_remind_email':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
            <Mail className="w-3 h-3 text-indigo-600 shrink-0" />
            <span>อีเมลสรุปจัดซื้อ (PU)</span>
          </span>
        );
      case 'qms_export':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200 inline-flex items-center gap-1">
            <FileJson className="w-3 h-3 text-teal-600 shrink-0" />
            <span>QMS Export</span>
          </span>
        );
      case 'supplier_portal':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
            <Users className="w-3 h-3 text-amber-600 shrink-0" />
            <span>Supplier Portal</span>
          </span>
        );
      case 'telegram_alert':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1">
            <MessageSquare className="w-3 h-3 text-blue-600 shrink-0" />
            <span>Telegram</span>
          </span>
        );
      case 'system_audit':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 inline-flex items-center gap-1">
            <Settings className="w-3 h-3 text-slate-600 shrink-0" />
            <span>System</span>
          </span>
        );
      case 'user_auth':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-violet-50 text-violet-700 border border-violet-200 inline-flex items-center gap-1">
            <Key className="w-3 h-3 text-violet-600 shrink-0" />
            <span>User Logon</span>
          </span>
        );
      case 'central_management':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
            <Users className="w-3 h-3 text-emerald-600 shrink-0" />
            <span>Central IAM</span>
          </span>
        );
      case 'ciam_sso':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-cyan-50 text-cyan-700 border border-cyan-200 inline-flex items-center gap-1">
            <Key className="w-3 h-3 text-cyan-600 shrink-0" />
            <span>CIAM SSO</span>
          </span>
        );
      case 'security_break_glass':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300 inline-flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
            <span>Break-Glass</span>
          </span>
        );
      case 'system_setting':
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 inline-flex items-center gap-1">
            <Settings className="w-3 h-3 text-slate-600 shrink-0" />
            <span>System Setting</span>
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            {category}
          </span>
        );
    }
  };

  const getStatusBadge = (status: string) => {
    const s = (status || '').toLowerCase();
    switch (s) {
      case 'success':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Success</span>
          </span>
        );
      case 'failed':
      case 'error':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1">
            <AlertCircle className="w-3 h-3 text-rose-600" />
            <span>Failed</span>
          </span>
        );
      case 'warning':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            <span>Warning</span>
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1">
            <Info className="w-3 h-3 text-slate-500" />
            <span>{status}</span>
          </span>
        );
    }
  };

  const getSeverityBadge = (severity?: string) => {
    const s = (severity || 'INFO').toUpperCase();
    switch (s) {
      case 'CRITICAL':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
            CRITICAL
          </span>
        );
      case 'HIGH':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
            HIGH
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            MEDIUM
          </span>
        );
      case 'LOW':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            LOW
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            INFO
          </span>
        );
    }
  };

  const handleExportLogs = async (format: 'csv' | 'json' | 'cef') => {
    setExportingFormat(format);
    try {
      const params: any = { format, limit: 1000 };
      if (activeCategory !== 'all') params.category = activeCategory;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (eventIdFilter !== 'all') params.event_id = Number(eventIdFilter);
      if (severityFilter !== 'all') params.severity = severityFilter;
      if (searchTerm.trim()) params.search = searchTerm.trim();
      const apiDateFrom = parseToApiDate(dateFrom);
      const apiDateTo = parseToApiDate(dateTo);
      if (apiDateFrom) params.date_from = apiDateFrom;
      if (apiDateTo) params.date_to = apiDateTo;

      const res = await api.get('/api/logs/export', { params, responseType: 'blob' });
      const blob = new Blob([res.data], {
        type:
          format === 'csv'
            ? 'text/csv;charset=utf-8;'
            : format === 'json'
            ? 'application/json;charset=utf-8;'
            : 'text/plain;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      const now = new Date();
      const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const ext = format === 'json' ? 'ECS.json' : format;
      link.setAttribute('download', `IRM_Audit_Logs_${ts}.${ext}`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export audit logs:', err);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleCopyDetails = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const categoryTabs = [
    { id: 'all', label: 'ทั้งหมด', count: stats?.total_logs ?? 0 },
    { id: 'user_auth', label: '🔐 User Logon' },
    { id: 'ciam_sso', label: '🔑 CIAM SSO' },
    { id: 'central_management', label: '🛡️ Central IAM' },
    { id: 'sap_sync', label: '🔄 SAP Sync', count: stats?.sap_sync_count ?? 0 },
    { id: 'supplier_email', label: '📧 ส่ง Email', count: stats?.email_sent_count ?? 0 },
    { id: 'qms_export', label: '📤 ส่ง QMS (JSON)', count: stats?.qms_export_count ?? 0 },
    { id: 'supplier_portal', label: '👥 Supplier Portal', count: stats?.portal_submits_count ?? 0 },
    { id: 'telegram_alert', label: '📢 Telegram' },
    { id: 'system_audit', label: '⚙️ System Audit' },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500">
        <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mr-3"></div>
        <span>กำลังโหลด Transaction Logs...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight flex items-center gap-2.5">
            <Activity className="w-7 h-7 text-sky-600" />
            <span>Transaction Logs (บันทึกการทำงานของระบบ)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            ตรวจสอบประวัติการซิงค์ SAP, การส่ง Email Supplier, การดึงข้อมูลของ QMS และการตอบกลับของ Supplier
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => handleExportLogs('csv')}
            disabled={exportingFormat !== null}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs border border-slate-200 shadow-sm flex items-center gap-1.5 transition disabled:opacity-50"
            title="Export ข้อมูล Log เป็นไฟล์ CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>{exportingFormat === 'csv' ? 'Exporting...' : 'CSV'}</span>
          </button>
          <button
            onClick={() => handleExportLogs('json')}
            disabled={exportingFormat !== null}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-indigo-700 font-bold text-xs border border-indigo-200 shadow-sm flex items-center gap-1.5 transition disabled:opacity-50"
            title="Export ข้อมูล Log ตามมาตรฐาน Elastic Common Schema (ECS 8.11) JSON"
          >
            <FileJson className="w-3.5 h-3.5 text-indigo-600" />
            <span>{exportingFormat === 'json' ? 'Exporting...' : 'JSON (ECS)'}</span>
          </button>
          <button
            onClick={() => handleExportLogs('cef')}
            disabled={exportingFormat !== null}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-emerald-700 font-bold text-xs border border-emerald-200 shadow-sm flex items-center gap-1.5 transition disabled:opacity-50"
            title="Export ข้อมูล Log ตามมาตรฐาน SIEM Common Event Format (CEF)"
          >
            <Shield className="w-3.5 h-3.5 text-emerald-600" />
            <span>{exportingFormat === 'cef' ? 'Exporting...' : 'CEF'}</span>
          </button>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-2 rounded-xl bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 shadow-sm transition"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-sky-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-slate-500">Log ทั้งหมด</span>
          <div className="text-lg font-black text-slate-800 mt-1">{(stats?.total_logs ?? 0).toLocaleString()}</div>
        </div>
        <div className="bg-white p-3 rounded-2xl border border-indigo-100 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-indigo-700 flex items-center gap-1">
            <Database className="w-3 h-3" />
            <span>SAP Sync</span>
          </span>
          <div className="text-lg font-black text-indigo-900 mt-1">{(stats?.sap_sync_count ?? 0).toLocaleString()}</div>
        </div>
        <div className="bg-white p-3 rounded-2xl border border-sky-100 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-sky-700 flex items-center gap-1">
            <Mail className="w-3 h-3" />
            <span>Email ส่งแล้ว</span>
          </span>
          <div className="text-lg font-black text-sky-900 mt-1">{(stats?.email_sent_count ?? 0).toLocaleString()}</div>
        </div>
        <div className="bg-white p-3 rounded-2xl border border-teal-100 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-teal-700 flex items-center gap-1">
            <FileJson className="w-3 h-3" />
            <span>ส่ง QMS</span>
          </span>
          <div className="text-lg font-black text-teal-900 mt-1">{(stats?.qms_export_count ?? 0).toLocaleString()}</div>
        </div>
        <div className="bg-white p-3 rounded-2xl border border-amber-100 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
            <Users className="w-3 h-3" />
            <span>Sup ตอบกลับ</span>
          </span>
          <div className="text-lg font-black text-amber-900 mt-1">{(stats?.portal_submits_count ?? 0).toLocaleString()}</div>
        </div>
        <div className="bg-white p-3 rounded-2xl border border-rose-100 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            <span>Errors</span>
          </span>
          <div className="text-lg font-black text-rose-900 mt-1">{(stats?.errors_count ?? 0).toLocaleString()}</div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 text-xs">
        {categoryTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveCategory(tab.id);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition flex items-center gap-1.5 ${
              activeCategory === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeCategory === tab.id ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Search and Filters Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาข้อความ, กิจกรรม หรือ ที่มา..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-sky-500 focus:bg-white transition"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={eventIdFilter}
            onChange={(e) => {
              setEventIdFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-sky-500"
            title="กรองตามรหัสเหตุการณ์มาตรฐาน (Windows Event ID)"
          >
            <option value="all">Event ID ทั้งหมด</option>
            {EVENT_ID_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-sky-500"
            title="กรองตามระดับความสำคัญ (Severity)"
          >
            <option value="all">Severity ทั้งหมด</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
            <option value="INFO">INFO</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-sky-500"
          >
            <option value="all">สถานะทั้งหมด</option>
            <option value="success">Success (สำเร็จ)</option>
            <option value="failed">Failed (ล้มเหลว)</option>
            <option value="warning">Warning (เตือน)</option>
          </select>

          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
            <span>จาก</span>
            <div className="relative flex items-center">
              <input
                type="text"
                placeholder="วว/ดด/ปปปป"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(handleDateMask(e.target.value));
                  setPage(1);
                }}
                className="w-28 pl-2 pr-7 py-1 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-sky-500 focus:bg-white"
              />
              <button
                type="button"
                onClick={(e) => {
                  const hiddenDate = e.currentTarget.nextElementSibling as HTMLInputElement;
                  hiddenDate?.showPicker();
                }}
                className="absolute right-1.5 text-slate-400 hover:text-slate-600 focus:outline-none"
                title="เลือกจากปฏิทิน"
              >
                <Calendar className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                className="absolute opacity-0 pointer-events-none w-0 h-0"
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    const [y, m, d] = val.split('-');
                    setDateFrom(`${d}/${m}/${y}`);
                    setPage(1);
                  }
                }}
              />
            </div>

            <span>ถึง</span>
            <div className="relative flex items-center">
              <input
                type="text"
                placeholder="วว/ดด/ปปปป"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(handleDateMask(e.target.value));
                  setPage(1);
                }}
                className="w-28 pl-2 pr-7 py-1 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-sky-500 focus:bg-white"
              />
              <button
                type="button"
                onClick={(e) => {
                  const hiddenDate = e.currentTarget.nextElementSibling as HTMLInputElement;
                  hiddenDate?.showPicker();
                }}
                className="absolute right-1.5 text-slate-400 hover:text-slate-600 focus:outline-none"
                title="เลือกจากปฏิทิน"
              >
                <Calendar className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                className="absolute opacity-0 pointer-events-none w-0 h-0"
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    const [y, m, d] = val.split('-');
                    setDateTo(`${d}/${m}/${y}`);
                    setPage(1);
                  }
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Logs Table with Expandable Row Drawer (CIAM v2.20.0) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto text-xs max-h-[70vh] overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-900 text-slate-200 font-bold sticky top-0 z-20 shadow-md">
            <tr>
              <th className="py-2.5 px-2 text-center w-10 whitespace-nowrap"></th>
              <th className="py-2.5 px-3 w-36 whitespace-nowrap">วัน - เวลา</th>
              <th className="py-2.5 px-3 text-center w-20 whitespace-nowrap">Event ID</th>
              <th className="py-2.5 px-3 text-center w-22 whitespace-nowrap">Severity</th>
              <th className="py-2.5 px-3 w-28 whitespace-nowrap">หมวดหมู่</th>
              <th className="py-2.5 px-3 w-32 whitespace-nowrap">กิจกรรม</th>
              <th className="py-2.5 px-3 min-w-[220px]">รายละเอียดการทำงาน</th>
              <th className="py-2.5 px-3 w-32 whitespace-nowrap">Client IP</th>
              <th className="py-2.5 px-3 w-32 whitespace-nowrap">ผู้ทำรายการ</th>
              <th className="py-2.5 px-3 text-center w-24 whitespace-nowrap">สถานะ</th>
              <th className="py-2.5 px-3 text-center w-16 whitespace-nowrap">Modal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-8 text-center text-slate-400 font-medium">
                  ไม่พบรายการ Transaction Log ตามเงื่อนไขที่เลือก
                </td>
              </tr>
            ) : (
              logs.map((item) => {
                const isExpanded = expandedLogId === item.id;
                return (
                  <React.Fragment key={item.id}>
                    <tr
                      onClick={() => setExpandedLogId(isExpanded ? null : item.id)}
                      className={`cursor-pointer transition ${
                        isExpanded ? 'bg-sky-50/70' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-2 px-2 text-center text-slate-400">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-sky-600 inline" />
                        ) : (
                          <ChevronRight className="w-4 h-4 inline" />
                        )}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                        {formatDateThai(item.created_at)}
                      </td>
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-300">
                          {item.event_id ?? '-'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        {getSeverityBadge(item.severity)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {getCategoryBadge(item.category)}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-800 text-[11px] whitespace-nowrap">
                        {item.action === 'login_ad' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            🏢 login_ad
                          </span>
                        ) : item.action === 'login_local' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            🔑 login_local
                          </span>
                        ) : (
                          item.action
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-700 font-medium">
                        <div className="line-clamp-2" title={item.message}>
                          {item.message}
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="font-mono text-slate-700 text-[11px] px-2 py-0.5 rounded bg-slate-50 border border-slate-200">
                          {item.ip_address || '127.0.0.1 (SYSTEM)'}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="font-semibold text-slate-600 text-[11px] px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                          {item.triggered_by}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        {getStatusBadge(item.status)}
                      </td>
                      <td
                        className="py-2 px-3 text-center whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => setSelectedLog(item)}
                          className="p-1 rounded text-slate-400 hover:text-sky-600 hover:bg-sky-50 border border-slate-200 transition"
                          title="เปิดดูในหน้าต่าง Modal"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={11} className="p-4 border-t border-sky-100">
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                              <span><b>Log ID:</b> #{item.id}</span>
                              <span><b>Event ID:</b> <code className="font-mono font-bold text-slate-800">{item.event_id ?? '-'}</code></span>
                              <span><b>Severity:</b> {getSeverityBadge(item.severity)}</span>
                              <span><b>Records:</b> {item.records_count > 0 ? item.records_count.toLocaleString() : '-'}</span>
                              <span><b>Duration:</b> {item.duration_ms} ms</span>
                              <span><b>Client IP:</b> <code className="font-mono text-slate-800">{item.ip_address || '127.0.0.1 (SYSTEM)'}</code></span>
                            </div>
                            <div className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 font-medium">
                              {item.message}
                            </div>
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-slate-700 text-[11px]">JSON Payload / Details:</span>
                                {item.details && (
                                  <button
                                    onClick={() => handleCopyDetails(item.details!)}
                                    className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-600 font-bold text-[10px] border border-slate-200 flex items-center gap-1 transition"
                                  >
                                    {copiedJson ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        <span>Copied!</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3 text-slate-500" />
                                        <span>คัดลอก JSON</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                              <div className="p-3 bg-slate-950 text-emerald-400 rounded-xl font-mono text-[11px] overflow-x-auto max-h-64 leading-relaxed shadow-inner">
                                {item.details ? (
                                  <pre>{item.details}</pre>
                                ) : (
                                  <span className="text-slate-500 italic">ไม่มีข้อมูล Details เพิ่มเติม</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* JSON Payload & Details Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileJson className="w-5 h-5 text-teal-400" />
                <div>
                  <h3 className="font-bold text-sm">รายละเอียด Transaction Log #{selectedLog.id}</h3>
                  <p className="text-[11px] text-slate-300">
                    {selectedLog.action} &bull; {formatDateThai(selectedLog.created_at)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block">หมวดหมู่</span>
                  <div className="mt-0.5">{getCategoryBadge(selectedLog.category)}</div>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block">สถานะ</span>
                  <div className="mt-0.5">{getStatusBadge(selectedLog.status)}</div>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block">ผู้ทำรายการ</span>
                  <span className="font-bold text-slate-700">{selectedLog.triggered_by}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block">จำนวนรายการ</span>
                  <span className="font-bold text-slate-700">{selectedLog.records_count} รายการ</span>
                </div>
                <div className="col-span-2 sm:col-span-4 pt-1 border-t border-slate-200/70 flex items-center gap-2">
                  <span className="text-[10px] text-slate-400 font-bold">Client IP:</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700">
                    {selectedLog.ip_address || '127.0.0.1 (SYSTEM)'}
                  </span>
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-800 block mb-1">ข้อความสรุป:</span>
                <div className="p-3 bg-slate-100 rounded-xl text-slate-800 font-medium leading-relaxed">
                  {selectedLog.message}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-800">JSON Payload / Details:</span>
                  {selectedLog.details && (
                    <button
                      onClick={() => handleCopyDetails(selectedLog.details!)}
                      className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[10px] flex items-center gap-1 transition"
                    >
                      {copiedJson ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-slate-500" />
                          <span>คัดลอก JSON</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <div className="p-3 bg-slate-950 text-emerald-400 rounded-xl font-mono text-[11px] overflow-x-auto max-h-60 leading-relaxed shadow-inner">
                  {selectedLog.details ? (
                    <pre>{selectedLog.details}</pre>
                  ) : (
                    <span className="text-slate-500 italic">ไม่มีข้อมูล Details เพิ่มเติม</span>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
