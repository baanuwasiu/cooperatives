import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/shared/ui/sheet";
import LedgerStatementView from "@/portals/staff/components/ledgers/LedgerStatementView";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: string;
  type: string;
  accountId: string | null;
  title?: string;
};

/** Wide slide-over panel that shows an account statement without leaving the list. */
export default function LedgerStatementPanel({
  open,
  onOpenChange,
  category,
  type,
  accountId,
  title = "Statement",
}: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-[1100px] overflow-y-auto p-4 sm:p-6"
      >
        <SheetHeader className="mb-2">
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        {accountId && (
          <LedgerStatementView
            category={category}
            type={type}
            accountId={accountId}
            variant="panel"
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
