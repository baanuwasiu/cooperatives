import { CalendarRange } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import {
  PERIOD_PRESETS,
  useReportingPeriod,
  type PeriodPreset,
} from "@/portals/staff/context/ReportingPeriodContext";

export default function ReportingPeriodControl() {
  const { startDate, endDate, preset, label, setPreset, setCustomRange } = useReportingPeriod();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 max-w-[15rem] gap-2 px-3 font-normal"
          title="Reporting period for ledgers, statements and period reports"
        >
          <CalendarRange className="h-4 w-4 shrink-0" />
          <span className="truncate">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 p-3">
        <div>
          <p className="text-sm font-semibold text-foreground">Reporting Period</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Applies to ledgers, statements and period reports.
          </p>
        </div>
        <Select value={preset} onValueChange={(value) => setPreset(value as PeriodPreset)}>
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIOD_PRESETS.map((option) => (
              <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {preset === "custom" && (
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs text-muted-foreground">
              <span>From</span>
              <Input
                type="date"
                className="h-9"
                value={format(startDate, "yyyy-MM-dd")}
                onChange={(event) => {
                  const next = event.target.value ? new Date(`${event.target.value}T00:00:00`) : null;
                  if (next) setCustomRange(next, endDate);
                }}
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              <span>To</span>
              <Input
                type="date"
                className="h-9"
                value={format(endDate, "yyyy-MM-dd")}
                onChange={(event) => {
                  const next = event.target.value ? new Date(`${event.target.value}T00:00:00`) : null;
                  if (next) setCustomRange(startDate, next);
                }}
              />
            </label>
          </div>
        )}
        <p className="rounded-lg bg-muted/50 px-2 py-1.5 text-[11px] text-muted-foreground">
          {label}
        </p>
      </PopoverContent>
    </Popover>
  );
}
