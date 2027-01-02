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
    case 'ready':
    case 'dispatched': return 'warning';
    case 'in_progress':
    case 'in_transit': return 'info';
    case 'complete':
    case 'delivered': return 'success';
    case 'exception':
    case 'delayed': return 'destructive';
    case 'archived': return 'muted';
    default: return 'muted';
  }
}

function orderTone(status?: string | null): Tone {
  switch (status) {
    case 'verified': return 'success';
    case 'assigned': return 'info';
    case 'issue':
    case 'cancelled':
    case 'archived': return 'destructive';
    case 'pending': return 'warning';
    default: return 'muted';
  }
}

function issueTone(status?: string | null): Tone {
  switch (status) {
    case 'resolved':
    case 'closed': return 'success';
    case 'in_progress': return 'warning';
    case 'open': return 'info';
    case 'acknowledged': return 'info';
    case 'snoozed':
    case 'cancelled': return 'muted';
    default: return 'muted';
  }
}

function priorityTone(priority?: string | null): Tone {
  switch (priority) {
    case 'critical':
    case 'urgent':
    case 'high': return 'destructive';
    case 'medium': return 'warning';
    case 'low': return 'muted';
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
