import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';

import { cn } from '@/lib/utils';

const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>
>(({ onValueChange, ...props }, forwardedRef) => {
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const setRefs = React.useCallback(
    (node: HTMLDivElement) => {
      rootRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef],
  );

  const handleValueChange = React.useCallback(
    (value: string) => {
      // BUSINESS RULE: tab panels vary a lot in height (e.g. a shipment's
      // Details tab with its map vs. a short Financials tab). Switching to a
      // shorter panel while scrolled past the tab list clamps scrollY to
      // whatever the new, shorter page happens to allow, landing the user at
      // an unrelated spot. Realign to the tab list instead of leaving that to
      // the browser's clamp.
      const list = rootRef.current?.querySelector<HTMLElement>('[role="tablist"]');
      if (list && list.getBoundingClientRect().top < 0) {
        list.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
      onValueChange?.(value);
    },
    [onValueChange],
  );

  return <TabsPrimitive.Root ref={setRefs} onValueChange={handleValueChange} {...props} />;
});
Tabs.displayName = TabsPrimitive.Root.displayName;

// Shared tab bar look (same as the shipment detail section rail): a rounded
// rail with pill triggers so every tabbed surface across the app matches.
export const tabsListClassName =
  'scroll-mt-20 flex h-auto w-full items-center justify-start gap-1 overflow-x-auto rounded-xl border border-border/70 bg-muted/40 p-1.5 text-muted-foreground';

export const tabsTriggerClassName =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-xs font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-primary/20 sm:text-sm';

export function tabNavItemClassName(active: boolean) {
  return cn(
    'inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:text-sm',
    active
      ? 'bg-card text-primary shadow-sm ring-1 ring-primary/20'
      : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
  );
}

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(tabsListClassName, className)}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(tabsTriggerClassName, className)}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      'mt-4 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
