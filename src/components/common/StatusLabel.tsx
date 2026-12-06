import { CheckCircle2, AlertTriangle, XCircle, Clock, RotateCcw } from 'lucide-react';

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

export function StatusLabel({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const styles: Record<Tone, string> = {
    success: 'text-[#16A34A]',
    warning: 'text-[#D97706]',
    danger: 'text-[#DC2626]',
    info: 'text-[#2563EB]',
    neutral: 'text-[#64748B]',
  };

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${styles[tone]}`}>
      {tone === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      {tone === 'warning' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
      {tone === 'danger' && <XCircle className="w-3.5 h-3.5 shrink-0" />}
      {tone === 'info' && <RotateCcw className="w-3.5 h-3.5 shrink-0" />}
      {tone === 'neutral' && <Clock className="w-3.5 h-3.5 shrink-0" />}
      <span>{label}</span>
    </span>
  );
}
