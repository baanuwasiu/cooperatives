import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, FileText, Landmark, Receipt, User, Users, Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { apiRequest } from "@/shared/lib/api";

type SearchResult = {
  type: "member" | "request" | "journal" | "payment" | "supplier" | "product";
  id: string;
  reference: string;
  title: string;
  subtitle: string;
  status?: string;
  kind?: string;
  category?: string;
};

const REQUEST_ROUTES: Record<string, string> = {
  Registration: "/staff/requests/registration",
  Withdrawal: "/staff/requests/withdrawals",
  DirectDeposit: "/staff/requests/direct-deposits",
  DirectPurchase: "/staff/requests/direct-purchases",
  CreditSales: "/staff/stockroom/sales",
  SavingsRecovery: "/staff/requests/savings-recovery",
  Offset: "/staff/requests/offsets",
  Payment: "/staff/requests/payments",
  PasswordReset: "/staff/requests/password-resets",
};

function loanSlug(category?: string) {
  const value = String(category ?? "").toLowerCase();
  if (value.includes("special")) return "special";
  if (value.includes("ram")) return "ram";
  if (value.includes("admin")) return "administrator";
  return "regular";
}

export default function GlobalSearch() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const text = query.trim();
    if (!open || text.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const id = ++requestId.current;
    const timer = window.setTimeout(() => {
      apiRequest<SearchResult[]>(`/v1/search/?q=${encodeURIComponent(text)}`)
        .then((rows) => {
          if (id === requestId.current) setResults(rows);
        })
        .catch(() => {
          if (id === requestId.current) setResults([]);
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false);
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  function routeFor(result: SearchResult) {
    switch (result.type) {
      case "member":
        return `/staff/ledgers/members/${result.id}`;
      case "request":
        return result.kind === "Loan"
          ? `/staff/loans/${loanSlug(result.category)}`
          : REQUEST_ROUTES[result.kind ?? ""] ?? "/staff/requests/registration";
      case "journal":
        return "/staff/journal/entries";
      case "payment":
        return "/staff/payments";
      case "supplier":
        return "/staff/suppliers";
      case "product":
        return "/staff/stockroom/products";
      default:
        return "/staff";
    }
  }

  function choose(result: SearchResult) {
    setOpen(false);
    setQuery("");
    setResults([]);
    navigate(routeFor(result));
  }

  function iconFor(type: SearchResult["type"]) {
    if (type === "member") return User;
    if (type === "request") return FileText;
    if (type === "journal") return Landmark;
    if (type === "payment") return Receipt;
    if (type === "supplier") return Users;
    return FileText;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm text-muted-foreground transition hover:bg-muted/50"
          aria-label="Search staff records"
        >
          <Search className="h-4 w-4" />
          <span className="hidden lg:inline">Search…</span>
          <kbd className="hidden rounded border bg-muted px-1.5 text-[10px] lg:inline">⌘K</kbd>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,28rem)] p-0">
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search reference, member, journal, payment…"
            className="h-11 border-0 px-0 shadow-none focus-visible:ring-0"
          />
          {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {query.trim().length < 2 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              Type at least two characters.
            </p>
          ) : results.length === 0 && !loading ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">No matching records.</p>
          ) : (
            results.map((result) => {
              const Icon = iconFor(result.type);
              return (
                <button
                  key={`${result.type}-${result.id}`}
                  type="button"
                  onClick={() => choose(result)}
                  className="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition hover:bg-muted/60"
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">{result.title}</span>
                      {result.status && <Badge variant="outline" className="shrink-0 text-[10px]">{result.status}</Badge>}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                      {result.reference} · {result.subtitle}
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
