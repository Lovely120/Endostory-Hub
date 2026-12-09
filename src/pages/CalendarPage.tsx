import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { CalendarEvent } from "@/types";
import { useEvents } from "@/hooks/useData";
import { cn } from "@/utils/cn";
import { formatDate, toDate } from "@/utils/format";
import { EVENT_TYPES } from "@/utils/labels";
import { Button } from "@/components/ui/button";
import { Segmented, Skeleton } from "@/components/ui/display";
import { ErrorState, PageHeader } from "@/components/common";
import { EventDetailDialog, EventFormDialog } from "@/components/events/EventDialogs";

type View = "day" | "week" | "month" | "semester";
const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function EventChip({ event, onClick, showTime = true }: { event: CalendarEvent; onClick: (e: CalendarEvent) => void; showTime?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(event);
      }}
      className={cn("block w-full truncate rounded-lg px-2 py-1 text-left text-[11px] font-medium transition hover:brightness-95", EVENT_TYPES[event.type].chip)}
      title={`${formatDate(event.start_at, "HH:mm")} ${event.title}`}
    >
      {showTime && <span className="font-semibold">{formatDate(event.start_at, "HH:mm")}</span>} {event.title}
    </button>
  );
}

export default function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const { data: events = [], isLoading, error, refetch } = useEvents();
  const [view, setView] = useState<View>("month");
  const [cursor, setCursor] = useState(() => toDate(params.get("date")) ?? new Date());
  const [creating, setCreating] = useState<Date | null>(null);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [selected, setSelected] = useState<CalendarEvent | null>(null);

  const eventParam = params.get("event");
  useEffect(() => {
    if (!eventParam) return;
    const e = events.find((x) => x.id === eventParam);
    if (e) setSelected(e);
  }, [eventParam, events]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events) {
      const key = formatDate(e.start_at, "yyyy-MM-dd");
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return map;
  }, [events]);
  const eventsOn = (d: Date) => byDay.get(format(d, "yyyy-MM-dd")) ?? [];

  const move = (dir: 1 | -1) => {
    setCursor((c) => (view === "day" ? addDays(c, dir) : view === "week" ? addWeeks(c, dir) : view === "month" ? addMonths(c, dir) : addMonths(c, dir * 6)));
  };

  const title =
    view === "day"
      ? format(cursor, "EEEE d MMMM yyyy", { locale: fr })
      : view === "week"
        ? `${format(startOfWeek(cursor, { weekStartsOn: 1 }), "d MMM", { locale: fr })} – ${format(endOfWeek(cursor, { weekStartsOn: 1 }), "d MMM yyyy", { locale: fr })}`
        : view === "month"
          ? format(cursor, "MMMM yyyy", { locale: fr })
          : `${format(startOfMonth(cursor), "MMM yyyy", { locale: fr })} – ${format(addMonths(cursor, 5), "MMM yyyy", { locale: fr })}`;

  const closeDetail = () => {
    setSelected(null);
    if (eventParam) {
      params.delete("event");
      setParams(params, { replace: true });
    }
  };

  const openCreate = (d: Date) => {
    const date = new Date(d);
    date.setHours(9, 0, 0, 0);
    setCreating(date);
  };

  return (
    <>
      <PageHeader
        title="Calendrier"
        subtitle="Événements, réunions et échéances"
        actions={
          <Button size="lg" onClick={() => openCreate(cursor)}>
            <Plus /> Événement
          </Button>
        }
      />

      <div className="card-surface p-4 sm:p-6">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
          <Segmented<View>
            ariaLabel="Vue du calendrier"
            value={view}
            onChange={setView}
            options={[
              { value: "day", label: "Jour" },
              { value: "week", label: "Semaine" },
              { value: "month", label: "Mois" },
              { value: "semester", label: "Semestre" },
            ]}
          />
          <div className="flex min-w-0 items-center gap-2 lg:ml-auto">
            <Button variant="outline" size="icon" className="shrink-0" onClick={() => move(-1)} aria-label="Période précédente"><ChevronLeft /></Button>
            <Button variant="outline" className="shrink-0 px-3 sm:px-5" onClick={() => setCursor(new Date())}>Aujourd'hui</Button>
            <h2 className="min-w-0 flex-1 truncate text-center font-display text-base font-semibold capitalize sm:min-w-[180px] sm:text-lg" aria-live="polite">{title}</h2>
            <Button variant="outline" size="icon" className="shrink-0" onClick={() => move(1)} aria-label="Période suivante"><ChevronRight /></Button>
          </div>
        </div>

        {isLoading ? (
          <Skeleton className="h-[520px]" />
        ) : error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : view === "month" ? (
          <MonthGrid cursor={cursor} eventsOn={eventsOn} onDay={openCreate} onEvent={setSelected} />
        ) : view === "week" ? (
          <div className="grid gap-3 md:grid-cols-7">
            {eachDayOfInterval({ start: startOfWeek(cursor, { weekStartsOn: 1 }), end: endOfWeek(cursor, { weekStartsOn: 1 }) }).map((d) => (
              <div
                key={d.toISOString()}
                role="button"
                tabIndex={0}
                onClick={() => openCreate(d)}
                onKeyDown={(e) => e.key === "Enter" && openCreate(d)}
                aria-label={`Créer un événement le ${format(d, "d MMMM", { locale: fr })}`}
                className={cn("min-h-[160px] cursor-pointer rounded-2xl border p-3 transition hover:bg-accent/40 md:min-h-[360px]", isToday(d) && "border-brand-mauve bg-brand-rose/10")}
              >
                <div className="mb-2 text-sm font-semibold capitalize">{format(d, "EEE d", { locale: fr })}</div>
                <div className="space-y-1.5">{eventsOn(d).map((e) => <EventChip key={e.id} event={e} onClick={setSelected} />)}</div>
              </div>
            ))}
          </div>
        ) : view === "day" ? (
          <div className="space-y-2">
            {!eventsOn(cursor).length && <p className="py-12 text-center text-sm text-muted-foreground">Aucun événement ce jour.</p>}
            {eventsOn(cursor).map((e) => (
              <button key={e.id} onClick={() => setSelected(e)} className="flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition hover:bg-accent/40">
                <span className="w-24 shrink-0 font-display font-semibold tabular-nums">
                  {formatDate(e.start_at, "HH:mm")}{e.end_at ? `–${formatDate(e.end_at, "HH:mm")}` : ""}
                </span>
                <span className="h-10 w-1 rounded-full" style={{ background: EVENT_TYPES[e.type].color }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.title}</span>
                  <span className="text-xs text-muted-foreground">{EVENT_TYPES[e.type].label} · {e.project?.name ?? "EndoStory"}{e.location ? ` · ${e.location}` : ""}</span>
                </span>
              </button>
            ))}
            <Button variant="outline" className="w-full border-dashed" onClick={() => openCreate(cursor)}><Plus /> Ajouter un événement ce jour</Button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => {
              const month = addMonths(startOfMonth(cursor), i);
              return (
                <MiniMonth
                  key={month.toISOString()}
                  month={month}
                  eventsOn={eventsOn}
                  onDay={(d) => {
                    setCursor(d);
                    setView("day");
                  }}
                />
              );
            })}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-3 text-xs text-muted-foreground">
          {Object.entries(EVENT_TYPES).map(([k, t]) => (
            <span key={k} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: t.color }} aria-hidden />{t.label}</span>
          ))}
        </div>
      </div>

      <EventFormDialog open={!!creating || !!editing} onOpenChange={(o) => { if (!o) { setCreating(null); setEditing(null); } }} event={editing} defaultDate={creating ?? undefined} />
      <EventDetailDialog
        event={selected}
        onOpenChange={(o) => !o && closeDetail()}
        onEdit={(e) => {
          closeDetail();
          setEditing(e);
        }}
      />
    </>
  );
}

