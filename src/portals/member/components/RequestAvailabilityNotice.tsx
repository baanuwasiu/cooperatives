import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  getRequestAvailability,
  isRequestOpen,
  DEFAULT_REQUEST_AVAILABILITY,
  type RequestTypeKey,
} from "@/shared/services/requestAvailability";

/** Returns whether a given member request type is currently accepted. */
export function useRequestAvailability(key: RequestTypeKey) {
  const [state, setState] = useState({
    loading: true,
    open: true,
    message: DEFAULT_REQUEST_AVAILABILITY.message,
  });

  useEffect(() => {
    let alive = true;
    getRequestAvailability()
      .then((cfg) => {
        if (alive) setState({ loading: false, open: isRequestOpen(cfg, key), message: cfg.message });
      })
      .catch(() => alive && setState((s) => ({ ...s, loading: false })));
    return () => { alive = false; };
  }, [key]);

  return state;
}

/** Banner shown to members when a request type has been paused by the admins. */
export default function RequestAvailabilityNotice({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="text-sm font-semibold">Temporarily unavailable</p>
          <p className="mt-1 text-sm">{message}</p>
        </div>
      </div>
    </div>
  );
}
