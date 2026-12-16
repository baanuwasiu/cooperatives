import { useRef } from "react";
import { Download, FileText } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { formatAmount } from "@/shared/utils/formatAmount";
import type { PaymentRow } from "@/shared/services/payments";
import logo from "@/shared/assets/images/cmsmcs_logo.png";

const NAIRA = "\u20A6";

/** Stable group PV number for the selected set of payments. */
export function paymentVoucherNumber(payments: PaymentRow[]): string {
  const key = payments.map((p) => p.paymentNo).sort().join("|");
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `PV-${(hash >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;
}

interface Props {
  payments: PaymentRow[];
  onOpenChange: (open: boolean) => void;
}

/**
 * One printable Payment Voucher for a selected group of paid payments.
 * The PV number is derived from the payment numbers, so the same paid batch
 * always produces the same voucher reference.
 */
export default function PaymentVoucherDialog({ payments, onOpenChange }: Props) {
  const voucherRef = useRef<HTMLDivElement>(null);
  const voucherNo = payments.length ? paymentVoucherNumber(payments) : "-";
  const total = payments.reduce((sum, p) => sum + p.amount, 0);
  const requestRefs = Array.from(new Set(payments.map((p) => p.requestReference).filter(Boolean)));
  const journalRefs = Array.from(new Set(payments.map((p) => p.journalEntryNo).filter(Boolean)));

  const download = async () => {
    if (!voucherRef.current || !payments.length) return;
    try {
      const html2pdf = (await import("html2pdf.js")).default;
      await html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: `${voucherNo}.pdf`,
          html2canvas: { scale: 2 },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        })
        .from(voucherRef.current)
        .save();
    } catch {
      window.print();
    }
  };

  return (
    <Dialog open={payments.length > 0} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" /> Payment Voucher
          </DialogTitle>
        </DialogHeader>

        {!!payments.length && (
          <div ref={voucherRef} className="bg-white p-8 text-black" style={{ fontFamily: "serif" }}>
            <div className="mb-5 flex items-center justify-between border-b-2 border-black pb-3">
              <div className="flex items-center gap-3">
                <img src={logo} alt="Cooperative Limited" className="h-12 w-12 object-contain" />
                <div>
                  <p className="text-base font-bold">COOPERATIVE LIMITED</p>
                  <p className="text-[11px]">Cooperative Limited · Abuja</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold">PAYMENT VOUCHER</p>
                <p className="font-mono text-xs">{voucherNo}</p>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm">
              <p><span className="text-gray-600">Date:</span> {new Date().toLocaleDateString("en-GB")}</p>
              <p><span className="text-gray-600">Payments:</span> {payments.length}</p>
              <p className="col-span-2"><span className="text-gray-600">Request refs:</span> <span className="font-mono">{requestRefs.join(", ") || "-"}</span></p>
              <p className="col-span-2"><span className="text-gray-600">Journal refs:</span> <span className="font-mono">{journalRefs.join(", ") || "-"}</span></p>
            </div>

            <table className="mb-4 w-full border-collapse border border-black text-xs">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-black px-2 py-1 text-left">SN</th>
                  <th className="border border-black px-2 py-1 text-left">Payment No</th>
                  <th className="border border-black px-2 py-1 text-left">User ID</th>
                  <th className="border border-black px-2 py-1 text-left">Payee</th>
                  <th className="border border-black px-2 py-1 text-left">Bank / Account</th>
                  <th className="border border-black px-2 py-1 text-left">Purpose</th>
                  <th className="border border-black px-2 py-1 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment, index) => (
                  <tr key={payment.id}>
                    <td className="border border-black px-2 py-1.5">{index + 1}</td>
                    <td className="border border-black px-2 py-1.5 font-mono">{payment.paymentNo}</td>
                    <td className="border border-black px-2 py-1.5 font-mono">{payment.memberStaffId ?? "-"}</td>
                    <td className="border border-black px-2 py-1.5">{payment.payeeName}</td>
                    <td className="border border-black px-2 py-1.5 font-mono">{payment.bankName} / {payment.bankAccountNo}</td>
                    <td className="border border-black px-2 py-1.5">{payment.purpose}</td>
                    <td className="border border-black px-2 py-1.5 text-right font-mono">{NAIRA}{formatAmount(payment.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td colSpan={6} className="border border-black px-2 py-1.5 text-center">Total</td>
                  <td className="border border-black px-2 py-1.5 text-right font-mono">{NAIRA}{formatAmount(total)}</td>
                </tr>
              </tfoot>
            </table>

            <p className="mb-10 text-xs">
              Being payment authorized and approved for the purposes stated above. This group voucher is traceable
              to the selected paid payments, their originating requests and their clearing journals.
            </p>

            <div className="grid grid-cols-3 gap-8 pt-8">
              <div className="border-t border-black pt-1 text-xs font-bold">PREPARED BY</div>
              <div className="border-t border-black pt-1 text-xs font-bold">APPROVED BY</div>
              <div className="border-t border-black pt-1 text-xs font-bold">RECEIVED BY</div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={download} className="gap-2"><Download className="h-4 w-4" /> Download PV</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