function MonthGrid({ cursor, eventsOn, onDay, onEvent }: { cursor: Date; eventsOn: (d: Date) => CalendarEvent[]; onDay: (d: Date) => void; onEvent: (e: CalendarEvent) => void }) {
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }) });
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[700px] overflow-hidden rounded-2xl border">
        <div className="grid grid-cols-7 bg-muted/60 text-center text-sm font-medium">
          {WEEKDAYS.map((d) => <div key={d} className="py-3">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const inMonth = isSameMonth(d, cursor);
            const list = eventsOn(d);
            return (
              <div
                key={d.toISOString()}
                role="button"
                tabIndex={0}
                onClick={() => onDay(d)}
                onKeyDown={(e) => e.key === "Enter" && onDay(d)}
                aria-label={`${format(d, "EEEE d MMMM", { locale: fr })}, ${list.length} événement(s). Créer un événement.`}
                className={cn(
                  "min-h-[112px] cursor-pointer border-r border-t p-2 transition last:border-r-0 hover:bg-accent/40 [&:nth-child(7n)]:border-r-0",
                  !inMonth && "bg-muted/40 text-muted-foreground",
                  isToday(d) && "bg-brand-rose/10",
                )}
              >
                <span className={cn("mb-1 inline-flex size-7 items-center justify-center rounded-full text-sm", isToday(d) && "bg-brand text-white font-semibold")}>
                  {format(d, "d")}
                </span>
                <div className="space-y-1">
                  {list.slice(0, 3).map((e) => <EventChip key={e.id} event={e} onClick={onEvent} />)}
                  {list.length > 3 && <div className="px-1 text-[11px] text-muted-foreground">+{list.length - 3} autre(s)</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MiniMonth({ month, eventsOn, onDay }: { month: Date; eventsOn: (d: Date) => CalendarEvent[]; onDay: (d: Date) => void }) {
  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) });
  const total = days.filter((d) => isSameMonth(d, month)).reduce((n, d) => n + eventsOn(d).length, 0);
  return (
    <div className="rounded-2xl border p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display font-semibold capitalize">{format(month, "MMMM yyyy", { locale: fr })}</h3>
        <span className="text-xs text-muted-foreground">{total} évén.</span>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
        {WEEKDAYS.map((d) => <div key={d}>{d[0]}</div>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((d) => {
          const list = eventsOn(d);
          const inMonth = isSameMonth(d, month);
          return (
            <button
              key={d.toISOString()}
              disabled={!inMonth}
              onClick={() => onDay(d)}
              aria-label={`${format(d, "d MMMM", { locale: fr })} : ${list.length} événement(s)`}
              className={cn(
                "relative flex aspect-square items-center justify-center rounded-lg text-xs transition",
                !inMonth && "invisible",
                isToday(d) && "bg-brand text-white",
                list.length > 0 && !isToday(d) && "bg-brand-rose/25 font-semibold text-brand-violet dark:text-brand-rose",
                inMonth && "hover:ring-2 hover:ring-brand-mauve",
              )}
            >
              {format(d, "d")}
              {list.length > 0 && !isSameDay(d, new Date()) && <span className="absolute bottom-0.5 size-1 rounded-full bg-brand-mauve" aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
