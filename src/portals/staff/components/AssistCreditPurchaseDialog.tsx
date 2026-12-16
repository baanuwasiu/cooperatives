import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle, ChevronLeft, ChevronRight, Clock, Loader2, Minus, Plus, Search,
  ShoppingBag, Trash2, XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import LoanProgressStepper from "@/shared/components/LoanProgressStepper";
import { listShopProducts, type ShopProduct } from "@/shared/services/products";
import {
  DEFAULT_SALARY_TRANCHES, getAppSettings, salaryTranchesFromSettings, type SalaryTranche,
} from "@/shared/services/appSettings";
import { getMemberAccountBalances, type MemberBalances } from "@/shared/services/memberAccounts";
import {
  listCreditSalesRequestsForMember, submitCreditSalesRequest,
  type CreditSalesItemPayload, type CreditSalesPayload,
} from "@/shared/services/requests";
import { formatAmount } from "@/shared/utils/formatAmount";
import { logActivity } from "@/shared/services/activityLog";
import type { MemberRow } from "@/shared/services/members";

type CartItem = {
  id: string;
  productId: string;
  name: string;
  price: number;
  quantity: number;
  total: number;
  image: string;
  unit: string;
  inStock: number;
};

const STEPS = ["Products", "Compliance", "Repayment Plan", "Review"];

