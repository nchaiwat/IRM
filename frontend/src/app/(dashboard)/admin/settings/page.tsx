'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth, getLandingPage } from '@/lib/auth-context';
import { SystemSetting } from '@/types';
import {
  Settings,
  Save,
  CheckCircle2,
  AlertCircle,
  Mail,
  Clock,
  Server,
  Send,
  RefreshCw,
  Download,
  Copy,
  Check,
  Code,
  Key,
  ShieldCheck,
  Cpu,
  FileCode,
  Eye,
  EyeOff,
  Building2,
  X,
  Activity,
  FileJson,
  ExternalLink,
  Zap,
  AlertTriangle,
  Trash2,
  Globe,
  Bot,
  Sparkles,
  Compass,
} from 'lucide-react';

function formatDateThai(dateStr?: string | null) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
  } catch {
    return dateStr;
  }
}

export default function SettingsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const isStrictAdmin = Boolean(
    user &&
      (user.username?.toLowerCase() === 'admin' ||
        ['admin', 'super_admin', 'super admin'].includes(
          (user.group_name || '').toLowerCase()
        ))
  );
  const isBlueprintAdmin = Boolean(
    isStrictAdmin || (user && (user.group_name || '').toLowerCase() === 'auditor')
  );
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [testingMorningSummary, setTestingMorningSummary] = useState(false);
  const [testingSap, setTestingSap] = useState(false);
  const [syncingSap, setSyncingSap] = useState(false);
  const [testEmailRecipient, setTestEmailRecipient] = useState('');
  const [puTestEmailRecipient, setPuTestEmailRecipient] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [testingPuRemind, setTestingPuRemind] = useState(false);
  const [sendingPuRemindManual, setSendingPuRemindManual] = useState(false);
  const [purgingLogs, setPurgingLogs] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Active Directory (AD) State
  const [showAdTestModal, setShowAdTestModal] = useState(false);
  const [adTestUsername, setAdTestUsername] = useState('');
  const [adTestPassword, setAdTestPassword] = useState('');
  const [testingAd, setTestingAd] = useState(false);
  const [adTestResult, setAdTestResult] = useState<{ success: boolean; message: string; data?: any } | null>(null);
  const [showSecretKey, setShowSecretKey] = useState(false);

  // SAP Agent State
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [regeneratingToken, setRegeneratingToken] = useState(false);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [generatedScriptCode, setGeneratedScriptCode] = useState('');
  const [loadingScript, setLoadingScript] = useState(false);

  const [currentOrigin, setCurrentOrigin] = useState('https://irm.windowasia.com');

  // Central Management API State
  const [copiedMgmtKey, setCopiedMgmtKey] = useState(false);
  const [regeneratingMgmtKey, setRegeneratingMgmtKey] = useState(false);

  // External APIs Health & Status State
  const [apiStatus, setApiStatus] = useState<any>(null);
  const [checkingApiStatus, setCheckingApiStatus] = useState(false);
  const [copiedQmsKey, setCopiedQmsKey] = useState(false);
  const [regeneratingQmsKey, setRegeneratingQmsKey] = useState(false);

  // Telegram Inbound DM & Webhook State
  const [userList, setUserList] = useState<{ id: number; username: string; full_name: string; telegram_chat_id?: string | null; allowed_item_groups?: string | null }[]>([]);
  const [selectedTestUserId, setSelectedTestUserId] = useState<number | ''>('');
  const [testInboundChatId, setTestInboundChatId] = useState('');
  const [testingInboundDm, setTestingInboundDm] = useState(false);
  const [registeringWebhook, setRegisteringWebhook] = useState(false);
  const [webhookInfo, setWebhookInfo] = useState<any>(null);

  // Eye/EyeOff visibility toggles for sensitive secret fields
  const [showIngestToken, setShowIngestToken] = useState(false);
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [showBotToken, setShowBotToken] = useState(false);
  const [showSapPass, setShowSapPass] = useState(false);
  const [showCiamSecret, setShowCiamSecret] = useState(false);
  const [showMgmtKey, setShowMgmtKey] = useState(false);
  const [showQmsKey, setShowQmsKey] = useState(false);
  const [showAiKey, setShowAiKey] = useState(false);

  // Central IAM SSO State
  const [ciamSettings, setCiamSettings] = useState<{
    ciam_base_url: string;
    ciam_client_id: string;
    ciam_client_secret?: string;
    ciam_client_secret_masked: string;
    ciam_sso_enabled: boolean;
    ciam_log_shipping_enabled: boolean;
    ciam_break_glass_active: boolean;
    ciam_ad_gateway_url: string;
    ciam_auto_provision_group: string;
    ciam_session_ttl_minutes: number;
    ciam_idle_timeout_minutes: number;
    ciam_idle_warning_seconds: number;
    ciam_allowed_ips?: string;
    updated_at?: string | null;
  }>({
    ciam_base_url: 'https://ciam.windowasia.com',
    ciam_client_id: 'irm-spoke-client',
    ciam_client_secret: '',
    ciam_client_secret_masked: 'sec_****2026',
    ciam_sso_enabled: true,
    ciam_log_shipping_enabled: true,
    ciam_break_glass_active: false,
    ciam_ad_gateway_url: 'http://192.168.12.11:3100',
    ciam_auto_provision_group: 'PU User',
    ciam_session_ttl_minutes: 480,
    ciam_idle_timeout_minutes: 30,
    ciam_idle_warning_seconds: 60,
    ciam_allowed_ips: '',
  });
  const [editingSecret, setEditingSecret] = useState(false);
  const [newClientSecret, setNewClientSecret] = useState('');
  const [testingCiam, setTestingCiam] = useState(false);
  const [ciamTestResult, setCiamTestResult] = useState<{
    status: string;
    latency_ms?: number;
    ciam_issuer?: string;
    jwks_uri?: string;
    keys_found?: number;
    key_id?: string;
    message?: string;
  } | null>(null);
  const [togglingBreakGlass, setTogglingBreakGlass] = useState(false);
  const [testingLogIngest, setTestingLogIngest] = useState(false);
  const [logIngestTestResult, setLogIngestTestResult] = useState<{
    status: string;
    http_status?: number;
    latency_ms?: number;
    endpoint?: string;
    message?: string;
  } | null>(null);
  const [groupList, setGroupList] = useState<{ id: number; name: string }[]>([]);
  const [savingCiam, setSavingCiam] = useState(false);

  // AI Copilot & MCP Tools State (v2.8.0)
  const [aiSettings, setAiSettings] = useState<{
    ai_copilot_enabled: boolean;
    provider: string;
    model: string;
    has_api_key: boolean;
    api_key?: string;
    api_key_masked?: string | null;
    base_url?: string;
    system_prompt?: string;
    allow_mcp_tools: boolean;
    updated_at?: string | null;
  }>({
    ai_copilot_enabled: false,
    provider: 'google',
    model: 'gemini-2.5-flash',
    has_api_key: false,
    api_key: '',
    api_key_masked: '',
    base_url: '',
    system_prompt: '',
    allow_mcp_tools: true,
  });
  const [editingAiKey, setEditingAiKey] = useState(false);
  const [newAiKey, setNewAiKey] = useState('');
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{
    status: string;
    latency_ms?: number;
    provider?: string;
    model?: string;
    message?: string;
  } | null>(null);
  const [savingAi, setSavingAi] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (!isStrictAdmin) {
      setLoading(false);
      router.replace(getLandingPage(user));
      return;
    }
    if (typeof window !== 'undefined') {
      setCurrentOrigin(window.location.origin);
    }
    fetchSettings();
    fetchApiStatus();
    fetchUsers();
    fetchCiamSettings();
    fetchAiSettings();
    fetchGroups();
  }, [user, isStrictAdmin, router]);

  const fetchAiSettings = async () => {
    try {
      const res = await api.get('/api/settings/ai');
      if (res.data) {
        setAiSettings({
          ai_copilot_enabled: Boolean(res.data.ai_copilot_enabled),
          provider: res.data.provider || 'google',
          model: res.data.model || 'gemini-2.5-flash',
          has_api_key: Boolean(res.data.has_api_key),
          api_key: res.data.api_key || '',
          api_key_masked: res.data.api_key_masked || '',
          base_url: res.data.base_url || '',
          system_prompt: res.data.system_prompt || '',
          allow_mcp_tools: res.data.allow_mcp_tools !== false,
          updated_at: res.data.updated_at || null,
        });
      }
    } catch (err) {
      console.error('Failed to fetch AI settings:', err);
    }
  };

  const handleTestAiConnection = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const payload: any = {
        ai_provider: aiSettings.provider,
        ai_model: aiSettings.model,
        ai_base_url: aiSettings.base_url,
      };
      if (editingAiKey && newAiKey.trim()) {
        payload.ai_api_key = newAiKey.trim();
      }
      const res = await api.post('/api/settings/ai/test', payload);
      setAiTestResult(res.data);
    } catch (err: any) {
      setAiTestResult({
        status: 'failed',
        message: err.response?.data?.detail || err.message || 'ทดสอบการเชื่อมต่อ AI ล้มเหลว',
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleSaveAiSettings = async () => {
    setSavingAi(true);
    setMessage(null);
    try {
      const payload: any = {
        ai_copilot_enabled: aiSettings.ai_copilot_enabled,
        ai_provider: aiSettings.provider,
        ai_model: aiSettings.model,
        ai_base_url: aiSettings.base_url,
        ai_system_prompt: aiSettings.system_prompt,
        ai_allow_mcp_tools: aiSettings.allow_mcp_tools,
      };
      if (editingAiKey && newAiKey.trim()) {
        payload.ai_api_key = newAiKey.trim();
      }
      const res = await api.put('/api/settings/ai', payload);
      if (res.data?.settings) {
        setAiSettings((prev) => ({
          ...prev,
          ai_copilot_enabled: Boolean(res.data.settings.ai_copilot_enabled),
          provider: res.data.settings.provider || prev.provider,
          model: res.data.settings.model || prev.model,
          has_api_key: Boolean(res.data.settings.has_api_key),
          api_key: res.data.settings.api_key || (newAiKey.trim() || prev.api_key || ''),
          api_key_masked: res.data.settings.api_key_masked || '',
          base_url: res.data.settings.base_url || '',
          system_prompt: res.data.settings.system_prompt || '',
          allow_mcp_tools: res.data.settings.allow_mcp_tools !== false,
          updated_at: res.data.settings.updated_at || null,
        }));
      }
      setEditingAiKey(false);
      setNewAiKey('');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('irm_ai_settings_updated', {
            detail: { enabled: Boolean(aiSettings.ai_copilot_enabled) },
          })
        );
      }
      setMessage({ type: 'success', text: 'บันทึกการตั้งค่า AI Copilot สำเร็จเรียบร้อยแล้ว' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'บันทึกการตั้งค่า AI Copilot ล้มเหลว' });
    } finally {
      setSavingAi(false);
    }
  };

  const fetchCiamSettings = async () => {
    try {
      const res = await api.get('/api/settings/ciam-sso');
      if (res.data?.settings) {
        setCiamSettings((prev) => ({
          ...prev,
          ...res.data.settings,
          ciam_log_shipping_enabled: res.data.settings.ciam_log_shipping_enabled !== false,
          ciam_idle_timeout_minutes: res.data.settings.ciam_idle_timeout_minutes ?? 30,
          ciam_idle_warning_seconds: res.data.settings.ciam_idle_warning_seconds ?? 60,
        }));
        setSettings((prev) => ({
          ...prev,
          ciam_sso_enabled: res.data.settings.ciam_sso_enabled ? 'true' : 'false',
          ciam_log_shipping_enabled: res.data.settings.ciam_log_shipping_enabled !== false ? 'true' : 'false',
          ciam_break_glass_active: res.data.settings.ciam_break_glass_active ? 'true' : 'false',
        }));
      }
    } catch (err) {
      console.error('Failed to fetch CIAM SSO settings:', err);
    }
  };

  const fetchGroups = async () => {
    try {
      const res = await api.get('/api/groups');
      setGroupList(res.data || []);
    } catch (err) {
      console.error('Failed to fetch groups:', err);
    }
  };

  const handleTestCiamConnection = async () => {
    setTestingCiam(true);
    setCiamTestResult(null);
    try {
      const res = await api.post('/api/settings/ciam-sso/test-connection', {
        ciam_base_url: ciamSettings.ciam_base_url,
      });
      setCiamTestResult(res.data);
    } catch (err: any) {
      setCiamTestResult({
        status: 'failed',
        message: err.response?.data?.detail || err.message || 'ทดสอบการเชื่อมต่อล้มเหลว',
      });
    } finally {
      setTestingCiam(false);
    }
  };

  const handleTestCiamLogIngest = async () => {
    setTestingLogIngest(true);
    setLogIngestTestResult(null);
    try {
      const res = await api.post('/api/settings/ciam-sso/test-log-ingest', {
        ciam_base_url: ciamSettings.ciam_base_url,
      });
      setLogIngestTestResult(res.data);
    } catch (err: any) {
      setLogIngestTestResult({
        status: 'failed',
        message: err.response?.data?.detail || err.message || 'ทดสอบส่ง Log ไปยัง Central IAM ล้มเหลว',
      });
    } finally {
      setTestingLogIngest(false);
    }
  };

  const handleSaveCiamSettings = async () => {
    setSavingCiam(true);
    setMessage(null);
    try {
      const payload: any = {
        ciam_base_url: ciamSettings.ciam_base_url,
        ciam_client_id: ciamSettings.ciam_client_id,
        ciam_sso_enabled: ciamSettings.ciam_sso_enabled,
        ciam_log_shipping_enabled: ciamSettings.ciam_log_shipping_enabled,
        ciam_break_glass_active: ciamSettings.ciam_break_glass_active,
        ciam_ad_gateway_url: ciamSettings.ciam_ad_gateway_url,
        ciam_auto_provision_group: ciamSettings.ciam_auto_provision_group,
        ciam_session_ttl_minutes: Number(ciamSettings.ciam_session_ttl_minutes) || 480,
        ciam_idle_timeout_minutes: Number(ciamSettings.ciam_idle_timeout_minutes) || 30,
        ciam_idle_warning_seconds: Number(ciamSettings.ciam_idle_warning_seconds) || 60,
        ciam_allowed_ips: ciamSettings.ciam_allowed_ips || '',
      };
      if (editingSecret && newClientSecret.trim()) {
        payload.ciam_client_secret = newClientSecret.trim();
      }
      const res = await api.put('/api/settings/ciam-sso', payload);
      if (res.data?.settings) {
        setCiamSettings((prev) => ({
          ...prev,
          ...res.data.settings,
          ciam_log_shipping_enabled: res.data.settings.ciam_log_shipping_enabled !== false,
          ciam_idle_timeout_minutes: res.data.settings.ciam_idle_timeout_minutes ?? 30,
          ciam_idle_warning_seconds: res.data.settings.ciam_idle_warning_seconds ?? 60,
        }));
        setSettings((prev) => ({
          ...prev,
          ciam_sso_enabled: res.data.settings.ciam_sso_enabled ? 'true' : 'false',
          ciam_log_shipping_enabled: res.data.settings.ciam_log_shipping_enabled !== false ? 'true' : 'false',
          ciam_break_glass_active: res.data.settings.ciam_break_glass_active ? 'true' : 'false',
        }));
      }
      setEditingSecret(false);
      setNewClientSecret('');
      setMessage({ type: 'success', text: 'บันทึกการตั้งค่า Central IAM SSO สำเร็จเรียบร้อยแล้ว' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'บันทึกการตั้งค่า Central IAM SSO ล้มเหลว' });
    } finally {
      setSavingCiam(false);
    }
  };

  const handleToggleBreakGlass = async (newActiveState: boolean) => {
    const actionText = newActiveState ? 'เปิดโหมดฉุกเฉิน (Break-Glass Active)' : 'ปิดโหมดฉุกเฉิน (กลับสู่ SSO ปกติ)';
    if (!confirm(`คุณต้องการ ${actionText} ใช่หรือไม่?\n\nเมื่อเปิดโหมดฉุกเฉิน พนักงานทุกคนจะต้องล็อกอินด้วยรหัสผ่าน Active Directory หรือ Local Admin`)) {
      return;
    }
    setTogglingBreakGlass(true);
    try {
      const res = await api.post('/api/auth/sso/break-glass-toggle', {
        break_glass_active: newActiveState,
        reason: newActiveState ? 'เปิดใช้งาน Break-Glass จากหน้า System Settings' : 'ปิด Break-Glass กลับสู่โหมด SSO ปกติ',
      });
      await fetchCiamSettings();
      setMessage({ type: 'success', text: res.data?.message || `สลับสถานะ Break-Glass สำเร็จ` });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'สลับโหมด Break-Glass ล้มเหลว' });
    } finally {
      setTogglingBreakGlass(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await api.get('/api/users');
      setUserList(res.data);
    } catch (err) {
      console.error('Failed to fetch users for test simulation:', err);
    }
  };

  const fetchApiStatus = async () => {
    setCheckingApiStatus(true);
    try {
      const res = await api.get('/api/settings/external-api-status');
      setApiStatus(res.data);
    } catch (err) {
      console.error('Failed to fetch external API status:', err);
    } finally {
      setCheckingApiStatus(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await api.get<SystemSetting[]>('/api/settings');
      const settingsMap: Record<string, string> = {};
      res.data.forEach((s) => {
        settingsMap[s.key] = s.value || '';
      });
      setSettings(settingsMap);
    } catch (err) {
      console.error('Failed to fetch settings:', err);
      setMessage({ type: 'error', text: 'ไม่สามารถโหลดข้อมูลการตั้งค่าได้' });
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    const payload = Object.entries(settings)
      .filter(([key]) => !key.startsWith('ciam_') && !key.startsWith('ai_'))
      .map(([key, value]) => ({
        key,
        value,
      }));

    try {
      await api.put('/api/settings', { settings: payload });
      setMessage({ type: 'success', text: 'บันทึกการตั้งค่าเรียบร้อยแล้ว' });
    } catch (err) {
      console.error('Failed to save settings:', err);
      setMessage({ type: 'error', text: 'เกิดข้อผิดพลาดในการบันทึกการตั้งค่า' });
    } finally {
      setSaving(false);
    }
  };

  const handleManualSyncSap = async () => {
    setSyncingSap(true);
    setMessage(null);
    try {
      const res = await api.post('/api/sap/sync-now');
      setMessage({ type: 'success', text: res.data.message || 'Sync ข้อมูลจาก SAP B1 สำเร็จเรียบร้อยแล้ว' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'เกิดข้อผิดพลาดในการ Sync ข้อมูลจาก SAP' });
    } finally {
      setSyncingSap(false);
    }
  };

  const handleTestTelegramGroup = async () => {
    setTestingTelegram(true);
    setMessage(null);
    try {
      const res = await api.post('/api/settings/test-telegram-group');
      setMessage({ type: 'success', text: res.data.message || 'ส่งข้อความทดสอบเข้ากลุ่ม Telegram สำเร็จแล้ว!' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'ส่งข้อความ Telegram ล้มเหลว' });
    } finally {
      setTestingTelegram(false);
    }
  };

  const handleTestMorningSummary = async () => {
    setTestingMorningSummary(true);
    setMessage(null);
    try {
      const res = await api.post('/api/settings/test-telegram-morning-summary');
      const successText = res.data.message || 'ส่งสรุปสถานะประจำวัน (Morning Summary) เข้า Telegram สำเร็จแล้ว!';
      setMessage({ type: 'success', text: successText });
      alert(`✅ ${successText}`);
    } catch (err: any) {
      const errText = err.response?.data?.detail || 'เกิดข้อผิดพลาดในการส่งสรุปสถานะประจำวัน Telegram';
      setMessage({ type: 'error', text: errText });
      alert(`❌ ${errText}`);
    } finally {
      setTestingMorningSummary(false);
    }
  };

  const handleTestInboundDm = async () => {
    setTestingInboundDm(true);
    setMessage(null);
    try {
      const res = await api.post<{ message: string; details?: any }>('/api/settings/test-telegram-inbound-dm', {
        user_id: selectedTestUserId ? Number(selectedTestUserId) : null,
        test_chat_id: testInboundChatId.trim() || null,
      });
      const successText = res.data.message || 'ส่งทดสอบ Telegram DM สำเร็จแล้ว!';
      setMessage({ type: 'success', text: successText });
      alert(`✅ ${successText}`);
    } catch (err: any) {
      let errText = 'เกิดข้อผิดพลาดในการทดสอบส่ง Telegram DM';
      const detail = err.response?.data?.detail;
      if (typeof detail === 'string') {
        errText = detail;
      } else if (Array.isArray(detail)) {
        errText = detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ');
      } else if (detail && typeof detail === 'object') {
        errText = JSON.stringify(detail);
      } else if (err.response?.data?.message) {
        errText = err.response.data.message;
      } else if (err.message) {
        errText = err.message;
      }
      setMessage({ type: 'error', text: errText });
      alert(`❌ ${errText}`);
    } finally {
      setTestingInboundDm(false);
    }
  };

  const handleRegisterWebhook = async () => {
    setRegisteringWebhook(true);
    try {
      const res = await api.post('/api/telegram/register-webhook');
      alert(`✅ ${res.data.message || 'ลงทะเบียน Webhook สำเร็จ'}`);
      handleFetchWebhookInfo();
    } catch (err: any) {
      alert(`❌ ${err.response?.data?.detail || 'เกิดข้อผิดพลาดในการลงทะเบียน Webhook'}`);
    } finally {
      setRegisteringWebhook(false);
    }
  };

  const handleFetchWebhookInfo = async () => {
    try {
      const res = await api.get('/api/telegram/webhook-info');
      setWebhookInfo(res.data.result || res.data);
    } catch (err) {
      console.error('Failed to fetch webhook info:', err);
    }
  };

  const handleTestSapConnection = async () => {
    setTestingSap(true);
    setMessage(null);
    try {
      const res = await api.post('/api/settings/test-sap-connection');
      setMessage({ type: 'success', text: res.data.message || 'เชื่อมต่อฐานข้อมูล SAP B1 สำเร็จแล้ว!' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'เชื่อมต่อ SAP B1 ล้มเหลว' });
    } finally {
      setTestingSap(false);
    }
  };

  const handleTestEmail = async () => {
    const emailToSend = testEmailRecipient.trim() || puTestEmailRecipient.trim();
    if (!emailToSend) {
      alert('⚠️ กรุณาระบุอีเมลผู้รับทดสอบในช่อง "อีเมลผู้รับทดสอบ" ก่อนกดส่ง');
      setMessage({ type: 'error', text: 'กรุณาระบุอีเมลผู้รับทดสอบก่อนกดส่ง' });
      return;
    }
    setTestingEmail(true);
    setMessage(null);
    try {
      const res = await api.post('/api/settings/test-email', {
        recipient_email: emailToSend,
        smtp_host: settings.smtp_host,
        smtp_port: parseInt(settings.smtp_port) || undefined,
        smtp_user: settings.smtp_user,
        smtp_password: settings.smtp_password,
      });
      const successText = res.data.message || 'ส่งอีเมลทดสอบเรียบร้อยแล้ว!';
      setMessage({ type: 'success', text: successText });
      alert(`✅ ${successText}`);
    } catch (err: any) {
      const errText = err.response?.data?.detail || 'การทดสอบส่งอีเมลล้มเหลว';
      setMessage({ type: 'error', text: errText });
      alert(`❌ ${errText}`);
    } finally {
      setTestingEmail(false);
    }
  };

  const handleTestPuRemindEmail = async () => {
    const emailToSend = puTestEmailRecipient.trim() || testEmailRecipient.trim();
    if (!emailToSend) {
      alert('⚠️ กรุณาระบุอีเมลผู้รับทดสอบในช่อง "อีเมลผู้รับทดสอบสรุปงาน" ด้านบนก่อนกดส่ง');
      setMessage({ type: 'error', text: 'กรุณาระบุอีเมลผู้รับทดสอบในช่อง "อีเมลผู้รับทดสอบสรุปงาน" ก่อนกดส่ง' });
      return;
    }
    setTestingPuRemind(true);
    setMessage(null);
    try {
      const res = await api.post<{ message: string; unconfirmed_items: number; today_deliveries: number }>('/api/settings/test-pu-remind-email', {
        recipient_email: emailToSend,
      });
      const successText = `${res.data.message} (ยังไม่ Confirm: ${res.data.unconfirmed_items} รายการ, ส่งวันนี้: ${res.data.today_deliveries} รายการ)`;
      setMessage({ type: 'success', text: successText });
      alert(`✅ ${successText}`);
    } catch (err: any) {
      const errText = err.response?.data?.detail || 'เกิดข้อผิดพลาดในการทดสอบส่งอีเมลสรุปงานจัดซื้อ';
      setMessage({ type: 'error', text: errText });
      alert(`❌ ${errText}`);
    } finally {
      setTestingPuRemind(false);
    }
  };

  const handleSendPuRemindNow = async () => {
    if (!confirm('คุณต้องการส่งอีเมลสรุปงานและไฟล์แนบ Excel ไปยังทีมจัดซื้อ (PU Users) ทุกท่านตอนนี้ใช่หรือไม่?')) {
      return;
    }
    setSendingPuRemindManual(true);
    setMessage(null);
    try {
      const res = await api.post<{
        message: string;
        sent_count: number;
        recipients: string[];
        unconfirmed_items: number;
        today_deliveries: number;
      }>('/api/settings/send-pu-remind-email-now');
      const successText = `${res.data.message} (ยังไม่ Confirm: ${res.data.unconfirmed_items} รายการ, ส่งวันนี้: ${res.data.today_deliveries} รายการ)`;
      setMessage({ type: 'success', text: successText });
      alert(`✅ ${successText}\n\nผู้รับ: ${res.data.recipients.join(', ')}`);
    } catch (err: any) {
      const errText = err.response?.data?.detail || 'เกิดข้อผิดพลาดในการส่งอีเมลสรุปงานจัดซื้อ';
      setMessage({ type: 'error', text: errText });
      alert(`❌ ${errText}`);
    } finally {
      setSendingPuRemindManual(false);
    }
  };

  const handlePurgeOldLogs = async () => {
    const days = Number(settings.log_retention_days) || 15;
    if (!confirm(`คุณต้องการสั่งลบ Transaction Logs ที่มีอายุเกิน ${days} วัน ออกจากฐานข้อมูลทันทีใช่หรือไม่?`)) {
      return;
    }
    setPurgingLogs(true);
    setMessage(null);
    try {
      const res = await api.post<{ message: string; deleted_count: number; retention_days: number }>('/api/settings/purge-old-logs', null, {
        params: { days },
      });
      setMessage({ type: 'success', text: res.data.message });
      alert(`✅ ${res.data.message}`);
    } catch (err: any) {
      const errText = err.response?.data?.detail || 'เกิดข้อผิดพลาดในการล้าง Transaction Logs';
      setMessage({ type: 'error', text: errText });
      alert(`❌ ${errText}`);
    } finally {
      setPurgingLogs(false);
    }
  };

  const handleTestAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adTestUsername.trim() || !adTestPassword) {
      alert('⚠️ กรุณากรอก Username และ Password สำหรับทดสอบเข้าสู่ระบบ AD');
      return;
    }
    setTestingAd(true);
    setAdTestResult(null);
    try {
      const res = await api.post('/api/settings/test-ad-connection', {
        username: adTestUsername.trim(),
        password: adTestPassword,
        gateway_url: settings.ad_gateway_url || '',
        app_id: settings.ad_app_id || '',
        secret_key: settings.ad_secret_key || '',
        forwarded_ip: settings.ad_forwarded_ip || '157.173.219.153',
      });
      setAdTestResult({
        success: true,
        message: res.data.message || 'ทดสอบยืนยันสิทธิ์กับ AD สำเร็จ',
        data: res.data.raw_response,
      });
    } catch (err: any) {
      setAdTestResult({
        success: false,
        message: err.response?.data?.detail || 'การทดสอบเชื่อมต่อ AD ล้มเหลว',
        data: err.response?.data,
      });
    } finally {
      setTestingAd(false);
    }
  };

  const handleRegenerateIngestToken = async () => {
    if (!confirm('คุณแน่ใจหรือไม่ว่าต้องการสุ่มสร้าง Ingest Secret Token ใหม่? (สคริปต์ที่รันอยู่บน On-Premise จะต้องอัปเดต Token ใหม่ด้วย)')) {
      return;
    }
    setRegeneratingToken(true);
    try {
      const res = await api.post('/api/sap/regenerate-ingest-token');
      setSettings((prev) => ({ ...prev, sap_ingest_token: res.data.ingest_token }));
      setMessage({ type: 'success', text: 'สร้าง Ingest Secret Token ใหม่สำเร็จเรียบร้อยแล้ว' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'สร้าง Ingest Token ล้มเหลว' });
    } finally {
      setRegeneratingToken(false);
    }
  };

  const handleRegenerateMgmtKey = async () => {
    if (!confirm('คุณแน่ใจหรือไม่ว่าต้องการสร้าง Central Management API Key ใหม่? (ระบบส่วนกลางจะต้องเปลี่ยน Key ใหม่ตามด้วย)')) {
      return;
    }
    setRegeneratingMgmtKey(true);
    try {
      const res = await api.post('/api/settings/regenerate-management-api-key');
      setSettings((prev) => ({ ...prev, management_api_key: res.data.management_api_key }));
      setMessage({ type: 'success', text: 'สร้าง Central Management API Key ใหม่สำเร็จแล้ว' });
      fetchApiStatus();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'สร้าง Management API Key ล้มเหลว' });
    } finally {
      setRegeneratingMgmtKey(false);
    }
  };

  const handleRegenerateQmsKey = async () => {
    if (!confirm('คุณแน่ใจหรือไม่ว่าต้องการสร้าง QMS API Key ใหม่? (ระบบ QMS จะต้องเปลี่ยน Key ในการเชื่อมต่อตามด้วย)')) {
      return;
    }
    setRegeneratingQmsKey(true);
    try {
      const res = await api.post('/api/settings/regenerate-qms-api-key');
      setSettings((prev) => ({ ...prev, qms_api_key: res.data.qms_api_key }));
      setMessage({ type: 'success', text: 'สร้าง QMS API Key ใหม่สำเร็จแล้ว' });
      fetchApiStatus();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.detail || 'สร้าง QMS API Key ล้มเหลว' });
    } finally {
      setRegeneratingQmsKey(false);
    }
  };

  const handleDownloadAgentScript = async () => {
    try {
      const res = await api.get('/api/sap/generate-agent-script?download=true', { responseType: 'blob' });
      
      // Extract filename from header if available
      let filename = `irm_agent_sync_v${Number(settings.sap_agent_version || 1) + 1}.py`;
      const disposition = res.headers['content-disposition'];
      if (disposition && disposition.includes('filename=')) {
        filename = disposition.split('filename=')[1].replace(/["']/g, '').trim();
      }

      const blob = new Blob([res.data], { type: 'text/x-python' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      setMessage({ type: 'success', text: `ดาวน์โหลดไฟล์ ${filename} เรียบร้อยแล้ว (บันทึกประวัติ Version ลง Transaction Log)` });
      fetchSettings(); // Refresh settings to show incremented version
    } catch (err) {
      console.error('Download script error:', err);
      setMessage({ type: 'error', text: 'ไม่สามารถดาวน์โหลด Script ได้' });
    }
  };

  const handleViewOrCopyScript = async (onlyCopy = false) => {
    setLoadingScript(true);
    try {
      const res = await api.get<{ script: string; filename: string; version: string; ingest_url: string; ingest_token: string }>('/api/sap/generate-agent-script');
      setGeneratedScriptCode(res.data.script);
      const fname = res.data.filename || `irm_agent_sync_v${settings.sap_agent_version || '1'}.py`;
      if (onlyCopy) {
        navigator.clipboard.writeText(res.data.script);
        setCopiedScript(true);
        setTimeout(() => setCopiedScript(false), 2500);
        setMessage({ type: 'success', text: `คัดลอกโค้ด ${fname} ลง Clipboard แล้ว!` });
      } else {
        setShowCodeModal(true);
      }
    } catch (err) {
      console.error('Fetch script error:', err);
      setMessage({ type: 'error', text: 'ไม่สามารถดึงข้อมูล Script ได้' });
    } finally {
      setLoadingScript(false);
    }
  };

  const currentAgentVer = settings.sap_agent_version || '1';
  const currentAgentFilename = `irm_agent_sync_v${currentAgentVer}.py`;
  const ingestEndpointUrl = `${currentOrigin}/api/sap/inbound-push`;
  const currentToken = settings.sap_ingest_token || 'tok_irm_ingest_sec_8a39f029b4c12e87';

  if (user && !isStrictAdmin) {
    return null;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500">
        <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mr-3"></div>
        <span>กำลังโหลดการตั้งค่า...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full pb-16">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight flex items-center gap-2.5">
            <Settings className="w-7 h-7 text-sky-600" />
            <span>ตั้งค่าระบบ (System Setting)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            กำหนดค่าการส่งอีเมล (SMTP), Telegram Bot, SAP B1 Read-Only Connection, Ingest Agent สำหรับ On-Premise, และรอบเวลา Sync อัตโนมัติ
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          type="button"
          className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white font-bold text-sm rounded-xl shadow-lg shadow-sky-500/20 transition disabled:opacity-50"
        >
          {saving ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าทั้งหมด'}</span>
        </button>
      </div>

      {/* Quick Jump Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200">
        <a
          href="#sec-agent"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
        >
          <Cpu className="w-4 h-4 text-indigo-600" />
          <span>1. SAP On-Premise Agent</span>
        </a>
        <a
          href="#sec-email"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
        >
          <Mail className="w-4 h-4 text-sky-600" />
          <span>2. การส่งอีเมล (SMTP)</span>
        </a>
        <a
          href="#sec-telegram"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
        >
          <Send className="w-4 h-4 text-sky-500" />
          <span>3. Telegram Bot & Group</span>
        </a>
        <a
          href="#sec-schedule"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
        >
          <Clock className="w-4 h-4 text-amber-600" />
          <span>4. รอบเวลาและวันส่งแจ้งเตือน</span>
        </a>
        <a
          href="#sec-sap-sql"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
        >
          <Server className="w-4 h-4 text-emerald-600" />
          <span>5. SAP B1 MS SQL</span>
        </a>
        <a
          href="#sec-ciam-sso"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
        >
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>6. Central IAM SSO</span>
        </a>
        <a
          href="#sec-central-iam"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
        >
          <Key className="w-4 h-4 text-emerald-600" />
          <span>7. Central IAM API (SCIM)</span>
        </a>
        <a
          href="#sec-qms-api"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
        >
          <FileJson className="w-4 h-4 text-teal-600" />
          <span>8. QMS Integration API</span>
        </a>
        <a
          href="#sec-ai-copilot"
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-purple-50 hover:text-purple-700 hover:border-purple-300 transition shadow-sm whitespace-nowrap"
        >
          <Bot className="w-4 h-4 text-purple-600" />
          <span>9. In-App AI Copilot</span>
        </a>
        {isBlueprintAdmin && (
          <Link
            href="/admin/settings/blueprint"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 transition shadow-sm whitespace-nowrap"
          >
            <Compass className="w-4 h-4 text-sky-600" />
            <span>10. System Blueprint (Admin)</span>
          </Link>
        )}
      </div>

      {/* Alert Message */}
      {message && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-3 text-xs font-semibold animate-fadeIn ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* ================================================================= */}
        {/* Section 1: SAP On-Premise Outbound Sync Agent (NEW FEATURE)      */}
        {/* ================================================================= */}
        <div className="bg-gradient-to-br from-white to-slate-50 rounded-2xl p-6 border-2 border-sky-200 shadow-md space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-sky-100 gap-3">
            <div className="flex items-center gap-2.5 text-slate-800 font-bold text-lg">
              <Cpu className="w-6 h-6 text-sky-600" />
              <div>
                <span>1. SAP On-Premise Sync Agent ({currentAgentFilename})</span>
                <span className="ml-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-700 border border-sky-200 uppercase tracking-wider">
                  Recommended for VPS
                </span>
                <span className="ml-2 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-mono font-bold">
                  v{currentAgentVer}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadAgentScript}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-md shadow-sky-600/20 transition-all"
                title={`ดาวน์โหลดไฟล์ ${currentAgentFilename} พร้อมคอนฟิก`}
              >
                <Download className="w-4 h-4" />
                <span>ดาวน์โหลด Script ({`irm_agent_sync_v${Number(currentAgentVer) + 1}.py`})</span>
              </button>

              <button
                type="button"
                onClick={() => handleViewOrCopyScript(false)}
                disabled={loadingScript}
                className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold text-xs rounded-xl transition shadow-sm"
              >
                <Eye className="w-4 h-4 text-slate-500" />
                <span>ดูโค้ด Script</span>
              </button>
            </div>
          </div>

          <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl p-4 text-xs text-sky-900 leading-relaxed space-y-1.5">
            <p className="font-bold flex items-center gap-1.5 text-sky-800">
              <ShieldCheck className="w-4 h-4 text-sky-600" />
              <span>สถาปัตยกรรม Outbound HTTPS Push (ปลอดภัย 100% โดยไม่ต้องแก้ Firewall หรือเปิด Inbound Port ที่โรงงาน):</span>
            </p>
            <p className="text-slate-600">
              นำไฟล์ <code className="px-1.5 py-0.5 bg-white border border-sky-200 rounded font-mono font-bold text-sky-700">{currentAgentFilename}</code> ไปวางบน Server ในโรงงาน (On-Premise) ที่เชื่อมต่อกับ SAP B1 SQL Server ได้ สคริปต์จะคิวรีข้อมูล PO ตาม 7 กลุ่มสินค้า และยิงข้อมูลออกมาหา IRM บน VPS Hostinger ทางพอร์ต HTTPS (443) โดยอัตโนมัติ พร้อมระบุ Version <code className="text-emerald-700 font-bold">v{currentAgentVer}</code> ให้ระบบบันทึก Log ตรงกัน
            </p>
          </div>

          {/* Endpoint URL & Secret Key */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                🌐 Ingest API Endpoint (เป้าหมายบน VPS Hostinger)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={ingestEndpointUrl}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-700 select-all outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(ingestEndpointUrl);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 2000);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                  title="คัดลอก Endpoint URL"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                </button>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-500" />
                  <span>Secret Ingest Token (X-IRM-Ingest-Key)</span>
                </label>
                <button
                  type="button"
                  onClick={handleRegenerateIngestToken}
                  disabled={regeneratingToken}
                  className="text-[11px] text-sky-600 hover:text-sky-800 font-semibold flex items-center gap-1 transition"
                >
                  <RefreshCw className={`w-3 h-3 ${regeneratingToken ? 'animate-spin' : ''}`} />
                  <span>สุ่มสร้าง Token ใหม่</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type={showIngestToken ? 'text' : 'password'}
                    value={settings.sap_ingest_token || currentToken}
                    onChange={(e) => handleChange('sap_ingest_token', e.target.value)}
                    className="w-full px-3 py-2 pr-9 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 font-bold select-all outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowIngestToken(!showIngestToken)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
                    title={showIngestToken ? 'ซ่อน Token' : 'แสดง Token'}
                  >
                    {showIngestToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(settings.sap_ingest_token || currentToken);
                    setCopiedToken(true);
                    setTimeout(() => setCopiedToken(false), 2000);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                  title="คัดลอก Token"
                >
                  {copiedToken ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedToken ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Reference Schedule & Notice */}
          <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-4 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-bold text-amber-950">
                <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span>รอบเวลาแนะนำสำหรับตั้ง Task Scheduler (Reference Schedule):</span>
                <span className="px-2.5 py-0.5 rounded-md bg-amber-200/80 text-amber-900 font-extrabold text-xs font-mono">
                  {settings.sap_sync_time || '06:45'} น.
                </span>
              </div>
              <p className="text-amber-800/90 text-[11px] leading-relaxed">
                ไฟล์ Python ที่ดาวน์โหลดจะเป็น Script ชนิด <strong>Single-Run (รันครั้งเดียวจบ)</strong> โดยไม่มีการใส่เวลาไว้ในโค้ด เพื่อให้ Admin สามารถนำไปตั้งเวลาใน Windows Task Scheduler หรือ Linux Cron ตามรอบเวลาที่ต้องการได้อย่างอิสระ
              </p>
            </div>
            <div className="text-[11px] text-amber-700 bg-white/80 px-3 py-1.5 rounded-lg border border-amber-200 flex-shrink-0 font-medium">
              กำหนดเวลาหลักได้ที่หัวข้อ 4 ด้านล่าง
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 2: Email Configuration (SMTP)                            */}
        {/* ================================================================= */}
        <div id="sec-email" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 scroll-mt-6">
          {/* Implementation Safety Banner */}
          <div className="bg-red-50/90 border-2 border-red-200 rounded-xl p-4 flex items-start gap-3 text-xs text-red-900 shadow-sm">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-red-950 text-sm flex items-center gap-2">
                <span>🛡️ โหมดระงับการส่งอีเมลอัตโนมัติช่วง Implementation (Safe Guard Active)</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-200 text-red-900 uppercase">
                  LOCKED
                </span>
              </p>
              <p className="text-red-800 mt-1 leading-relaxed">
                ระบบได้ทำการ <strong>ระงับและล็อก (Hard-Lock) การส่งอีเมลอัตโนมัติหา Supplier ตามรอบ Schedule โดยเด็ดขาด</strong> เพื่อป้องกันไม่ให้มีการส่งอีเมลจริงหาคู่ค้าภายนอกในช่วงทดสอบและติดตั้งระบบ
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-base">
              <Mail className="w-5 h-5 text-sky-600" />
              <span>2. ตั้งค่าการส่งอีเมล (SMTP Config)</span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="email"
                placeholder="อีเมลผู้รับทดสอบ"
                value={testEmailRecipient}
                onChange={(e) => setTestEmailRecipient(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs outline-none focus:border-sky-500 w-44 font-semibold text-slate-800"
              />
              <button
                type="button"
                onClick={handleTestEmail}
                disabled={testingEmail}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-semibold text-xs rounded-lg transition disabled:opacity-50 cursor-pointer"
              >
                {testingEmail ? (
                  <div className="w-3.5 h-3.5 border-2 border-sky-600 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Mail className="w-3.5 h-3.5" />
                )}
                <span>ทดสอบส่ง Email</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Host</label>
              <input
                type="text"
                value={settings.smtp_host || ''}
                onChange={(e) => handleChange('smtp_host', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Port</label>
              <input
                type="text"
                value={settings.smtp_port || ''}
                onChange={(e) => handleChange('smtp_port', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sender Email</label>
              <input
                type="text"
                value={settings.smtp_user || ''}
                onChange={(e) => handleChange('smtp_user', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">SMTP Password / App Password</label>
                <button
                  type="button"
                  onClick={() => setShowSmtpPass(!showSmtpPass)}
                  className="text-[11px] text-sky-600 hover:text-sky-700 flex items-center gap-1 font-medium cursor-pointer"
                >
                  {showSmtpPass ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showSmtpPass ? 'ซ่อน' : 'แสดง'}</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showSmtpPass ? 'text' : 'password'}
                  value={settings.smtp_password || ''}
                  onChange={(e) => handleChange('smtp_password', e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Sub-Card: PU Reminder Email with Excel Attachment */}
          <div className="bg-sky-50/60 border border-sky-200/80 rounded-xl p-4 mt-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-sky-100">
              <div>
                <h4 className="text-xs font-bold text-sky-950 flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-sky-600" />
                  <span>ระบบส่งอีเมลสรุปงานและของส่งวันนี้ให้จัดซื้อ (PU Reminder Email with 2-Sheet Excel)</span>
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ระบบจะดึงอีเมลของผู้ใช้ทุกคนในกลุ่ม <strong>PU User</strong> จากระบบ User Management เพื่อส่งสรุปงานและไฟล์แนบ Excel 2 Sheet โดยอัตโนมัติตามเวลาที่กำหนด
                </p>
              </div>

              {/* Dedicated Test Email Input & Consistent Button */}
              <div className="flex items-center gap-2 flex-shrink-0">
                <input
                  type="email"
                  placeholder="อีเมลผู้รับทดสอบสรุปงาน"
                  value={puTestEmailRecipient}
                  onChange={(e) => setPuTestEmailRecipient(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-sky-500 w-48 font-semibold text-slate-800 shadow-2xs"
                />
                <button
                  type="button"
                  onClick={handleTestPuRemindEmail}
                  disabled={testingPuRemind}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-semibold text-xs rounded-lg transition disabled:opacity-50 shadow-2xs"
                >
                  {testingPuRemind ? (
                    <div className="w-3.5 h-3.5 border-2 border-sky-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  <span>ทดสอบส่งอีเมลสรุปงาน</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  สวิตช์เปิด/ปิดฟังก์ชันส่งอีเมลสรุปจัดซื้อ
                </label>
                <div className="flex items-center gap-2 p-2 bg-white border border-slate-300 rounded-lg">
                  <input
                    type="checkbox"
                    id="pu_remind_mail_enabled"
                    checked={settings.pu_remind_mail_enabled === 'true'}
                    onChange={(e) => handleChange('pu_remind_mail_enabled', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-sky-600 rounded focus:ring-sky-500"
                  />
                  <label htmlFor="pu_remind_mail_enabled" className="text-xs font-bold text-slate-800 cursor-pointer">
                    {settings.pu_remind_mail_enabled === 'true' ? '🟢 เปิดใช้งานส่งอีเมลอัตโนมัติ' : '⚪ ปิดใช้งาน (Disabled)'}
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เวลาส่งอีเมลสรุปประจำวัน (HH:MM)
                </label>
                <input
                  type="text"
                  value={settings.pu_remind_mail_time || '08:30'}
                  onChange={(e) => handleChange('pu_remind_mail_time', e.target.value)}
                  placeholder="08:30"
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-sky-500 outline-none font-mono"
                />
              </div>

              <div className="flex flex-col justify-end">
                <label className="block text-xs font-semibold text-slate-700 mb-1 opacity-0 hidden sm:block">
                  ส่งแบบ Manual
                </label>
                <button
                  type="button"
                  onClick={handleSendPuRemindNow}
                  disabled={sendingPuRemindManual}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white font-bold text-xs rounded-lg transition disabled:opacity-50 shadow-sm cursor-pointer h-[38px]"
                  title="สั่งส่งอีเมลสรุปงานและไฟล์แนบ Excel ไปยังทีมจัดซื้อทุกคนทันที"
                >
                  {sendingPuRemindManual ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{sendingPuRemindManual ? 'กำลังส่งสรุปงาน...' : 'ส่งทันที (Manual)'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 3: Telegram Bot Notification Configuration              */}
        {/* ================================================================= */}
        <div id="sec-telegram" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 scroll-mt-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-base">
              <Send className="w-5 h-5 text-sky-500" />
              <span>3. ตั้งค่าการแจ้งเตือน Telegram</span>
            </div>

            <button
              type="button"
              onClick={handleTestTelegramGroup}
              disabled={testingTelegram}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-semibold text-xs rounded-lg transition disabled:opacity-50"
            >
              {testingTelegram ? (
                <div className="w-3.5 h-3.5 border-2 border-sky-600 border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>ทดสอบส่งข้อความเข้ากลุ่ม Telegram</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">API Base URL</label>
              <input
                type="text"
                value={settings.telegram_api_url || 'https://api.telegram.org'}
                onChange={(e) => handleChange('telegram_api_url', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Bot Token ID</label>
                <button
                  type="button"
                  onClick={() => setShowBotToken(!showBotToken)}
                  className="text-[11px] text-sky-600 hover:text-sky-700 flex items-center gap-1 font-medium cursor-pointer"
                >
                  {showBotToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showBotToken ? 'ซ่อน' : 'แสดง'}</span>
                </button>
              </div>
              <input
                type={showBotToken ? 'text' : 'password'}
                value={settings.telegram_bot_token || ''}
                onChange={(e) => handleChange('telegram_bot_token', e.target.value)}
                placeholder="8231754616:AAHcITgZR6_Gc8XJx..."
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bot Username (ไม่มี @)</label>
              <input
                type="text"
                value={settings.telegram_bot_username || ''}
                onChange={(e) => handleChange('telegram_bot_username', e.target.value)}
                placeholder="PRORGBOT"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Group ID</label>
              <input
                type="text"
                value={settings.telegram_group_id || ''}
                onChange={(e) => handleChange('telegram_group_id', e.target.value)}
                placeholder="-5394050672"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>
          </div>

          {/* Sub-Card: Automated Webhook Sync & Deep Linking */}
          <div className="bg-gradient-to-r from-sky-50/90 via-white to-sky-50/50 border border-sky-200 rounded-xl p-4 mt-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                  <span className="text-base">🤖</span>
                  <span>ระบบ Webhook & Telegram Deep Linking (Automated User Sync)</span>
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  เชื่อมต่อ Telegram Bot API Webhook ไปยัง <code className="text-sky-700 bg-sky-100/70 px-1.5 py-0.5 rounded font-mono text-[10px]">https://irm.windowasia.com/api/telegram/webhook</code> เพื่อรองรับการสแกน QR Code แล้วผูก Chat ID ให้อัตโนมัติ
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRegisterWebhook}
                  disabled={registeringWebhook}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs rounded-lg shadow-xs transition disabled:opacity-50 cursor-pointer"
                  title="ลงทะเบียน Webhook ไปยัง Telegram Server"
                >
                  {registeringWebhook ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Globe className="w-3.5 h-3.5" />
                  )}
                  <span>ลงทะเบียน Webhook อัตโนมัติ</span>
                </button>

                <button
                  type="button"
                  onClick={handleFetchWebhookInfo}
                  className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-white rounded-lg border border-slate-200 transition cursor-pointer"
                  title="ตรวจสอบสถานะ Webhook ล่าสุด"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {webhookInfo && (
              <div className="bg-white/90 border border-sky-100 rounded-lg p-2.5 text-xs font-mono text-slate-700 space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-500 font-sans">Webhook URL:</span>
                  <span className="text-sky-800 font-bold truncate max-w-xs">{webhookInfo.url || 'ยังไม่ได้ตั้งค่า'}</span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-500 font-sans">Pending Updates:</span>
                  <span className="text-slate-800 font-bold">{webhookInfo.pending_update_count ?? 0} รายการ</span>
                </div>
                {webhookInfo.last_error_message && (
                  <div className="text-rose-600 text-[10px] pt-1 border-t border-rose-100">
                    ⚠️ ล่าสุดพบข้อผิดพลาด: {webhookInfo.last_error_message}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sub-Card: Telegram Morning Daily Briefing Schedule & Controls */}
          <div className="bg-gradient-to-br from-amber-50/80 via-sky-50/50 to-indigo-50/60 border border-amber-200/80 rounded-xl p-4 mt-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-amber-200/60">
              <div>
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <span className="text-base">🌅</span>
                  <span>รายงานสรุปสถานะระบบประจำวัน (Telegram Morning Daily Summary)</span>
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  รายงานสรุป 4 หมวด: สถานะ PO/Item ค้างส่ง, Item Master เพิ่มใหม่, Supplier Master และ History ปิดยอด
                </p>
              </div>

              {/* Dedicated Test Morning Summary Button */}
              <button
                type="button"
                onClick={handleTestMorningSummary}
                disabled={testingMorningSummary}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-semibold text-xs rounded-lg transition disabled:opacity-50 flex-shrink-0 cursor-pointer"
              >
                {testingMorningSummary ? (
                  <div className="w-3.5 h-3.5 border-2 border-sky-600 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>ทดสอบส่ง Morning Summary ทันที</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  สวิตช์เปิด/ปิดรายงานประจำวัน (Morning Summary)
                </label>
                <div className="flex items-center gap-2 p-2 bg-white border border-slate-300 rounded-lg">
                  <input
                    type="checkbox"
                    id="telegram_morning_summary_enabled"
                    checked={settings.telegram_morning_summary_enabled !== 'false'}
                    onChange={(e) => handleChange('telegram_morning_summary_enabled', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500"
                  />
                  <label htmlFor="telegram_morning_summary_enabled" className="text-xs font-bold text-slate-800 cursor-pointer">
                    {settings.telegram_morning_summary_enabled !== 'false' ? '🟢 เปิดใช้งานส่งแจ้งเตือนประจำวัน' : '⚪ ปิดใช้งาน (Disabled)'}
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เวลากำหนดส่งรายงานสรุปประจำวัน (HH:MM)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={settings.telegram_morning_summary_time || '08:00'}
                    onChange={(e) => handleChange('telegram_morning_summary_time', e.target.value)}
                    placeholder="08:00"
                    className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-amber-500 outline-none font-mono font-bold text-slate-800"
                  />
                  <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">น. (เวลาไทย)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-Card 2: Telegram Daily Inbound DM for Non-PU Staff (NEW FEATURE) */}
          <div className="bg-gradient-to-br from-sky-50/80 via-indigo-50/40 to-slate-50/80 border border-sky-200/90 rounded-xl p-4 mt-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-sky-200/60">
              <div>
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <span className="text-base">🚚</span>
                  <span>แจ้งเตือนยอดวัตถุดิบขาเข้าประจำวันรายบุคคล (Daily Inbound Telegram DM for Non-PU)</span>
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  ส่งสรุปสินค้าเข้าวันนี้ และ 3 วันข้างหน้า ตรงเข้า Telegram Chat ID ของแต่ละคนที่ดูแลกลุ่มสินค้านั้นๆ (กรองตาม Group ที่ตั้งใน User Management)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Master Switch: เปิด/ปิดการส่ง Telegram DM รายบุคคล (Safeguard ช่วง Implement)
                </label>
                <div className="flex items-center gap-2 p-2 bg-white border border-slate-300 rounded-lg">
                  <input
                    type="checkbox"
                    id="telegram_inbound_dm_enabled"
                    checked={settings.telegram_inbound_dm_enabled === 'true'}
                    onChange={(e) => handleChange('telegram_inbound_dm_enabled', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-sky-600 rounded focus:ring-sky-500"
                  />
                  <label htmlFor="telegram_inbound_dm_enabled" className="text-xs font-bold text-slate-800 cursor-pointer">
                    {settings.telegram_inbound_dm_enabled === 'true'
                      ? '🟢 เปิดใช้งานส่ง Telegram DM อัตโนมัติ'
                      : '⚪ ปิดใช้งาน (Disabled - Safeguard ช่วง Implement)'}
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  เวลากำหนดส่ง Telegram DM ประจำวัน (HH:MM)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={settings.telegram_inbound_dm_time || '07:30'}
                    onChange={(e) => handleChange('telegram_inbound_dm_time', e.target.value)}
                    placeholder="07:30"
                    className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-sky-500 outline-none font-mono font-bold text-slate-800"
                  />
                  <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">น. (เวลาไทย)</span>
                </div>
              </div>
            </div>

            {/* Test Inbound DM Simulation Bar */}
            <div className="mt-3 pt-3 border-t border-sky-100 bg-white/80 p-3 rounded-xl border border-sky-200/60 space-y-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-sky-600" />
                <span>จำลองการส่งทดสอบ (Test Simulation)</span>
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 font-semibold mb-1">เลือกผู้ใช้เพื่อดึงกลุ่มสินค้า:</label>
                  <select
                    value={selectedTestUserId}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : '';
                      setSelectedTestUserId(val);
                      const found = userList.find((u) => u.id === val);
                      if (found?.telegram_chat_id) {
                        setTestInboundChatId(found.telegram_chat_id);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-sky-500"
                  >
                    <option value="">-- ตัวฉันเอง (Admin) --</option>
                    {userList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.allowed_item_groups || '*'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 font-semibold mb-1">Chat ID ผู้รับทดสอบ:</label>
                  <input
                    type="text"
                    value={testInboundChatId}
                    onChange={(e) => setTestInboundChatId(e.target.value)}
                    placeholder="เช่น 123456789"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-sky-500 font-mono"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleTestInboundDm}
                    disabled={testingInboundDm}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs rounded-lg transition disabled:opacity-50 shadow-2xs cursor-pointer h-[32px]"
                  >
                    {testingInboundDm ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>🚀 ทดสอบส่ง DM จำลอง</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 4: Schedule Settings                                     */}
        {/* ================================================================= */}
        <div id="sec-schedule" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 scroll-mt-6">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-800 font-bold text-base">
            <Clock className="w-5 h-5 text-indigo-600" />
            <span>4. กำหนดรอบเวลาและวันส่งแจ้งเตือน</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">เวลาส่ง Email/Telegram (HH:MM)</label>
              <input
                type="text"
                value={settings.mail_send_time || '08:00'}
                onChange={(e) => handleChange('mail_send_time', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">เวลา Sync ข้อมูล SAP (HH:MM)</label>
              <input
                type="text"
                value={settings.sap_sync_time || '06:45'}
                onChange={(e) => handleChange('sap_sync_time', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ระยะเวลาเก็บประวัติ PO (วัน)</label>
              <input
                type="number"
                value={settings.history_retention_days ?? ''}
                onChange={(e) => handleChange('history_retention_days', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                สวิตช์ส่ง Email อัตโนมัติ (Schedule)
              </label>
              <div className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded-lg">
                <input
                  type="checkbox"
                  id="mail_schedule_enabled"
                  checked={settings.mail_schedule_enabled === 'true'}
                  onChange={(e) => handleChange('mail_schedule_enabled', e.target.checked ? 'true' : 'false')}
                  className="w-4 h-4 text-red-600 rounded focus:ring-red-500"
                />
                <label htmlFor="mail_schedule_enabled" className="text-xs font-bold text-red-800 cursor-pointer">
                  {settings.mail_schedule_enabled === 'true' ? '🟢 เปิดใช้งาน' : '🛑 ระงับ (ช่วง Implement)'}
                </label>
              </div>
            </div>
          </div>

          {/* Sub-Card: Transaction Logs Retention & Storage Policy */}
          <div className="bg-gradient-to-br from-slate-50 via-sky-50/40 to-slate-100/60 border border-slate-200 rounded-xl p-4 mt-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-sky-600" />
                  <span>กำหนดระยะเวลาจัดเก็บและแสดงผล Transaction Logs (Log Retention Policy)</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-700 border border-sky-200">
                    Default 15 วัน
                  </span>
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ระบบจะแสดงผลและจัดเก็บข้อมูล Log ย้อนหลังตามจำนวนวันที่กำหนด โดยรายการที่เก่ากว่ากำหนดจะถูกลบออกจากระบบอัตโนมัติทุกวัน เพื่อประหยัดพื้นที่จัดเก็บข้อมูล
                </p>
              </div>

              <button
                type="button"
                onClick={handlePurgeOldLogs}
                disabled={purgingLogs}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold text-xs rounded-lg transition disabled:opacity-50 flex-shrink-0 cursor-pointer"
                title="สั่งลบ Transaction Logs ที่มีอายุเกินจำนวนวันที่กำหนดทันที"
              >
                {purgingLogs ? (
                  <div className="w-3.5 h-3.5 border-2 border-red-600 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>ล้าง Log เก่ากว่ากำหนดทันที</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ระยะเวลาจัดเก็บและแสดงผล Log (วัน)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={settings.log_retention_days ?? '15'}
                    onChange={(e) => handleChange('log_retention_days', e.target.value)}
                    placeholder="15"
                    className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:ring-1 focus:ring-sky-500 outline-none font-bold text-slate-800"
                  />
                  <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">วัน (Default: 15)</span>
                </div>
              </div>

              <div className="flex items-center">
                <p className="text-[11px] text-slate-500 leading-relaxed bg-white p-2.5 rounded-lg border border-slate-200 w-full">
                  💡 <span className="font-semibold text-slate-700">คำแนะนำ:</span> ทุกวันเวลา 00:30 น. ระบบ Background Scheduler จะตรวจสอบและล้าง Log ที่เก่ากว่า <strong className="text-slate-800">{settings.log_retention_days || 15} วัน</strong> ออกจากฐานข้อมูล PostgreSQL โดยอัตโนมัติ
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 5: SAP Connection Credentials (For Script Generation)    */}
        {/* ================================================================= */}
        <div id="sec-sap-sql" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 scroll-mt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-base">
              <Server className="w-5 h-5 text-emerald-600" />
              <span>5. กำหนดค่าการเชื่อมต่อ SAP B1 MS SQL On-Premise</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SAP Host / IP *</label>
              <input
                type="text"
                value={settings.sap_host || 'wa-dbs2.wa.net'}
                onChange={(e) => handleChange('sap_host', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SAP Port *</label>
              <input
                type="text"
                value={settings.sap_port || '1433'}
                onChange={(e) => handleChange('sap_port', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SAP Database Name *</label>
              <input
                type="text"
                value={settings.sap_database || 'SBO_COMPANY_DB'}
                onChange={(e) => handleChange('sap_database', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SQL Read-Only Username *</label>
              <input
                type="text"
                value={settings.sap_user || 'irm_readonly'}
                onChange={(e) => handleChange('sap_user', e.target.value)}
                placeholder="เช่น irm_readonly หรือ sa"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">SQL Read-Only Password *</label>
                <button
                  type="button"
                  onClick={() => setShowSapPass(!showSapPass)}
                  className="text-[11px] text-emerald-600 hover:text-emerald-700 flex items-center gap-1 font-medium cursor-pointer"
                >
                  {showSapPass ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showSapPass ? 'ซ่อน' : 'แสดง'}</span>
                </button>
              </div>
              <input
                type={showSapPass ? 'text' : 'password'}
                value={settings.sap_password || ''}
                onChange={(e) => handleChange('sap_password', e.target.value)}
                placeholder="รหัสผ่าน SQL Server"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SAP Item Groups (JSON Array) *</label>
              <input
                type="text"
                value={settings.sap_item_groups || '[113, 115]'}
                onChange={(e) => handleChange('sap_item_groups', e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 6: Active Directory (AD Sync Agent Gateway) Settings      */}
        {/* ================================================================= */}
        <div id="sec-ad-gateway" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 scroll-mt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-base">
              <Building2 className="w-5 h-5 text-indigo-600" />
              <span>6. ตั้งค่าการเชื่อมต่อ Active Directory (AD Sync Agent Gateway)</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAdTestResult(null);
                  setShowAdTestModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold text-xs rounded-lg transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                <span>ทดสอบการ Authen AD</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            กำหนดค่าการเชื่อมต่อระหว่างระบบ IRM กับ Identity Gateway (AD Sync Agent) เพื่อยืนยันรหัสผ่านของผู้ใช้ผ่าน Active Directory ภายในองค์กร
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                AD Gateway Endpoint URL *
              </label>
              <input
                type="text"
                value={settings.ad_gateway_url || ''}
                onChange={(e) => handleChange('ad_gateway_url', e.target.value)}
                placeholder="เช่น https://192.168.12.11:3100/api/v2/login"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">API Endpoint ตามข้อกำหนด (POST /api/v2/login ผ่าน HTTPS Port 3100)</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                App ID (app_id) *
              </label>
              <input
                type="text"
                value={settings.ad_app_id || ''}
                onChange={(e) => handleChange('ad_app_id', e.target.value)}
                placeholder="Registered ID in registry.json"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">รหัสระบบที่ลงทะเบียนไว้ใน registry.json บนเซิร์ฟเวอร์ AD</span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Secret Key (secret_key) *
                </label>
                <button
                  type="button"
                  onClick={() => setShowSecretKey(!showSecretKey)}
                  className="text-[11px] text-sky-600 hover:text-sky-700 flex items-center gap-1 font-medium cursor-pointer"
                >
                  {showSecretKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showSecretKey ? 'ซ่อน' : 'แสดง'}</span>
                </button>
              </div>
              <input
                type={showSecretKey ? 'text' : 'password'}
                value={settings.ad_secret_key || ''}
                onChange={(e) => handleChange('ad_secret_key', e.target.value)}
                placeholder="Corresponding Secret Key"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Origin IP Header (X-Forwarded-For) *
              </label>
              <input
                type="text"
                value={settings.ad_forwarded_ip || '157.173.219.153'}
                onChange={(e) => handleChange('ad_forwarded_ip', e.target.value)}
                placeholder="157.173.219.153"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">IP ของเซิร์ฟเวอร์ที่อยู่ใน allowed_ips ของ AD Gateway (VPS: 157.173.219.153)</span>
            </div>
          </div>

          <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                <span>เปิดใช้งานระบบ Active Directory (AD Master Switch)</span>
              </span>
              <p className="text-[11px] text-indigo-800">
                เปิดให้ระบบส่งคำขอตรวจสอบรหัสผ่านไปยัง AD Gateway สำหรับผู้ใช้ที่มีการเปิด Checkbox ไว้ใน User Management
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={settings.ad_enabled === 'true'}
                onChange={(e) => handleChange('ad_enabled', e.target.checked ? 'true' : 'false')}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
            </label>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 6: Window Asia Central IAM Single Sign-On (SSO)           */}
        {/* ================================================================= */}
        <div id="sec-ciam-sso" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5 scroll-mt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 text-slate-800 font-bold text-base">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
              <span>6. Window Asia Central IAM Single Sign-On (OIDC / PKCE SSO)</span>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              {ciamSettings.ciam_break_glass_active ? (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Break-Glass Active</span>
                </span>
              ) : ciamSettings.ciam_sso_enabled ? (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Active / Ready</span>
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Disabled</span>
                </span>
              )}
              <button
                type="button"
                onClick={handleTestCiamConnection}
                disabled={testingCiam}
                className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer shadow-sm"
              >
                {testingCiam ? (
                  <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Zap className="w-3.5 h-3.5 text-blue-600" />
                )}
                <span>{testingCiam ? 'กำลังทดสอบ...' : 'ทดสอบการเชื่อมต่อ'}</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            ระบบพิสูจน์ตัวตนกลางองค์กร (Window Asia Central IAM) ตามมาตรฐาน OpenID Connect (OIDC) และ OAuth 2.0 with PKCE S256 จัดเก็บคอนฟิกแบบ Zero .env และรองรับการสลับโหมดปลดระบบฉุกเฉิน (Break-Glass Fallback) ระดับ ISO 27001
          </p>

          {/* Quick Notice for Local / Docker environment */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5 text-blue-800">
              <Zap className="w-4 h-4 text-blue-600" />
              <span>คำแนะนำสำหรับการตั้งค่า Local / Development:</span>
            </div>
            <ul className="list-disc list-inside space-y-1 text-[11px] text-blue-700 ml-1">
              <li>
                หาก Central IAM รันอยู่ที่ <code>http://localhost:3000/applications</code> ให้ระบุ <strong>Base URL</strong> เป็น <code>http://localhost:3000</code> (ไม่ต้องใส่ <code>/applications</code> หรือ <code>/</code> ปิดท้าย)
              </li>
              <li>
                กรณี IRM Backend รันผ่าน Docker Container: การเรียกแบบ Server-to-Server (JWKS/Token) ต้องเชื่อมต่อไปยัง <code>http://host.docker.internal:3000</code>
              </li>
              <li>
                ในหน้าจัดการ Applications ของ CIAM (<code>http://localhost:3000/applications</code>) ให้กำหนด <strong>Redirect URI</strong> ของ IRM เป็น <code>{currentOrigin}/auth/callback</code>
              </li>
            </ul>
          </div>

          {/* Test Connection Result Alert */}
          {ciamTestResult && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 animate-fadeIn ${
                ciamTestResult.status === 'connected'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {ciamTestResult.status === 'connected' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 flex-grow">
                <div className="font-bold flex items-center justify-between">
                  <span>{ciamTestResult.message || (ciamTestResult.status === 'connected' ? 'เชื่อมต่อสำเร็จ' : 'เชื่อมต่อล้มเหลว')}</span>
                  {ciamTestResult.latency_ms !== undefined && (
                    <span className="font-mono text-[10px] opacity-80">Latency: {ciamTestResult.latency_ms} ms</span>
                  )}
                </div>
                {ciamTestResult.status === 'connected' && (
                  <div className="text-[11px] text-emerald-700 font-mono space-y-0.5 pt-1">
                    <div>Issuer: {ciamTestResult.ciam_issuer}</div>
                    <div>JWKS Keys: {ciamTestResult.keys_found} (Key ID: {ciamTestResult.key_id})</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Form Fields Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Central IAM Base URL (OIDC Issuer) *
              </label>
              <input
                type="text"
                value={ciamSettings.ciam_base_url}
                onChange={(e) => setCiamSettings({ ...ciamSettings, ciam_base_url: e.target.value })}
                placeholder="https://ciam.windowasia.com"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">URL ของเซิร์ฟเวอร์ Central IAM (ห้ามมี / ต่อท้าย)</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                OIDC Client ID *
              </label>
              <input
                type="text"
                value={ciamSettings.ciam_client_id}
                onChange={(e) => setCiamSettings({ ...ciamSettings, ciam_client_id: e.target.value })}
                placeholder="irm-spoke-client"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Client ID ที่ลงทะเบียนไว้บน Central IAM Portal</span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  OIDC Client Secret *
                </label>
                <div className="flex items-center gap-2">
                  {editingSecret && (
                    <button
                      type="button"
                      onClick={() => setShowCiamSecret(!showCiamSecret)}
                      className="text-[11px] text-sky-600 hover:text-sky-700 flex items-center gap-1 font-medium cursor-pointer"
                    >
                      {showCiamSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{showCiamSecret ? 'ซ่อน' : 'แสดง'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSecret(!editingSecret);
                      if (editingSecret) setNewClientSecret('');
                    }}
                    className="text-[11px] text-amber-600 hover:text-amber-700 font-medium cursor-pointer"
                  >
                    {editingSecret ? 'ยกเลิก' : 'เปลี่ยน Secret ใหม่'}
                  </button>
                </div>
              </div>
              {editingSecret ? (
                <input
                  type={showCiamSecret ? 'text' : 'password'}
                  value={newClientSecret}
                  onChange={(e) => setNewClientSecret(e.target.value)}
                  placeholder="กรอก Secret ใหม่ที่ได้รับจาก Central IAM"
                  className="w-full px-3.5 py-2 bg-amber-50/50 border border-amber-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-amber-500 outline-none font-mono text-xs"
                />
              ) : (
                <input
                  type="text"
                  disabled
                  value={ciamSettings.ciam_client_secret_masked || 'sec_****2026'}
                  className="w-full px-3.5 py-2 bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-sm font-mono text-xs select-all"
                />
              )}
              <span className="text-[10px] text-slate-400 mt-1 block">
                {editingSecret ? 'ใส่ค่าใหม่เฉพาะเมื่อต้องการหมุนเวียน (Rotate) Secret' : 'แสดงเฉพาะค่าที่ถูก Masking ตามมาตรฐาน ISO 27001'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Active Directory Gateway URL (Break-Glass Fallback) *
              </label>
              <input
                type="text"
                value={ciamSettings.ciam_ad_gateway_url}
                onChange={(e) => setCiamSettings({ ...ciamSettings, ciam_ad_gateway_url: e.target.value })}
                placeholder="http://192.168.12.11:3100"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">URL ของ AD Gateway สำหรับโหมดปลดระบบฉุกเฉิน</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                กลุ่มสิทธิ์เริ่มต้นสำหรับพนักงานใหม่ (Auto-Provisioned Group) *
              </label>
              <select
                value={ciamSettings.ciam_auto_provision_group}
                onChange={(e) => setCiamSettings({ ...ciamSettings, ciam_auto_provision_group: e.target.value })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none text-xs"
              >
                {groupList.filter(g => g.name !== 'Admin').map((g) => (
                  <option key={g.id} value={g.name}>
                    {g.name}
                  </option>
                ))}
                {!groupList.some(g => g.name === ciamSettings.ciam_auto_provision_group) && (
                  <option value={ciamSettings.ciam_auto_provision_group}>{ciamSettings.ciam_auto_provision_group}</option>
                )}
              </select>
              <span className="text-[10px] text-slate-400 mt-1 block">กลุ่มสิทธิ์ที่พนักงานที่ล็อกอิน SSO ครั้งแรกจะได้รับอัตโนมัติ (ห้าม Admin)</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Session Token TTL ในระบบ IRM (นาที) *
              </label>
              <input
                type="number"
                min={30}
                max={1440}
                value={ciamSettings.ciam_session_ttl_minutes}
                onChange={(e) => setCiamSettings({ ...ciamSettings, ciam_session_ttl_minutes: Number(e.target.value) })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">อายุสูงสุดของเซสชัน (Hard Limit ค่าแนะนำ: 480 นาที / 8 ชั่วโมง)</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Idle Session Timeout (นาที) *
              </label>
              <input
                type="number"
                min={5}
                max={480}
                value={ciamSettings.ciam_idle_timeout_minutes}
                onChange={(e) => setCiamSettings({ ...ciamSettings, ciam_idle_timeout_minutes: Number(e.target.value) })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">ระยะเวลาไม่มีการใช้งานก่อนตัดเซสชันอัตโนมัติ เช่น 30, 60, 120 นาที (ISO 27001 แนะนำ: 30 นาที)</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                แจ้งเตือนก่อนตัดเซสชัน (วินาที) *
              </label>
              <input
                type="number"
                min={15}
                max={300}
                value={ciamSettings.ciam_idle_warning_seconds}
                onChange={(e) => setCiamSettings({ ...ciamSettings, ciam_idle_warning_seconds: Number(e.target.value) })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">เวลานับถอยหลัง Modal แจ้งเตือนก่อนออกจากระบบอัตโนมัติ (ค่าแนะนำ: 60 วินาที)</span>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Central IAM Server Allowed IPs (IP Whitelist สำหรับเซิร์ฟเวอร์ CIAM)
              </label>
              <input
                type="text"
                value={ciamSettings.ciam_allowed_ips || ''}
                onChange={(e) => setCiamSettings({ ...ciamSettings, ciam_allowed_ips: e.target.value })}
                placeholder="เช่น 157.173.219.153, 192.168.12.11 (ระบุ IP ของ CIAM คั่นด้วยเครื่องหมายจุลภาค หรือเว้นว่างไว้เพื่ออนุญาตทุก IP)"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                ระบุ IP ของเซิร์ฟเวอร์ Central IAM ที่ได้รับอนุญาตให้เชื่อมต่อเข้ามายัง IRM (คั่นด้วยจุลภาค หรือเว้นว่างไว้เพื่ออนุญาตทุก IP)
              </span>
            </div>
          </div>

          {/* Master SSO Switch */}
          <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                <span>เปิดใช้งาน Central IAM Single Sign-On (Enforce SSO)</span>
              </span>
              <p className="text-[11px] text-blue-800">
                เมื่อเปิดใช้งาน หน้า Login จะแสดงปุ่มล็อกอินผ่าน Central IAM SSO เป็นช่องทางหลัก
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={ciamSettings.ciam_sso_enabled}
                onChange={(e) => {
                  const val = e.target.checked;
                  setCiamSettings((prev) => ({ ...prev, ciam_sso_enabled: val }));
                  setSettings((prev) => ({ ...prev, ciam_sso_enabled: val ? 'true' : 'false' }));
                }}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>

          {/* Centralized CIAM Log Shipping Switch & Test (v2.20.0) */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-900">
                    ส่ง Audit & Security Logs ไปยัง Central IAM อัตโนมัติ (CIAM Log Ingestion — v2.20.0)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      ciamSettings.ciam_log_shipping_enabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-300'
                    }`}
                  >
                    {ciamSettings.ciam_log_shipping_enabled ? 'Active' : 'Paused'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  ส่งเหตุการณ์ความปลอดภัย/สิทธิ์/นโยบาย (Event ID <code className="font-mono">4624–5602</code>) แบบ Non-blocking ไปยัง{' '}
                  <code className="font-mono text-slate-800">{(ciamSettings.ciam_base_url || 'https://ciam.windowasia.com').replace(/\/+$/, '')}/api/v1/logs/ingest</code>{' '}
                  โดยใช้ Management API Key จาก Section 7 และ Mask คีย์ลับอัตโนมัติ
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                <button
                  type="button"
                  onClick={handleTestCiamLogIngest}
                  disabled={testingLogIngest}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  {testingLogIngest ? (
                    <div className="w-3.5 h-3.5 border-2 border-slate-600 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                  )}
                  <span>{testingLogIngest ? 'กำลังทดสอบ...' : 'ทดสอบส่ง Log'}</span>
                </button>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={ciamSettings.ciam_log_shipping_enabled}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setCiamSettings((prev) => ({ ...prev, ciam_log_shipping_enabled: val }));
                      setSettings((prev) => ({ ...prev, ciam_log_shipping_enabled: val ? 'true' : 'false' }));
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>
            </div>
            {logIngestTestResult && (
              <div
                className={`p-2.5 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-2 ${
                  logIngestTestResult.status === 'connected'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  {logIngestTestResult.status === 'connected' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{logIngestTestResult.message}</span>
                </div>
                {typeof logIngestTestResult.latency_ms === 'number' && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/80 border border-current/20 shrink-0">
                    {logIngestTestResult.latency_ms} ms
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Break-Glass Emergency Control Panel (ISO 27001) */}
          <div className="p-4 bg-amber-50/70 border border-amber-300 rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-950 text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>โหมดปลดระบบฉุกเฉิน (Break-Glass Emergency Control — ISO 27001)</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  กรณีเกิดเหตุขัดข้องของระบบ Central IAM บนคลาวด์ หรือสัญญาณเน็ตเวิร์กขาดหาย ให้เปิดสวิตช์นี้เพื่อปลดระบบให้พนักงานสลับไปล็อกอินด้วยรหัสผ่าน Active Directory หรือ Local Admin ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleToggleBreakGlass(!ciamSettings.ciam_break_glass_active)}
                disabled={togglingBreakGlass}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition shrink-0 cursor-pointer disabled:opacity-50 ${
                  ciamSettings.ciam_break_glass_active
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                    : 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700 shadow-sm'
                }`}
              >
                {togglingBreakGlass
                  ? 'กำลังสลับ...'
                  : ciamSettings.ciam_break_glass_active
                  ? 'ปิด Break-Glass (กลับสู่ SSO)'
                  : 'เปิดโหมด Break-Glass ฉุกเฉิน'}
              </button>
            </div>
            {ciamSettings.ciam_break_glass_active && (
              <div className="p-2.5 bg-amber-100/80 border border-amber-300/80 rounded-lg text-[11px] text-amber-900 font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-600 animate-ping"></span>
                <span>ขณะนี้ระบบกำลังทำงานในโหมดฉุกเฉิน (Break-Glass Active) — ปิดรับ SSO และเปิดรับรหัสผ่านผ่าน AD Gateway สำรอง</span>
              </div>
            )}
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-end pt-2">
            <button
              type="button"
              onClick={handleSaveCiamSettings}
              disabled={savingCiam}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {savingCiam ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{savingCiam ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า Central IAM SSO'}</span>
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 7: Centralized Identity Management API                    */}
        {/* ================================================================= */}
        <div id="sec-central-iam" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 scroll-mt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-base">
              <Key className="w-5 h-5 text-emerald-600" />
              <span>7. Centralized Identity Management API (SCIM-Like Integration)</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5 self-start sm:self-auto">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              <span>Active / Ready</span>
            </span>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            API มาตรฐานสำหรับ Central Management App ยิงเข้ามาเพื่อดึงข้อมูลรายชื่อพนักงานทั้งหมด (Reconciliation) หรือส่งคำสั่งระงับการใช้งานบัญชีผู้ใช้เมื่อพนักงานลาออก (Instant Offboarding / Disable Account)
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="font-bold text-slate-800 flex items-center justify-between">
              <span>Endpoints ให้บริการ:</span>
              <a
                href={`${currentOrigin}/docs`}
                target="_blank"
                rel="noreferrer"
                className="text-sky-600 hover:underline text-[11px] font-semibold"
              >
                ดู Swagger API Documentation ↗
              </a>
            </div>
            <div className="space-y-1.5 font-mono text-[11px] text-slate-600">
              <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">GET</span>
                <span className="text-slate-800">{currentOrigin}/api/v1/directory/accounts</span>
              </div>
              <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">POST</span>
                <span className="text-slate-800">{currentOrigin}/api/v1/directory/accounts</span>
              </div>
              <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">PATCH</span>
                <span className="text-slate-800">{currentOrigin}/api/v1/directory/accounts/&#123;username&#125;/status</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  X-Management-API-Key (Machine-to-Machine Secret Token) *
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMgmtKey(!showMgmtKey)}
                    className="text-[11px] text-sky-600 hover:text-sky-700 flex items-center gap-1 font-medium cursor-pointer"
                  >
                    {showMgmtKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showMgmtKey ? 'ซ่อน' : 'แสดง'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(settings.management_api_key || '');
                      setCopiedMgmtKey(true);
                      setTimeout(() => setCopiedMgmtKey(false), 2000);
                    }}
                    className="text-[11px] text-sky-600 hover:text-sky-700 flex items-center gap-1 font-medium cursor-pointer"
                  >
                    {copiedMgmtKey ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedMgmtKey ? 'คัดลอกแล้ว' : 'คัดลอก Key'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRegenerateMgmtKey}
                    disabled={regeneratingMgmtKey}
                    className="text-[11px] text-amber-600 hover:text-amber-700 flex items-center gap-1 font-medium cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${regeneratingMgmtKey ? 'animate-spin' : ''}`} />
                    <span>สร้าง Key ใหม่</span>
                  </button>
                </div>
              </div>
              <input
                type={showMgmtKey ? 'text' : 'password'}
                value={settings.management_api_key || ''}
                onChange={(e) => handleChange('management_api_key', e.target.value)}
                placeholder="sec_irm_mgmt_..."
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                นำค่านี้ไปใส่ใน Header ของคำขอ: <code>X-Management-API-Key: &lt;Key&gt;</code>
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                IP Whitelist (เครื่องที่ได้รับอนุญาตให้ยิงคำขอ)
              </label>
              <input
                type="text"
                value={settings.management_allowed_ips || ''}
                onChange={(e) => handleChange('management_allowed_ips', e.target.value)}
                placeholder="เช่น 157.173.219.153, 192.168.12.11 (เว้นว่างไว้เพื่อรับทุก IP)"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-sky-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                ระบุ IP ของ Central Management Server คั่นด้วยจุลภาค หรือเว้นว่างไว้เพื่ออนุญาตทุก IP
              </span>
            </div>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 8: QMS Inbound Deliveries Integration API                */}
        {/* ================================================================= */}
        <div id="sec-qms-api" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 scroll-mt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-base">
              <FileJson className="w-5 h-5 text-teal-600" />
              <span>8. QMS Inbound Deliveries Integration API (ระบบดึงข้อมูลสำหรับ QMS)</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-700 border border-teal-200 flex items-center gap-1.5 self-start sm:self-auto">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
              <span>Active / Ready</span>
            </span>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            API มาตรฐานสำหรับระบบ <strong>Quality Management System (QMS)</strong> ในการเข้ามาดึงข้อมูลรอบนัดหมายส่งมอบวัตถุดิบ (Confirmed Inbound Deliveries) ที่ผ่านการยืนยันจากจัดซื้อ/คู่ค้าแล้ว เพื่อนำไปเตรียมแผนการสุ่มตรวจคุณภาพสินค้า
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="font-bold text-slate-800 flex items-center justify-between">
              <span>Endpoint ให้บริการสำหรับระบบ QMS:</span>
              <a
                href={`${currentOrigin}/docs#/QMS%20Integration%20API`}
                target="_blank"
                rel="noreferrer"
                className="text-teal-600 hover:underline text-[11px] font-semibold flex items-center gap-1"
              >
                <span>ดู API Spec ใน Swagger</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="font-mono text-[11px] text-slate-600 space-y-1.5">
              <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-bold text-[10px]">GET</span>
                <span className="text-slate-800 font-semibold">{currentOrigin}/api/external/qms/inbound-deliveries</span>
              </div>
              <div className="text-[10px] text-slate-500 px-1">
                Query Parameters: <code>?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD</code> (กรองช่วงวันส่งมอบ หรือเว้นว่างเพื่อดึงทั้งหมด)
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                X-API-Key สำหรับ QMS (Secret Header Token) *
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowQmsKey(!showQmsKey)}
                  className="text-[11px] text-teal-600 hover:text-teal-700 flex items-center gap-1 font-medium cursor-pointer"
                >
                  {showQmsKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showQmsKey ? 'ซ่อน' : 'แสดง'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(settings.qms_api_key || 'irm_qms_secure_key_2026');
                    setCopiedQmsKey(true);
                    setTimeout(() => setCopiedQmsKey(false), 2000);
                  }}
                  className="text-[11px] text-teal-600 hover:text-teal-700 flex items-center gap-1 font-medium cursor-pointer"
                >
                  {copiedQmsKey ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedQmsKey ? 'คัดลอกแล้ว' : 'คัดลอก Key'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRegenerateQmsKey}
                  disabled={regeneratingQmsKey}
                  className="text-[11px] text-amber-600 hover:text-amber-700 flex items-center gap-1 font-medium cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${regeneratingQmsKey ? 'animate-spin' : ''}`} />
                  <span>สร้าง Key ใหม่</span>
                </button>
              </div>
            </div>
            <input
              type={showQmsKey ? 'text' : 'password'}
              value={settings.qms_api_key || 'irm_qms_secure_key_2026'}
              onChange={(e) => handleChange('qms_api_key', e.target.value)}
              placeholder="irm_qms_..."
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-teal-500 outline-none font-mono text-xs"
            />
            <span className="text-[10px] text-slate-400 mt-1 block">
              นำค่านี้ไปใส่ใน Header ของ QMS: <code>X-API-Key: &lt;Key&gt;</code> หรือ <code>Authorization: Bearer &lt;Key&gt;</code>
            </span>
          </div>
        </div>

        {/* ================================================================= */}
        {/* Section 9: In-App AI Copilot & MCP Tools (Enterprise v2.8.0)     */}
        {/* ================================================================= */}
        <div id="sec-ai-copilot" className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 scroll-mt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-base">
              <Bot className="w-5 h-5 text-purple-600" />
              <span>9. In-App AI Copilot &amp; MCP Tools (ผู้ช่วย AI อัจฉริยะประจำระบบ IRM)</span>
            </div>

            <div className="flex items-center gap-2">
              {aiSettings.ai_copilot_enabled && aiSettings.has_api_key ? (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Active / Ready</span>
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  <span>Disabled</span>
                </span>
              )}

              <button
                type="button"
                onClick={handleTestAiConnection}
                disabled={testingAi}
                className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer shadow-sm"
              >
                {testingAi ? (
                  <div className="w-3.5 h-3.5 border-2 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Zap className="w-3.5 h-3.5 text-purple-600" />
                )}
                <span>{testingAi ? 'กำลังทดสอบ...' : 'ทดสอบ API Key'}</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            ผู้ช่วย AI ประจำระบบ IRM ตามมาตรฐาน Enterprise v2.8.0 ทำงานภายใต้กฎเหล็ก <strong>Strict Read-Only</strong> และ <strong>Strict Zero-Training</strong> ไม่มีการนำข้อมูลภายในไป Train โมเดลภายนอก พร้อมรองรับเครื่องมืออ่านข้อมูลอัตโนมัติ (Read-Only MCP Tools)
          </p>

          {/* Test Connection Result Alert */}
          {aiTestResult && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 animate-fadeIn ${
                aiTestResult.status === 'connected'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {aiTestResult.status === 'connected' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 flex-grow">
                <div className="font-bold flex items-center justify-between">
                  <span>{aiTestResult.message || (aiTestResult.status === 'connected' ? 'เชื่อมต่อสำเร็จ' : 'เชื่อมต่อล้มเหลว')}</span>
                  {aiTestResult.latency_ms !== undefined && (
                    <span className="font-mono text-[10px] opacity-80">Latency: {aiTestResult.latency_ms} ms</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Form Fields Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                AI Provider (ผู้ให้บริการ) *
              </label>
              <select
                value={aiSettings.provider}
                onChange={(e) => setAiSettings({ ...aiSettings, provider: e.target.value })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-purple-500 outline-none text-xs"
              >
                <option value="google">Google Gemini (แนะนำสำหรับองค์กร)</option>
                <option value="openai">OpenAI (GPT Models)</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="ollama">Ollama (Local Self-Hosted LLM)</option>
                <option value="custom">Custom Endpoint (Private Proxy)</option>
              </select>
              <span className="text-[10px] text-slate-400 mt-1 block">เลือก Provider ที่ใช้ประมวลผลข้อความ</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                AI Model *
              </label>
              <input
                type="text"
                value={aiSettings.model}
                onChange={(e) => setAiSettings({ ...aiSettings, model: e.target.value })}
                placeholder="เช่น gemini-2.5-flash, gpt-4o-mini, claude-3-5-sonnet"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-purple-500 outline-none font-mono text-xs"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">รหัสโมเดลตามที่ผู้ให้บริการกำหนด</span>
            </div>

            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  AI API Key (Encrypted Secret)
                </label>
                <div className="flex items-center gap-2">
                  {editingAiKey && (
                    <button
                      type="button"
                      onClick={() => setShowAiKey(!showAiKey)}
                      className="text-[11px] text-purple-600 hover:text-purple-700 flex items-center gap-1 font-medium cursor-pointer"
                    >
                      {showAiKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{showAiKey ? 'ซ่อน' : 'แสดง'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAiKey(!editingAiKey);
                      setNewAiKey('');
                    }}
                    className="text-[11px] text-amber-600 hover:text-amber-700 font-semibold cursor-pointer"
                  >
                    {editingAiKey ? 'ยกเลิกการแก้ไข' : 'เปลี่ยน API Key ใหม่'}
                  </button>
                </div>
              </div>

              {editingAiKey ? (
                <input
                  type={showAiKey ? 'text' : 'password'}
                  value={newAiKey}
                  onChange={(e) => setNewAiKey(e.target.value)}
                  placeholder="วาง API Key ใหม่ที่นี่ (เช่น AIzaSy... หรือ sk-...)"
                  className="w-full px-3.5 py-2 bg-white border border-purple-400 rounded-lg text-sm focus:ring-1 focus:ring-purple-500 outline-none font-mono text-xs"
                />
              ) : (
                <input
                  type="text"
                  disabled
                  value={aiSettings.has_api_key ? (aiSettings.api_key_masked || '••••••••••••••••') : 'ยังไม่ได้ตั้งค่า API Key'}
                  className="w-full px-3.5 py-2 bg-slate-100 border border-slate-300 rounded-lg text-sm text-slate-700 outline-none font-mono text-xs select-all"
                />
              )}
              <span className="text-[10px] text-slate-400 mt-1 block">
                {editingAiKey ? 'ใส่ API Key ใหม่ แล้วกดปุ่มบันทึกการตั้งค่าด้านล่าง' : 'แสดงเฉพาะค่าที่ถูก Masking ตามมาตรฐาน ISO 27001'}
              </span>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Endpoint Base URL (กำหนดเองสำหรับ Ollama หรือ Proxy)
              </label>
              <input
                type="text"
                value={aiSettings.base_url || ''}
                onChange={(e) => setAiSettings({ ...aiSettings, base_url: e.target.value })}
                placeholder="เช่น http://localhost:11434 หรือเว้นว่างไว้เพื่อใช้ Official Cloud URL"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:bg-white focus:ring-1 focus:ring-purple-500 outline-none font-mono text-xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                System Prompt (บทบาทและข้อจำกัดความปลอดภัย)
              </label>
              <textarea
                rows={3}
                value={aiSettings.system_prompt || ''}
                onChange={(e) => setAiSettings({ ...aiSettings, system_prompt: e.target.value })}
                placeholder="ข้อความกำกับบทบาท หน้าที่ และข้อจำกัดความปลอดภัยของ AI ประจำระบบ IRM"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:bg-white focus:ring-1 focus:ring-purple-500 outline-none leading-relaxed"
              />
            </div>
          </div>

          {/* Master AI Copilot Switch */}
          <div className="p-3.5 bg-purple-50/60 border border-purple-200 rounded-xl flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-purple-950 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <span>เปิดใช้งาน In-App AI Copilot Floating Widget</span>
              </span>
              <p className="text-[11px] text-purple-800">
                เมื่อเปิดใช้งานและมี API Key จะแสดงปุ่มผู้ช่วย AI Floating Widget ที่มุมขวาล่างของทุกหน้าจอ
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={aiSettings.ai_copilot_enabled}
                onChange={(e) => setAiSettings({ ...aiSettings, ai_copilot_enabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
            </label>
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-end pt-2">
            <button
              type="button"
              onClick={handleSaveAiSettings}
              disabled={savingAi}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {savingAi ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{savingAi ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า AI Copilot'}</span>
            </button>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-sky-600/20 transition-all disabled:opacity-50"
          >
            {saving ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>บันทึกการตั้งค่า</span>
          </button>
        </div>
      </form>

      {/* Code Viewer Modal */}
      {showCodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 text-slate-100 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl border border-slate-700">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileCode className="w-5 h-5 text-sky-400" />
                <span className="font-bold text-sm text-white">{currentAgentFilename} (Generated Source Code)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedScriptCode);
                    setCopiedScript(true);
                    setTimeout(() => setCopiedScript(false), 2000);
                  }}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? 'คัดลอกแล้ว' : 'คัดลอกโค้ด'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCodeModal(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto font-mono text-xs text-emerald-300 bg-slate-950/80 leading-relaxed whitespace-pre selection:bg-sky-500 selection:text-white">
              {generatedScriptCode}
            </div>
          </div>
        </div>
      )}

      {/* AD Test Modal */}
      {showAdTestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-base">ทดสอบการ Authentication กับ AD</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdTestModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              ทดลองส่งคำขอเข้าสู่ระบบไปยัง AD Sync Agent Gateway ตาม Parameter ที่ตั้งค่าไว้ เพื่อตรวจสอบว่าการเชื่อมต่อและสิทธิ์การเข้าใช้งานถูกต้อง
            </p>

            <form onSubmit={handleTestAd} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  AD Username (sAMAccountName) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="เช่น Somchai.P"
                  value={adTestUsername}
                  onChange={(e) => setAdTestUsername(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-xs outline-none focus:border-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  AD User Password *
                </label>
                <input
                  type="password"
                  required
                  placeholder="รหัสผ่านผู้ใช้บน Active Directory"
                  value={adTestPassword}
                  onChange={(e) => setAdTestPassword(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-xs outline-none focus:border-indigo-500"
                />
              </div>

              {adTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs leading-relaxed space-y-1 ${
                    adTestResult.success
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      : 'bg-rose-50 text-rose-900 border-rose-200'
                  }`}
                >
                  <p className="font-bold flex items-center gap-1.5">
                    {adTestResult.success ? <span>✅ สำเร็จ</span> : <span>❌ ล้มเหลว</span>}
                  </p>
                  <p>{adTestResult.message}</p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdTestModal(false)}
                  className="px-4 py-2 border rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  disabled={testingAd}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {testingAd ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>{testingAd ? 'กำลังทดสอบ...' : 'เริ่มทดสอบ Authen'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
