'use client';

import React from 'react';
import { Clock, ShieldAlert, LogOut } from 'lucide-react';

interface IdleTimeoutWarningModalProps {
  secondsRemaining: number;
  idleTimeoutMinutes: number;
  onExtend: () => void;
  onLogoutNow: () => void;
}

export function IdleTimeoutWarningModal({
  secondsRemaining,
  idleTimeoutMinutes,
  onExtend,
  onLogoutNow,
}: IdleTimeoutWarningModalProps) {
  return (
    <div className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              แจ้งเตือนความปลอดภัยเซสชัน (Idle Timeout)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              นโยบายความปลอดภัย ISO 27001 (ไม่ใช้งานเกิน {idleTimeoutMinutes} นาที)
            </p>
          </div>
        </div>

        {/* Countdown Box */}
        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-center space-y-2">
          <p className="text-xs text-amber-950 font-medium leading-relaxed">
            คุณไม่มีการใช้งานระบบมาระยะหนึ่ง ระบบจะออกจากระบบอัตโนมัติเพื่อความปลอดภัยในอีก
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-amber-300 shadow-xs">
            <Clock className="w-4 h-4 text-amber-600 animate-pulse" />
            <span className="text-xl font-black text-amber-700 tabular-nums">
              {secondsRemaining}
            </span>
            <span className="text-xs font-bold text-amber-800">วินาที</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onLogoutNow}
            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs border border-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>ออกจากระบบทันที</span>
          </button>
          <button
            type="button"
            onClick={onExtend}
            className="flex-[1.5] py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md shadow-sky-600/20 transition cursor-pointer"
          >
            ขยายเวลาใช้งาน (Keep Alive)
          </button>
        </div>
      </div>
    </div>
  );
}
