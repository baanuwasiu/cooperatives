import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { formatAmount } from "@/shared/utils/formatAmount";

interface PayBillsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outstandingBalance: number;
  vendorName: string;
  onConfirm: (data: {
    amount: number;
    paymentMethod: string;
    administrator: string;
    reference: string;
  }) => void;
}

export default function PayBillsDialog({
  open,
  onOpenChange,
  outstandingBalance,
  vendorName,
  onConfirm,
}: PayBillsDialogProps) {
  const [amountOption, setAmountOption] = useState<"full" | "partial">("full");
  const [partialAmount, setPartialAmount] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("");
  const [selectedAdmin, setSelectedAdmin] = useState<string>("");
  const [reference, setReference] = useState<string>("");

  const paymentAmount =
    amountOption === "full" ? outstandingBalance : Number(partialAmount) || 0;

  const isAmountValid =
    amountOption === "full" ||
    (paymentAmount > 0 && paymentAmount <= outstandingBalance);

  useEffect(() => {
    if (!open) {
      setAmountOption("full");
      setPartialAmount("");
      setPaymentMethod("");
      setSelectedAdmin("");
      setReference("");
    }
  }, [open]);

  const paymentMethods = [
    { value: "bank-transfer", label: "Bank Transfer" },
    { value: "cheque", label: "Cheque" },
    { value: "cash", label: "Cash Payment" },
    { value: "mobile-money", label: "Mobile Money" },
  ];

  const administrators = [
    { value: "admin-001", label: "John Smith - Senior Admin" },
    { value: "admin-002", label: "Jane Doe - Finance Admin" },
    { value: "admin-003", label: "Mark Johnson - Operations Admin" },
  ];

  const handleConfirm = () => {
    if (paymentMethod && selectedAdmin && isAmountValid) {
      onConfirm({
        amount: paymentAmount,
        paymentMethod,
        administrator: selectedAdmin,
        reference,
      });
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pay Bill</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
            <p className="text-sm">
              <strong>Vendor:</strong> {vendorName}
            </p>
            <p className="text-sm">
              <strong>Outstanding Balance:</strong>{" "}
              <span className="font-semibold text-destructive">
                {formatAmount(outstandingBalance)}
              </span>
            </p>
          </div>

          {/* Amount Selection */}
          <div className="space-y-2">
            <Label>Amount to Pay</Label>
            <RadioGroup
              value={amountOption}
              onValueChange={(v) => setAmountOption(v as "full" | "partial")}
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="full" id="pay-full" />
                <Label htmlFor="pay-full" className="text-sm">
                  Full Outstanding — {formatAmount(outstandingBalance)}
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="partial" id="pay-partial" />
                <Label htmlFor="pay-partial" className="text-sm">
                  Specific Amount
                </Label>
              </div>
            </RadioGroup>
            {amountOption === "partial" && (
              <div className="pl-6 pt-1">
                <Input
                  type="number"
                  placeholder="Enter amount"
                  value={partialAmount}
                  onChange={(e) => setPartialAmount(e.target.value)}
                  min={0.01}
                  max={outstandingBalance}
                  step={0.01}
                  className="max-w-[200px]"
                />
                {partialAmount && !isAmountValid && (
                  <p className="text-xs text-destructive mt-1">
                    Amount must be between 0.01 and{" "}
                    {formatAmount(outstandingBalance)}
                  </p>
                )}
                {isAmountValid && paymentAmount > 0 && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Remaining balance after payment:{" "}
                    {formatAmount(outstandingBalance - paymentAmount)}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="space-y-2">
            <Label>Payment Method</Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger>
                <SelectValue placeholder="Select payment method" />
              </SelectTrigger>
              <SelectContent>
                {paymentMethods.map((method) => (
                  <SelectItem key={method.value} value={method.value}>
                    {method.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Payment Reference */}
          <div className="space-y-2">
            <Label>Payment Reference (Optional)</Label>
            <Input
              type="text"
              placeholder="e.g., Cheque #, Transfer ID"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>

          {/* Administrator */}
          <div className="space-y-2">
            <Label>Select Administrator for Approval</Label>
            <Select value={selectedAdmin} onValueChange={setSelectedAdmin}>
              <SelectTrigger>
                <SelectValue placeholder="Choose an administrator" />
              </SelectTrigger>
              <SelectContent>
                {administrators.map((admin) => (
                  <SelectItem key={admin.value} value={admin.value}>
                    {admin.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter className="flex justify-between">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!paymentMethod || !selectedAdmin || !isAmountValid}
          >
            Submit Payment Request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
