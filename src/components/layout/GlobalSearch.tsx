import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, FileText, FolderKanban, ListChecks, Loader2, Search } from "lucide-react";
import { globalSearch, type SearchResult } from "@/services/search";
import { useDebounce } from "@/hooks/useDebounce";
import { cn } from "@/utils/cn";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/overlays";

const ICONS = { project: FolderKanban, task: ListChecks, event: CalendarDays, document: FileText };
const KIND_LABEL = { project: "Projet", task: "Tâche", event: "Événement", document: "Document" };

export function GlobalSearch({ className }: { className?: string }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const debounced = useDebounce(query.trim(), 250);

  const { data = [], isFetching } = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => globalSearch(debounced),
    enabled: debounced.length >= 2,
    staleTime: 10_000,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => setActive(0), [debounced]);

  const go = (r: SearchResult) => {
    setOpen(false);
    setQuery("");
    navigate(r.href);
  };

  return (
    <Popover open={open && query.trim().length >= 2} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className={cn("relative", className)}>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, data.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && data[active]) {
                go(data[active]);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            placeholder="Rechercher projet, tâche, document"
            aria-label="Recherche globale"
            role="combobox"
            aria-expanded={open}
            aria-controls="global-search-results"
            className="h-11 w-full rounded-full border bg-card pl-11 pr-16 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground sm:block">
            Ctrl K
          </kbd>
        </div>
      </PopoverAnchor>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[320px] p-1.5"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div id="global-search-results" role="listbox">
          {isFetching && !data.length ? (
            <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Recherche…
            </div>
          ) : !data.length ? (
            <div className="px-3 py-4 text-sm text-muted-foreground">Aucun résultat pour « {query.trim()} »</div>
          ) : (
            data.map((r, i) => {
              const Icon = ICONS[r.kind];
              return (
                <button
                  key={`${r.kind}-${r.id}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(r)}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left", i === active && "bg-accent")}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-rose/20 text-brand-mauve">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {KIND_LABEL[r.kind]} · {r.subtitle}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
