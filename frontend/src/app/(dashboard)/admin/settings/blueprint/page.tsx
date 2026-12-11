'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { BlueprintMarkdownViewer } from '@/components/blueprint/BlueprintMarkdownViewer';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

interface BlueprintSection {
  id: string;
  filename: string;
  title: string;
  content: string;
  updated_at: string;
  has_mermaid: boolean;
  line_count: number;
}

interface BlueprintResponse {
  status: string;
  app_code: string;
  framework_version: string;
  last_updated_at: string;
  sections: BlueprintSection[];
}

export default function AdminSystemBlueprintPage() {
  const { user } = useAuth();
  const [data, setData] = useState<BlueprintResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const isAdminOrAuditor = useMemo(() => {
    if (!user) return false;
    const uname = (user.username || '').toLowerCase();
    const gname = (user.group_name || '').toLowerCase();
    return uname === 'admin' || ['admin', 'super_admin', 'super admin', 'auditor'].includes(gname);
  }, [user]);

  const fetchBlueprint = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<BlueprintResponse>('/api/v1/system/blueprint');
      setData(res.data);
    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
          err.message ||
          'ไม่สามารถโหลดเอกสาร System Blueprint ได้'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdminOrAuditor) {
      fetchBlueprint();
    } else {
      setLoading(false);
    }
  }, [isAdminOrAuditor]);

  const filteredSections = useMemo(() => {
    if (!data?.sections) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.sections.filter((sec) => {
      const matchesTab = selectedId === 'all' || sec.id === selectedId;
      if (!matchesTab) return false;
      if (!q) return true;
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.filename.toLowerCase().includes(q) ||
        sec.content.toLowerCase().includes(q)
      );
    });
  }, [data, selectedId, searchQuery]);

  const handleExportMarkdown = async () => {
    setExporting(true);
    try {
      const res = await api.get('/api/v1/system/blueprint/export', {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/markdown; charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const now = new Date();
      const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}`;
      a.href = url;
      a.download = `IRM_SYSTEM_BLUEPRINT_${ymd}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'ไม่สามารถส่งออกไฟล์ Markdown ได้');
    } finally {
      setExporting(false);
    }
  };

  if (!isAdminOrAuditor) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-8 bg-white rounded-2xl border border-slate-200 shadow-sm max-w-xl mx-auto mt-8">
        <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-500 mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800">ไม่มีสิทธิ์เข้าถึงเอกสาร System Blueprint (Admin Only)</h2>
        <p className="text-xs text-slate-500 mt-2 max-w-md">
          เอกสารพิมพ์เขียวระบบแบบ Docs-as-Code จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) และผู้ตรวจสอบ (Auditor) เท่านั้น
        </p>
        <Link
          href="/admin/settings"
          className="mt-6 px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs rounded-xl transition"
        >
          กลับหน้า System Settings
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header (Corporate Light Theme) */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:border-none print:shadow-none">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Link
              href="/admin/settings"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-700 transition print:hidden"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับหน้า System Settings</span>
            </Link>
            <span className="text-slate-300 print:hidden">|</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>CIAM v{data?.framework_version || '2.17.0'} · Zero-Secrets Docs-as-Code</span>
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <Compass className="w-6 h-6 text-sky-600" />
            <span>System Blueprint (Admin Docs-as-Code)</span>
          </h1>
          <p className="text-xs text-slate-500">
            เอกสารสถาปัตยกรรมระบบ โฟลว์ธุรกิจ สารบัญฟังก์ชัน โครงสร้างฐานข้อมูล และข้อกำหนดสำหรับตรวจสอบ ISO 27001
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={fetchBlueprint}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>รีเฟรช</span>
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={exporting || !data}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'กำลังส่งออก...' : 'Export .md'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!data}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์ / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between print:hidden">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหา API, ตาราง, ชื่อฟังก์ชัน หรือข้อกำหนดใน Blueprint..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:border-sky-500 outline-none transition"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <button
            type="button"
            onClick={() => setSelectedId('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              selectedId === 'all'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            ทั้งหมด ({data?.sections.length || 0})
          </button>
          {data?.sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setSelectedId(sec.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                selectedId === sec.id
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {sec.filename.replace('.md', '')}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center text-xs text-slate-500">
          กำลังโหลดเอกสาร System Blueprint จากเซิร์ฟเวอร์...
        </div>
      ) : error ? (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-xs text-rose-700 font-semibold">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* TOC Sidebar */}
          <aside className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2 lg:sticky lg:top-6 print:hidden">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 pb-2 border-b border-slate-100">
              <BookOpen className="w-4 h-4 text-sky-600" />
              <span>สารบัญเอกสาร (TOC)</span>
            </div>
            <div className="space-y-1">
              {data?.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSelectedId(sec.id)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs transition flex items-start justify-between gap-2 cursor-pointer ${
                    selectedId === sec.id
                      ? 'bg-sky-50 text-sky-800 font-bold border border-sky-200'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="leading-snug">{sec.title}</span>
                  <span className="text-[10px] text-slate-400 shrink-0">{sec.line_count}L</span>
                </button>
              ))}
            </div>
          </aside>

          {/* Sections Content */}
          <div className="lg:col-span-3 space-y-6 print:col-span-4">
            {filteredSections.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center text-xs text-slate-500">
                ไม่พบเนื้อหาที่ตรงกับคำค้นหา &ldquo;{searchQuery}&rdquo;
              </div>
            ) : (
              filteredSections.map((sec) => (
                <section
                  key={sec.id}
                  className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm print:shadow-none print:break-inside-avoid"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-sky-600" />
                      <span className="text-xs font-mono font-bold text-slate-500">
                        docs/blueprint/{sec.filename}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      {sec.has_mermaid && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                          Mermaid
                        </span>
                      )}
                      <span>{sec.line_count} บรรทัด</span>
                    </div>
                  </div>
                  <BlueprintMarkdownViewer markdown={sec.content} searchQuery={searchQuery} />
                </section>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
