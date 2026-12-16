import { Check, Sparkles } from "lucide-react";
import { cn } from "@/shared/lib/utils";

/**
 * Shared loan-application journey indicator. Replaces the flat progress bar
 * with a visual route through the five application stages.
 */
export default function LoanProgressStepper({
  steps,
  current,
  title = "Loan journey",
}: {
  steps: string[];
  current: number;
  title?: string;
}) {
  const pct = steps.length <= 1 ? 100 : (current / (steps.length - 1)) * 100;

  return (
    <div className="rounded-xl border bg-gradient-to-br from-primary/10 via-background to-primary/5 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          {title}
        </p>
        <p className="text-[10px] font-medium text-muted-foreground">
          Step {current + 1} of {steps.length}
        </p>
      </div>

      <div className="relative">
        <div className="absolute left-4 right-4 top-4 h-1 rounded-full bg-muted" />
        <div
          className="absolute left-4 top-4 h-1 rounded-full bg-gradient-to-r from-primary to-primary/60 transition-all duration-500"
          style={{ width: `calc((100% - 2rem) * ${pct / 100})` }}
        />
        <div
          className="relative grid gap-1"
          style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
        >
          {steps.map((label, index) => {
            const done = index < current;
            const active = index === current;
            return (
              <div key={label} className="flex min-w-0 flex-col items-center text-center">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border-2 bg-background text-[11px] font-bold transition-all",
                    done && "border-primary bg-primary text-primary-foreground",
                    active && "scale-110 border-primary bg-primary text-primary-foreground shadow-md shadow-primary/25",
                    !done && !active && "border-muted-foreground/25 text-muted-foreground",
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : active ? <Sparkles className="h-3.5 w-3.5" /> : index + 1}
                </div>
                <span
                  className={cn(
                    "mt-1.5 hidden max-w-full truncate text-[9px] leading-tight sm:block",
                    active ? "font-semibold text-primary" : done ? "text-foreground/70" : "text-muted-foreground",
                  )}
                  title={label}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-center text-[11px] font-medium text-muted-foreground sm:hidden">
        {steps[current]}
      </p>
    </div>
  );
}
