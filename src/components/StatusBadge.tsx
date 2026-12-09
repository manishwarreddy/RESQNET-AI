import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Info,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type BadgeVariant =
  | 'critical'
  | 'high'
  | 'moderate'
  | 'low'
  | 'active'
  | 'responding'
  | 'contained'
  | 'available'
  | 'assigned'
  | 'en_route'
  | 'maintenance'
  | 'passable'
  | 'restricted'
  | 'blocked'
  | 'pending'
  | 'dispatched'
  | 'in_transit'
  | 'delivered'
  | 'demo'
  | 'standby_demo'
  | 'deterministic_local';

const VARIANT_CONFIG: Record<
  BadgeVariant,
  { label: string; classes: string; Icon: typeof Info }
> = {
  critical: {
    label: 'Critical',
    classes: 'bg-[#EF6464]/15 text-[#EF6464] border-[#EF6464]/45',
    Icon: AlertOctagon,
  },
  high: {
    label: 'High',
    classes: 'bg-[#E9AE58]/15 text-[#E9AE58] border-[#E9AE58]/45',
    Icon: AlertTriangle,
  },
  moderate: {
    label: 'Moderate',
    classes: 'bg-[#4A9EFF]/15 text-[#4A9EFF] border-[#4A9EFF]/45',
    Icon: Info,
  },
  low: {
    label: 'Low',
    classes: 'bg-[#203849]/60 text-[#9DB1BF] border-[#203849]',
    Icon: Info,
  },
  active: {
    label: 'Active',
    classes: 'bg-[#EF6464]/15 text-[#EF6464] border-[#EF6464]/45',
    Icon: AlertOctagon,
  },
  responding: {
    label: 'Responding',
    classes: 'bg-[#E9AE58]/15 text-[#E9AE58] border-[#E9AE58]/45',
    Icon: Clock,
  },
  contained: {
    label: 'Contained',
    classes: 'bg-[#53C99A]/15 text-[#53C99A] border-[#53C99A]/45',
    Icon: ShieldCheck,
  },
  available: {
    label: 'Available',
    classes: 'bg-[#53C99A]/15 text-[#53C99A] border-[#53C99A]/45',
    Icon: CheckCircle2,
  },
  assigned: {
    label: 'Assigned',
    classes: 'bg-[#4A9EFF]/15 text-[#4A9EFF] border-[#4A9EFF]/45',
    Icon: Clock,
  },
  en_route: {
    label: 'En Route',
    classes: 'bg-[#38D6C3]/15 text-[#38D6C3] border-[#38D6C3]/45',
    Icon: Truck,
  },
  maintenance: {
    label: 'Maintenance',
    classes: 'bg-[#E9AE58]/15 text-[#E9AE58] border-[#E9AE58]/45',
    Icon: Wrench,
  },
  passable: {
    label: 'Passable',
    classes: 'bg-[#53C99A]/15 text-[#53C99A] border-[#53C99A]/45',
    Icon: CheckCircle2,
  },
  restricted: {
    label: 'Restricted',
    classes: 'bg-[#E9AE58]/15 text-[#E9AE58] border-[#E9AE58]/45',
    Icon: AlertTriangle,
  },
  blocked: {
    label: 'Blocked',
    classes: 'bg-[#EF6464]/15 text-[#EF6464] border-[#EF6464]/45',
    Icon: Ban,
  },
  pending: {
    label: 'Pending',
    classes: 'bg-[#E9AE58]/15 text-[#E9AE58] border-[#E9AE58]/45',
    Icon: Clock,
  },
  dispatched: {
    label: 'Dispatched',
    classes: 'bg-[#4A9EFF]/15 text-[#4A9EFF] border-[#4A9EFF]/45',
    Icon: Truck,
  },
  in_transit: {
    label: 'In Transit',
    classes: 'bg-[#38D6C3]/15 text-[#38D6C3] border-[#38D6C3]/45',
    Icon: Truck,
  },
  delivered: {
    label: 'Delivered',
    classes: 'bg-[#53C99A]/15 text-[#53C99A] border-[#53C99A]/45',
    Icon: CheckCircle2,
  },
  demo: {
    label: 'DEMO',
    classes: 'bg-[#4A9EFF]/15 text-[#4A9EFF] border-[#4A9EFF]/40',
    Icon: Info,
  },
  standby_demo: {
    label: 'Standby (DEMO)',
    classes: 'bg-[#E9AE58]/15 text-[#E9AE58] border-[#E9AE58]/40',
    Icon: Clock,
  },
  deterministic_local: {
    label: 'Deterministic',
    classes: 'bg-[#38D6C3]/15 text-[#38D6C3] border-[#38D6C3]/40',
    Icon: ShieldCheck,
  },
};

interface StatusBadgeProps {
  variant: BadgeVariant;
  customLabel?: string;
  className?: string;
}

/**
 * Accessible semantic badge that always pairs icon, text label, and controlled palette color.
 */
export function StatusBadge({ variant, customLabel, className }: StatusBadgeProps) {
  const { label, classes, Icon } = VARIANT_CONFIG[variant];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide',
        classes,
        className
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{customLabel ?? label}</span>
    </span>
  );
}
