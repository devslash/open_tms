import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  issuePriorityLabelFr,
  issueStatusLabelFr,
  orderStatusLabel,
  shipmentStatusLabelFr,
} from '@/lib/fr';

type Tone = 'success' | 'info' | 'warning' | 'destructive' | 'muted';

const toneClass: Record<Tone, string> = {
  success: 'border-transparent bg-success/15 text-success',
  info: 'border-transparent bg-info/15 text-info',
  warning: 'border-transparent bg-warning/15 text-warning',
  destructive: 'border-transparent bg-destructive/10 text-destructive',
  muted: 'border-transparent bg-muted text-muted-foreground',
};

function shipmentTone(status?: string | null): Tone {
  switch (status) {
    case 'ready': return 'warning';
    case 'in_progress': return 'info';
    case 'complete': return 'success';
    case 'archived': return 'destructive';
    default: return 'muted';
  }
}

function orderTone(status?: string | null): Tone {
  switch (status) {
    case 'verified': return 'info';
    case 'assigned': return 'success';
    case 'issue': return 'destructive';
    case 'cancelled':
    case 'archived': return 'muted';
    default: return 'warning';
  }
}

function issueTone(status?: string | null): Tone {
  switch (status) {
    case 'resolved':
    case 'closed': return 'success';
    case 'in_progress':
    case 'acknowledged': return 'info';
    case 'cancelled': return 'muted';
    default: return 'warning';
  }
}

function priorityTone(priority?: string | null): Tone {
  switch (priority) {
    case 'critical':
    case 'urgent': return 'destructive';
    case 'high': return 'warning';
    case 'medium': return 'info';
    default: return 'muted';
  }
}

export function ShipmentStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  return <Badge className={cn(toneClass[shipmentTone(status)], className)}>{shipmentStatusLabelFr(status)}</Badge>;
}

export function OrderStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  return <Badge className={cn(toneClass[orderTone(status)], className)}>{orderStatusLabel(status)}</Badge>;
}

export function IssueStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  return <Badge className={cn(toneClass[issueTone(status)], className)}>{issueStatusLabelFr(status)}</Badge>;
}

export function IssuePriorityBadge({ priority, className }: { priority?: string | null; className?: string }) {
  return <Badge className={cn(toneClass[priorityTone(priority)], className)}>{issuePriorityLabelFr(priority)}</Badge>;
}