export default function AssistCreditPurchaseDialog({
  member, submittedBy, onClose, onSubmitted,
}: {
  member: MemberRow;
  submittedBy: string | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, CartItem>>({});
  const [creditMonths, setCreditMonths] = useState(3);
  const [salaryTranches, setSalaryTranches] = useState<SalaryTranche[]>(DEFAULT_SALARY_TRANCHES);
  const [trancheSelection, setTrancheSelection] = useState("both");
  const [balances, setBalances] = useState<MemberBalances | null>(null);
  const [hasPending, setHasPending] = useState(false);
  const [activeWarningAck, setActiveWarningAck] = useState(false);
  const [authConsent, setAuthConsent] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      listShopProducts(),
      getAppSettings(),
      getMemberAccountBalances(member.id),
      listCreditSalesRequestsForMember(member.id),
    ]).then(([productRows, settings, memberBalances, history]) => {
      if (!active) return;
      setProducts(productRows);
      setCreditMonths(Number(settings.credit_purchase_months) || 3);
      const tranches = salaryTranchesFromSettings(settings);
      setSalaryTranches(tranches);
      setTrancheSelection(tranches.length >= 2 ? "both" : "none");
      setBalances(memberBalances);
      setHasPending(history.some((row) => row.status === "Pending"));
    }).catch((error: Error) => {
      if (active) toast.error("Could not load purchase data", { description: error.message });
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [member.id]);

  const cartItems = Object.values(cart);
  const cartTotal = cartItems.reduce((sum, item) => sum + item.total, 0);
  const repaymentMonths = Math.max(1, Number(creditMonths) || 3);
  const monthlyRecovery = Math.ceil(cartTotal / repaymentMonths);
  const hasActivePurchase = (balances?.totals.creditSales ?? 0) > 0.005;
  const allowMultiplePurchases = true;
  const hasTwoTranches = salaryTranches.length >= 2;
  const nextRecoveryMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  })();
  const nextRecoveryLabel = new Date(`${nextRecoveryMonth}-01`)
    .toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) =>
      !query || product.name.toLowerCase().includes(query) || product.sku.toLowerCase().includes(query)
    );
  }, [products, search]);

  function addProduct(product: ShopProduct) {
    if (product.quantityInStock <= 0) return;
    setCart((current) => {
      const existing = current[product.id];
      if (existing) {
        if (existing.quantity >= product.quantityInStock) {
          toast.error(`Only ${product.quantityInStock} units available`);
          return current;
        }
        const quantity = existing.quantity + 1;
        return { ...current, [product.id]: { ...existing, quantity, total: quantity * existing.price } };
      }
      return {
        ...current,
        [product.id]: {
          id: product.id,
          productId: product.id,
          name: product.name,
          price: product.sellingPrice,
          quantity: 1,
          total: product.sellingPrice,
          image: product.productImage ?? "",
          unit: product.unit,
          inStock: product.quantityInStock,
        },
      };
    });
  }

  function changeQuantity(productId: string, quantity: number) {
    setCart((current) => {
      const item = current[productId];
      if (!item) return current;
      if (quantity <= 0) {
        const next = { ...current };
        delete next[productId];
        return next;
      }
      if (quantity > item.inStock) {
        toast.error(`Only ${item.inStock} units available`);
        return current;
      }
      return {
        ...current,
        [productId]: { ...item, quantity, total: quantity * item.price },
      };
    });
  }

  const canContinue0 = cartItems.length > 0 && cartTotal > 0;
  const canContinue1 = !hasPending && (!hasActivePurchase || allowMultiplePurchases || activeWarningAck);
  const canSubmit = authConsent && cartTotal > 0 && !hasPending && !busy;

  async function submit() {
    if (!canSubmit) return;
    const items: CreditSalesItemPayload[] = cartItems.map((item) => ({
      productId: item.productId,
      productName: item.name,
      quantity: item.quantity,
      unitPrice: item.price,
      totalAmount: item.total,
    }));
    const repaymentTranches = !hasTwoTranches
      ? { selection: "none" as const, firstTrancheAmount: monthlyRecovery }
      : trancheSelection === "tranche1"
        ? { selection: "first" as const, firstTrancheAmount: monthlyRecovery }
        : trancheSelection === "tranche2"
          ? { selection: "second" as const, secondTrancheAmount: monthlyRecovery }
          : { selection: "both" as const, firstTrancheAmount: monthlyRecovery / 2, secondTrancheAmount: monthlyRecovery / 2 };

    const payload: CreditSalesPayload = {
      creditType: "credit-sales",
      staffId: member.staff_id,
      fullName: member.full_name,
      phone: member.phone ?? "",
      location: member.location ?? "",
      requestedAmount: cartTotal,
      purpose: cartItems.map((item) => `${item.quantity} × ${item.name}`).join(", "),
      items,
      repaymentPeriod: repaymentMonths,
      repaymentTranches,
      paymentAccounts: [],
      remarks: `Recovery starts ${nextRecoveryLabel}`,
    };

    setBusy(true);
    try {
      await submitCreditSalesRequest(member.id, submittedBy, payload);
      await logActivity({
        action: "assist.credit.submit",
        entityType: "member", entityId: member.id,
        summary: `Admin-submitted credit purchase of ₦${cartTotal.toLocaleString()} for ${member.full_name}`,
        metadata: { amount: cartTotal, items: cartItems.length, months: repaymentMonths },
      });
      toast.success("Credit purchase request submitted", {
        description: `Total ₦${formatAmount(cartTotal)} · ₦${formatAmount(monthlyRecovery)} monthly for ${repaymentMonths} months.`,
      });
      onSubmitted();
      onClose();
    } catch (error: any) {
      toast.error("Submit failed", { description: error.message });
    } finally {
      setBusy(false);
    }
  }

  const renderStep = () => {
    if (step === 0) return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">1. Select Products</h3>
            <p className="text-xs text-muted-foreground">Choose items for the member's credit purchase.</p>
          </div>
          <Badge variant="outline"><ShoppingBag className="mr-1 h-3 w-3" /> {cartItems.length} in cart</Badge>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search product name or SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {loading ? <div className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div> : (
          <div className="grid max-h-[38vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
            {filteredProducts.length === 0 ? <p className="col-span-2 py-8 text-center text-sm text-muted-foreground">No products available.</p> : filteredProducts.map((product) => {
              const selected = cart[product.id];
              return (
                <Card key={product.id} className="overflow-hidden">
                  <CardContent className="flex gap-3 p-3">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                      {product.productImage ? <img src={product.productImage} alt="" className="h-full w-full object-cover" /> : <ShoppingBag className="m-4 h-8 w-8 text-muted-foreground/40" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{product.name}</p>
                      <p className="text-xs text-primary">₦{formatAmount(product.sellingPrice)} / {product.unit}</p>
                      <p className="text-[10px] text-muted-foreground">{product.quantityInStock} in stock · {product.sku}</p>
                      {selected ? (
                        <div className="mt-2 flex items-center gap-1">
                          <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => changeQuantity(product.id, selected.quantity - 1)}><Minus className="h-3 w-3" /></Button>
                          <span className="w-7 text-center text-sm">{selected.quantity}</span>
                          <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => changeQuantity(product.id, selected.quantity + 1)}><Plus className="h-3 w-3" /></Button>
                          <Button size="icon" variant="ghost" className="ml-1 h-6 w-6 text-destructive" onClick={() => changeQuantity(product.id, 0)}><Trash2 className="h-3 w-3" /></Button>
                        </div>
                      ) : (
                        <Button size="sm" variant="outline" className="mt-2 h-7" disabled={product.quantityInStock <= 0} onClick={() => addProduct(product)}>
                          <Plus className="mr-1 h-3 w-3" /> Add
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
        <Card className="bg-muted/30"><CardContent className="p-3">
          <div className="mb-2 flex items-center justify-between text-sm font-semibold"><span>Cart</span><span>₦{formatAmount(cartTotal)}</span></div>
          {cartItems.length === 0 ? <p className="text-xs text-muted-foreground">No products selected yet.</p> : cartItems.map((item) => (
            <div key={item.id} className="flex justify-between py-0.5 text-xs"><span>{item.quantity} × {item.name}</span><span>₦{formatAmount(item.total)}</span></div>
          ))}
        </CardContent></Card>
      </div>
    );

    if (step === 1) return (
      <div className="space-y-4">
        <h3 className="text-base font-semibold">2. Compliance & Order Summary</h3>
        <Card><CardContent className="space-y-1 p-4 text-sm">
          {cartItems.map((item) => <div key={item.id} className="flex justify-between text-xs"><span>{item.quantity} × {item.name}</span><span>₦{formatAmount(item.total)}</span></div>)}
          <div className="mt-2 flex justify-between border-t pt-2 font-semibold"><span>Total</span><span>₦{formatAmount(cartTotal)}</span></div>
        </CardContent></Card>
        {hasPending && <Card className="border-yellow-300 bg-yellow-50/50"><CardContent className="flex gap-3 p-4"><Clock className="mt-0.5 h-5 w-5 shrink-0 text-yellow-600" /><div><p className="text-sm font-semibold text-yellow-800">Pending Application</p><p className="text-xs text-yellow-700">The member already has a pending credit purchase application.</p></div></CardContent></Card>}
        {hasActivePurchase && !allowMultiplePurchases && <Card className="border-destructive/30 bg-destructive/5"><CardContent className="flex gap-3 p-4"><XCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" /><div><p className="text-sm font-semibold text-destructive">Active Purchase Obligation</p><p className="text-xs text-muted-foreground">The member must complete the current purchase repayment first.</p></div></CardContent></Card>}
        {hasActivePurchase && allowMultiplePurchases && (
          <Card className="border-orange-300 bg-orange-50/50"><CardContent className="space-y-3 p-4">
            <div className="flex gap-3"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" /><div><p className="text-sm font-semibold text-orange-800">Active Purchase Warning</p><p className="text-xs text-orange-700">The member has an existing credit purchase obligation. If approved, the new amount joins the current balance.</p></div></div>
            <label className="flex items-start gap-2 pl-8 text-xs text-muted-foreground"><Checkbox checked={activeWarningAck} onCheckedChange={(v) => setActiveWarningAck(v === true)} className="mt-0.5" /> I understand and wish to proceed</label>
          </CardContent></Card>
        )}
      </div>
    );

    if (step === 2) return (
      <div className="space-y-4">
        <h3 className="text-base font-semibold">3. Repayment Plan</h3>
        <Card className="border-primary/20 bg-primary/5"><CardContent className="space-y-2 p-4 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Purchase amount</span><span className="font-semibold">₦{formatAmount(cartTotal)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Repayment period</span><span>{repaymentMonths} months</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Monthly deduction</span><span className="font-semibold">₦{formatAmount(monthlyRecovery)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Starts</span><span>{nextRecoveryLabel}</span></div>
          <div className="flex justify-between border-t pt-2 font-semibold"><span>Total repayment</span><span>₦{formatAmount(monthlyRecovery * repaymentMonths)}</span></div>
        </CardContent></Card>
        {hasTwoTranches ? (
          <div className="space-y-2">
            <Label>Deduction tranche</Label>
            <Select value={trancheSelection} onValueChange={setTrancheSelection}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="both">Both tranches (days {salaryTranches[0]?.day} and {salaryTranches[1]?.day})</SelectItem>
                <SelectItem value="tranche1">{salaryTranches[0]?.label} only (day {salaryTranches[0]?.day})</SelectItem>
                <SelectItem value="tranche2">{salaryTranches[1]?.label} only (day {salaryTranches[1]?.day})</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Monthly deduction is split automatically: ₦{formatAmount(monthlyRecovery / 2)} per tranche.</p>
          </div>
        ) : <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">Salary is paid once. Recovery is a single monthly deduction.</div>}
      </div>
    );

    return (
      <div className="space-y-4">
        <h3 className="text-base font-semibold">4. Review & Submit</h3>
        <Card><CardContent className="space-y-2 p-4">
          <p className="text-sm font-semibold">Order Items</p>
          {cartItems.map((item) => <div key={item.id} className="flex justify-between text-sm"><span>{item.quantity} × {item.name}</span><span>₦{formatAmount(item.total)}</span></div>)}
          <div className="flex justify-between border-t pt-2 font-semibold"><span>Total</span><span>₦{formatAmount(cartTotal)}</span></div>
        </CardContent></Card>
        <Card><CardContent className="grid grid-cols-2 gap-y-1.5 p-4 text-xs">
          <span className="text-muted-foreground">Repayment period</span><span className="text-right">{repaymentMonths} months</span>
          <span className="text-muted-foreground">Monthly deduction</span><span className="text-right">₦{formatAmount(monthlyRecovery)}</span>
          <span className="text-muted-foreground">Deduction tranche</span><span className="text-right">{!hasTwoTranches ? "Single deduction" : trancheSelection === "tranche1" ? `${salaryTranches[0]?.label} only` : trancheSelection === "tranche2" ? `${salaryTranches[1]?.label} only` : "Both tranches"}</span>
          <span className="text-muted-foreground">Recovery starts</span><span className="text-right">{nextRecoveryLabel}</span>
        </CardContent></Card>
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground">
          I confirm the selected items, stock availability and repayment plan on behalf of {member.full_name}.
        </div>
        <label className="flex items-start gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
          <Checkbox checked={authConsent} onCheckedChange={(v) => setAuthConsent(v === true)} className="mt-0.5" />
          I authorize submission of this credit purchase and agree to the repayment deductions.
        </label>
      </div>
    );
  };

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>Credit Purchase Request</SheetTitle>
          <SheetDescription>{member.full_name} · {member.staff_id} — admin-assisted purchase using the member shop flow.</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4">
          <LoanProgressStepper steps={STEPS} current={step} title="Purchase journey" />
          {renderStep()}
        </div>
        <SheetFooter className="mt-5 gap-2 pt-4">
          <Button type="button" variant="outline" onClick={step === 0 ? onClose : () => setStep((s) => Math.max(0, s - 1))} disabled={busy}>
            {step === 0 ? "Cancel" : <><ChevronLeft className="mr-1 h-4 w-4" /> Back</>}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button
              type="button"
              disabled={busy || (step === 0 && !canContinue0) || (step === 1 && !canContinue1)}
              onClick={() => setStep((s) => s + 1)}
            >
              Proceed <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          ) : (
            <Button type="button" onClick={submit} disabled={!canSubmit}>
              {busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting…</> : "Submit Application"}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
