import type { LucideIcon } from 'lucide-react';
import { cn, formatNumber } from '@/lib/utils';

type AccentTone = 'cyan' | 'red' | 'amber' | 'green' | 'teal' | 'blue';

const TONE_CLASSES: Record<
  AccentTone,
  { accentBar: string; iconText: string; valueText: string }
> = {
  cyan: {
    accentBar: 'border-l-[#38D6C3]',
    iconText: 'text-[#38D6C3]',
    valueText: 'text-[#F0F6FA]',
  },
  teal: {
    accentBar: 'border-l-[#38D6C3]',
    iconText: 'text-[#38D6C3]',
    valueText: 'text-[#F0F6FA]',
  },
  blue: {
    accentBar: 'border-l-[#4A9EFF]',
    iconText: 'text-[#4A9EFF]',
    valueText: 'text-[#F0F6FA]',
  },
  red: {
    accentBar: 'border-l-[#EF6464]',
    iconText: 'text-[#EF6464]',
    valueText: 'text-[#EF6464]',
  },
  amber: {
    accentBar: 'border-l-[#E9AE58]',
    iconText: 'text-[#E9AE58]',
    valueText: 'text-[#E9AE58]',
  },
  green: {
    accentBar: 'border-l-[#53C99A]',
    iconText: 'text-[#53C99A]',
    valueText: 'text-[#53C99A]',
  },
};

interface KpiCardProps {
  label: string;
  value: number;
  subtitle: string;
  tone: AccentTone;
  Icon: LucideIcon;
}

export function KpiCard({ label, value, subtitle, tone, Icon }: KpiCardProps) {
  const styles = TONE_CLASSES[tone];

  return (
    <article
      className={cn(
        'rounded-lg border border-[#203849] border-l-2 bg-[#102535] px-4 py-3.5 transition hover:border-[#38D6C3]/40',
        styles.accentBar
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-[#9DB1BF]">{label}</p>
        <Icon className={cn('h-4 w-4 shrink-0', styles.iconText)} aria-hidden="true" />
      </div>
      <p
        className={cn(
          'mt-1.5 font-mono text-2xl font-bold tabular-nums tracking-tight',
          styles.valueText
        )}
      >
        {formatNumber(value)}
      </p>
      <p className="mt-1 text-[11px] text-[#9DB1BF]">{subtitle}</p>
    </article>
  );
}
