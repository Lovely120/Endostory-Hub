import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/utils/cn";
import { fullName, initials } from "@/utils/format";
import { PROJECT_STATUS, TASK_PRIORITY } from "@/utils/labels";
import type { ProfileSummary, ProjectStatus, TaskPriority } from "@/types";
import { Avatar, AvatarFallback, AvatarImage, Badge, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/button";
import logoPurple from "@/assets/endostory-logo.png";
import logoWhite from "@/assets/endostory-logo-white.png";

/**
 * Logo officiel EndoStory. Variante violette sur fond clair, blanche en mode sombre ;
 * `variant="white"` force la version blanche (fonds dégradés).
 */
export function LogoMark({ className, variant = "auto" }: { className?: string; variant?: "auto" | "white" }) {
  const base = cn("w-11 shrink-0 object-contain", className);
  if (variant === "white") return <img src={logoWhite} alt="" aria-hidden className={base} />;
  return (
    <>
      <img src={logoPurple} alt="" aria-hidden className={cn(base, "dark:hidden")} />
      <img src={logoWhite} alt="" aria-hidden className={cn(base, "hidden dark:block")} />
    </>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark />
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[17px] font-extrabold tracking-tight text-brand-violet dark:text-white">ENDOSTORY</div>
          <div className="mt-1 text-[8.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Incuber · Accompagner · Impacter
          </div>
        </div>
      )}
    </div>
  );
}

export function UserAvatar({ profile, className }: { profile: Partial<ProfileSummary> | null | undefined; className?: string }) {
  return (
    <Avatar className={className}>
      {profile?.avatar_url && <AvatarImage src={profile.avatar_url} alt={fullName(profile as ProfileSummary)} className="object-cover" />}
      <AvatarFallback>{initials(profile as ProfileSummary)}</AvatarFallback>
    </Avatar>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const s = PROJECT_STATUS[status];
  return <Badge className={s.badge}>{s.label}</Badge>;
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const p = TASK_PRIORITY[priority];
  return <Badge className={p.badge}>{p.label}</Badge>;
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-[40px] sm:leading-[1.1]">{title}</h1>
        {subtitle && <p className="mt-2 text-base text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-[20px] border border-dashed px-6 py-12 text-center", className)}>
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-diag text-white shadow-glow">
        <Icon className="size-6" aria-hidden />
      </div>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Impossible de charger les données.";
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-[20px] border border-destructive/30 bg-destructive/5 p-8 text-center">
      <AlertTriangle className="size-6 text-destructive" aria-hidden />
      <p className="text-sm">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Réessayer
        </Button>
      )}
    </div>
  );
}

const statTints = [
  "bg-brand-violet/10 text-brand-violet dark:bg-brand-violet/40 dark:text-white",
  "bg-brand-rose/25 text-brand-mauve dark:text-brand-rose",
  "bg-brand-mauve/15 text-brand-mauve dark:text-[#F0A6E8]",
  "bg-brand-turquoise/25 text-[#0A5868] dark:text-brand-turquoise",
];

export function StatCard({
  icon: Icon,
  value,
  label,
  hint,
  tint = 0,
  to,
}: {
  icon: LucideIcon;
  value: ReactNode;
  label: string;
  hint?: string;
  tint?: number;
  to?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between">
        <div className={cn("flex size-12 items-center justify-center rounded-full", statTints[tint % statTints.length])}>
          <Icon className="size-5" aria-hidden />
        </div>
        {to && <ArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-foreground" aria-hidden />}
      </div>
      <div className="mt-4 font-display text-[32px] font-bold leading-none">{value}</div>
      <div className="mt-2 text-sm text-muted-foreground">{label}</div>
      {hint && <div className="mt-2 text-xs font-medium text-brand-violet dark:text-brand-rose">{hint}</div>}
    </>
  );
  const cls = "card-surface group block p-5 transition hover:-translate-y-0.5 hover:shadow-lg";
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function CardsSkeleton({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", className)}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-48 rounded-[20px]" />
      ))}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{children}</h3>;
}
