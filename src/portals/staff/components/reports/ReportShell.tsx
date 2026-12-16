import React, { forwardRef } from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "@/shared/ui/button";

interface ReportShellProps {
  title: string;
  subtitle: string;
  /** Extra controls before the standard CSV/PDF action buttons (for example a search box). */
  actions?: React.ReactNode;
  onExportCsv?: () => void;
  onExportPdf?: () => void;
  exportDisabled?: boolean;
  children: React.ReactNode;
}

/**
 * Shared report page header, matching the NCSP Finance report style.
 *
 * The report body itself is exposed through a forwarded ref so each statement
 * can hand its current DOM to the PDF exporter without duplicating markup.
 */
const ReportShell = forwardRef<HTMLDivElement, ReportShellProps>(function ReportShell({
  title,
  subtitle,
  actions,
  onExportCsv,
  onExportPdf,
  exportDisabled = false,
  children,
}, reportRef) {
  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-foreground">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {onExportCsv && (
            <Button size="sm" variant="outline" onClick={onExportCsv} disabled={exportDisabled}>
              <Download className="mr-1 h-4 w-4" /> Export CSV
            </Button>
          )}
          {onExportPdf && (
            <Button size="sm" variant="outline" onClick={onExportPdf} disabled={exportDisabled}>
              <FileText className="mr-1 h-4 w-4" /> Export PDF
            </Button>
          )}
        </div>
      </div>

      <div ref={reportRef} id="report-print-area">
        {children}
      </div>
    </div>
  );
});

export default ReportShell;
