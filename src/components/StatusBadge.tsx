import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { TranslationKey } from '../i18n/translations.ts';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const { t } = useAuth();
  const normalized = status.toLowerCase();

  const labelKey = normalized as TranslationKey;
  const label =
    ['active', 'grace_period', 'suspended', 'expired', 'pending', 'approved', 'rejected', 'verified', 'open', 'in_progress', 'resolved', 'closed'].includes(
      normalized
    )
      ? t(labelKey)
      : status.replace(/_/g, ' ');

  if (['active', 'approved', 'verified', 'resolved'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }

  if (['grace_period', 'pending', 'in_progress', 'open'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }

  if (['suspended', 'rejected', 'failed', 'expired'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
        {normalized === 'suspended' ? (
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <XCircle className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};
