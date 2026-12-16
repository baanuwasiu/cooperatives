import RequestAvailabilityNotice, { useRequestAvailability } from "@/portals/member/components/RequestAvailabilityNotice";
import { useState, useEffect } from "react";
import { 
  ShoppingBag, 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  CreditCard,
  Clock,
  XCircle,
  AlertCircle,
  ChevronRight,
  ChevronLeft,
  Package,
  Landmark,
  CheckCircle2
} from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Checkbox } from "@/shared/ui/checkbox";
import { Progress } from "@/shared/ui/progress";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import { useAuth } from "@/shared/AuthContext";
import { listShopProducts, type ShopProduct } from "@/shared/services/products";
import { loadLedgerStatements } from "@/shared/services/memberStatement";
import { DEFAULT_SALARY_TRANCHES, getAppSettings, salaryTranchesFromSettings, type SalaryTranche } from "@/shared/services/appSettings";
import { memberPurchaseObligations } from "@/portals/member/data/memberPortalData";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";
import {
  submitCreditSalesRequest,
  listCreditSalesRequestsForMember,
  type CreditSalesRow,
  type CreditSalesItemPayload,
} from "@/shared/services/requests";

// Mock cooperative bank details
const cooperativeBank = {
  accountName: "Cooperative Limited",
  bankName: "First Bank of Nigeria",
  accountNumber: "2012345678"
};

// Extended product type with quantity
interface SelectedProduct {
  id: string;
  name: string;
  price: number;
  quantity: number;
  total: number;
  image: string;
  unit: string;
  inStock: number;
}

const MemberShopping = () => {
  const { member } = useMemberAuth();
  const { member: liveMember, user } = useAuth();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItems, setSelectedItems] = useState<Map<string, SelectedProduct>>(new Map());
  const [showCart, setShowCart] = useState(false);
  const [activeTab, setActiveTab] = useState("shop");
  const [purchaseHistory, setPurchaseHistory] = useState<CreditSalesRow[]>([]);
  const [openingPurchase, setOpeningPurchase] = useState<{ amount: number; date: string } | null>(null);
  const [selectedPurchase, setSelectedPurchase] = useState<CreditSalesRow | null>(null);
  const [purchaseObligations, setPurchaseObligations] = useState([]);
  const [submittingPurchase, setSubmittingPurchase] = useState(false);

  // Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [creditMonths, setCreditMonths] = useState(3);
  const [salaryTranches, setSalaryTranches] = useState<SalaryTranche[]>(DEFAULT_SALARY_TRANCHES);
  const [trancheSelection, setTrancheSelection] = useState("both");
  const [authConsent, setAuthConsent] = useState(false);
  const [activeWarningAck, setActiveWarningAck] = useState(false);

  // Quantity modal state
  const [quantityModalOpen, setQuantityModalOpen] = useState(false);
  const [selectedProductForQuantity, setSelectedProductForQuantity] = useState(null);
  const [tempQuantity, setTempQuantity] = useState(1);

  // Settings (mock - would come from context)
  const allowMultiplePurchases = true;

  const reloadHistory = async () => {
    if (!liveMember?.id) return;
    try {
      const [rows, statements] = await Promise.all([
        listCreditSalesRequestsForMember(liveMember.id),
        loadLedgerStatements(liveMember.id, [
          { ledgerType: "credit_sales", label: "Credit Purchase" },
        ]).catch(() => []),
      ]);
      setPurchaseHistory(rows);
      const creditStatement = statements.find((s) => s.ledgerType === "credit_sales");
      const opening = creditStatement?.rows.find(
        (row) => /opening balance/i.test(row.description) && row.amount > 0,
      );
      setOpeningPurchase(opening ? { amount: opening.amount, date: opening.date } : null);
    } catch (e: any) {
      console.error("Failed to load purchase history", e);
    }
  };

  useEffect(() => {
    if (member) {
      listShopProducts()
        .then((rows) => setProducts(rows as any))
        .catch((e) => toast.error(e.message ?? "Failed to load products"));
      getAppSettings()
        .then((settings) => {
          setCreditMonths(Number(settings.credit_purchase_months) || 3);
          const tranches = salaryTranchesFromSettings(settings);
          setSalaryTranches(tranches);
          setTrancheSelection(tranches.length === 2 ? "both" : "none");
        })
        .catch(() => {});
      const obligations = memberPurchaseObligations[member.memberId] || [];
      setPurchaseObligations(obligations);
    }
  }, [member]);

  useEffect(() => { reloadHistory(); }, [liveMember?.id]);

  
  // Load selected items from localStorage
  useEffect(() => {
    if (member) {
      const saved = localStorage.getItem(`selected_${member.memberId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        const restoredMap = new Map();
        parsed.forEach(item => restoredMap.set(item.id, item));
        setSelectedItems(restoredMap);
      }
    }
  }, [member]);
  
  // Save selected items to localStorage
  useEffect(() => {
    if (member && selectedItems.size > 0) {
      const toSave = Array.from(selectedItems.values());
      localStorage.setItem(`selected_${member.memberId}`, JSON.stringify(toSave));
    } else if (member && selectedItems.size === 0) {
      localStorage.removeItem(`selected_${member.memberId}`);
    }
  }, [selectedItems, member]);
  
  const requestAvailability = useRequestAvailability("credit-sales");
  if (!member) return null;
  
  const filteredProducts = products.filter((product) => {
    const query = searchTerm.trim().toLowerCase();
    return !query || product.name.toLowerCase().includes(query);
  });
  
  // Toggle product selection
  const toggleProduct = (product) => {
    if (selectedItems.has(product.id)) {
      // Remove from selection
      const newMap = new Map(selectedItems);
      newMap.delete(product.id);
      setSelectedItems(newMap);
      toast.info(`${product.name} removed from cart`);
    } else {
      // Add to selection - open quantity modal
      setSelectedProductForQuantity(product);
      setTempQuantity(1);
      setQuantityModalOpen(true);
    }
  };
  
  // Confirm add with quantity
  const confirmAddWithQuantity = () => {
    const product = selectedProductForQuantity;
    if (tempQuantity > product.quantityInStock) {
      toast.error(`Only ${product.quantityInStock} units available`);
      return;
    }
    
    const newItem = {
      id: product.id,
      name: product.name,
      price: product.sellingPrice,
      quantity: tempQuantity,
      total: tempQuantity * product.sellingPrice,
      image: product.productImage,
      unit: product.unit,
      inStock: product.quantityInStock
    };
    
    const newMap = new Map(selectedItems);
    newMap.set(product.id, newItem);
    setSelectedItems(newMap);
    toast.success(`${tempQuantity} × ${product.name} added to cart`);
    setQuantityModalOpen(false);
    setSelectedProductForQuantity(null);
    setTempQuantity(1);
  };
  
  // Update quantity of selected item
  const updateSelectedQuantity = (productId, newQuantity) => {
    const item = selectedItems.get(productId);
    if (!item) return;
    
    const product = products.find(p => p.id === productId);
    if (newQuantity > product.quantityInStock) {
      toast.error(`Only ${product.quantityInStock} units available`);
      return;
    }
    
    if (newQuantity < 1) {
      const newMap = new Map(selectedItems);
      newMap.delete(productId);
      setSelectedItems(newMap);
      toast.info(`${item.name} removed from cart`);
    } else {
      const updatedItem = { ...item, quantity: newQuantity, total: newQuantity * item.price };
      const newMap = new Map(selectedItems);
      newMap.set(productId, updatedItem);
      setSelectedItems(newMap);
    }
  };
  
  const removeFromCart = (productId) => {
    const newMap = new Map(selectedItems);
    const item = newMap.get(productId);
    newMap.delete(productId);
    setSelectedItems(newMap);
    toast.info(`${item?.name} removed from cart`);
  };
  
  const cartItems = Array.from(selectedItems.values());
  const cartTotal = cartItems.reduce((sum, item) => sum + item.total, 0);
  const hasActivePurchase = purchaseObligations.some(po => po.status === "Active");
  const pendingPurchaseApplication = purchaseHistory.some(ph => ph.status === "Pending");
  
  // Recovery schedule is calculated from organisation settings.
  const repaymentMonths = Math.max(1, Number(creditMonths) || 3);
  const monthlyRecovery = Math.ceil(cartTotal / repaymentMonths);
  const nextRecoveryMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  })();
  const nextRecoveryLabel = new Date(`${nextRecoveryMonth}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const hasTwoTranches = salaryTranches.length === 2;

  const canProceedStep0 = !pendingPurchaseApplication && (!hasActivePurchase || allowMultiplePurchases || activeWarningAck);
  const canProceedStep1 = cartTotal > 0 && monthlyRecovery > 0;
  const canProceedStep2 = authConsent;
  
  const resetWizard = () => {
    setStep(0);
    setTrancheSelection(hasTwoTranches ? "both" : "none");
    setAuthConsent(false);
    setActiveWarningAck(false);
  };
  
  const handleCheckout = () => {
    if (cartItems.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    setWizardOpen(true);
  };
  
  const handleSubmitPurchase = async () => {
    if (!liveMember?.id || !user?.id || !member) {
      toast.error("You must be signed in to submit a purchase request.");
      return;
    }
    setSubmittingPurchase(true);
    try {
      const items: CreditSalesItemPayload[] = cartItems.map((item) => ({
        productId: typeof item.id === "string" ? item.id : null,
        productName: item.name,
        quantity: item.quantity,
        unitPrice: item.price,
        totalAmount: item.total,
      }));
      const purpose = cartItems.map((i) => `${i.quantity} × ${i.name}`).join(", ");
      const repaymentTranches = !hasTwoTranches
        ? { selection: "none" as const, firstTrancheAmount: monthlyRecovery }
        : trancheSelection === "tranche1"
          ? { selection: "first" as const, firstTrancheAmount: monthlyRecovery }
          : trancheSelection === "tranche2"
            ? { selection: "second" as const, secondTrancheAmount: monthlyRecovery }
            : { selection: "both" as const, firstTrancheAmount: monthlyRecovery / 2, secondTrancheAmount: monthlyRecovery / 2 };

      await submitCreditSalesRequest(liveMember.id, user.id, {
        creditType: "credit-sales",
        staffId: member.memberId,
        fullName: member.fullName,
        phone: member.telephone || "",
        location: member.location || "",
        requestedAmount: cartTotal,
        purpose,
        items,
        repaymentPeriod: repaymentMonths,
        repaymentTranches,
        paymentAccounts: [],
        remarks: `Recovery starts ${nextRecoveryLabel}`,
      });
      await reloadHistory();
      setSelectedItems(new Map());
      setShowCart(false);
      setWizardOpen(false);
      resetWizard();
      toast.success(`Purchase application submitted! Total: ₦${formatAmount(cartTotal)}. Monthly repayment: ₦${formatAmount(monthlyRecovery)} for ${repaymentMonths} months.`);
    } catch (e: any) {
      toast.error(e.message ?? "Failed to submit purchase application");
    } finally {
      setSubmittingPurchase(false);
    }
  };
  
  const getStatusColor = (status) => {
    switch(status) {
      case "Pending": return "bg-yellow-100 text-yellow-800";
      case "Approved": return "bg-blue-100 text-blue-800";
      case "Fulfilled": return "bg-green-100 text-green-800";
      case "Rejected": return "bg-red-100 text-red-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };
  
  // Wizard steps
  const stepLabels = ["Compliance", "Repayment Plan", "Review"];
  
  const renderWizardStep = () => {
    switch(step) {
      case 0:
        return (
          <div className="space-y-4">
            <Card className="bg-muted/30">
              <CardContent className="p-4">
                <p className="text-sm font-semibold mb-2">Order Summary</p>
                {cartItems.map(item => (
                  <div key={item.id} className="flex justify-between text-sm mb-1">
                    <span>{item.quantity} × {item.name}</span>
                    <span>₦{formatAmount(item.total)}</span>
                  </div>
                ))}
                <div className="border-t pt-2 mt-2 flex justify-between font-bold">
                  <span>Total</span>
                  <span>₦{formatAmount(cartTotal)}</span>
                </div>
              </CardContent>
            </Card>
            
            {pendingPurchaseApplication && (
              <Card className="border-yellow-300 bg-yellow-50/50">
                <CardContent className="p-4 flex gap-3">
                  <Clock className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-yellow-800">Pending Application</p>
                    <p className="text-xs text-yellow-700">You already have a pending credit purchase application. Please wait for it to be processed.</p>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {hasActivePurchase && !allowMultiplePurchases && (
              <Card className="border-destructive/30 bg-destructive/5">
                <CardContent className="p-4 flex gap-3">
                  <XCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-destructive">Active Purchase Obligation</p>
                    <p className="text-xs text-muted-foreground">Please complete your current purchase repayment before making another credit purchase.</p>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {hasActivePurchase && allowMultiplePurchases && (
              <Card className="border-orange-300 bg-orange-50/50">
                <CardContent className="p-4 space-y-3">
                  <div className="flex gap-3">
                    <AlertCircle className="h-5 w-5 text-orange-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-orange-800">Active Purchase Warning</p>
                      <p className="text-xs text-orange-700">You have an existing credit purchase obligation. If approved, the new amount will be added to your current balance and repayment will be combined.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 pl-8">
                    <Checkbox checked={activeWarningAck} onCheckedChange={(v) => setActiveWarningAck(v === true)} className="mt-0.5" />
                    <label className="text-xs text-muted-foreground cursor-pointer" onClick={() => setActiveWarningAck(!activeWarningAck)}>
                      I understand and wish to proceed
                    </label>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        );
        
      case 1:
        return (
          <div className="space-y-4">
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="space-y-2 p-4 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Purchase amount</span><span className="font-semibold">₦{formatAmount(cartTotal)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Repayment period</span><span>{repaymentMonths} months</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Monthly deduction</span><span className="font-semibold">₦{formatAmount(monthlyRecovery)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Starts</span><span>{nextRecoveryLabel}</span></div>
                <div className="flex justify-between border-t pt-2 font-semibold"><span>Total repayment</span><span>₦{formatAmount(monthlyRecovery * repaymentMonths)}</span></div>
              </CardContent>
            </Card>

            {hasTwoTranches ? (
              <div className="space-y-2">
                <label className="text-sm font-medium">Deduction tranche</label>
                <Select value={trancheSelection} onValueChange={setTrancheSelection}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="both">Both tranches (on the {salaryTranches[0]?.day} and {salaryTranches[1]?.day})</SelectItem>
                    <SelectItem value="tranche1">{salaryTranches[0]?.label} only (on the {salaryTranches[0]?.day})</SelectItem>
                    <SelectItem value="tranche2">{salaryTranches[1]?.label} only (on the {salaryTranches[1]?.day})</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Monthly deduction is split automatically: ₦{formatAmount(monthlyRecovery / 2)} per tranche.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                Salary is paid once. Recovery is a single monthly deduction.
              </div>
            )}
          </div>
        );
        
      case 2:
        return (
          <div className="space-y-4">
            <Card>
              <CardContent className="p-4 space-y-2">
                <p className="font-semibold text-sm">Order Items</p>
                {cartItems.map(item => (
                  <div key={item.id} className="flex justify-between text-sm">
                    <span>{item.quantity} × {item.name}</span>
                    <span>₦{formatAmount(item.total)}</span>
                  </div>
                ))}
                <div className="border-t pt-2 flex justify-between font-semibold">
                  <span>Total</span>
                  <span>₦{formatAmount(cartTotal)}</span>
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4 space-y-2">
                <p className="font-semibold text-sm">Repayment Plan</p>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                  <span className="text-muted-foreground">Monthly Amount</span>
                  <span className="text-right">₦{formatAmount(monthlyRecovery)}</span>
                  <span className="text-muted-foreground">Duration</span>
                  <span className="text-right">{repaymentMonths} months</span>
                  <span className="text-muted-foreground">Start Month</span>
                  <span className="text-right">{nextRecoveryLabel}</span>
                  <span className="text-muted-foreground">Deduction Tranche</span>
                  <span className="text-right capitalize">{!hasTwoTranches ? "Single deduction" : trancheSelection === "both" ? "Both tranches" : trancheSelection === "tranche1" ? `${salaryTranches[0]?.label} only` : `${salaryTranches[1]?.label} only`}</span>
                </div>
              </CardContent>
            </Card>

            <div className="flex items-start gap-3 p-3 bg-muted/40 rounded-lg">
              <Checkbox checked={authConsent} onCheckedChange={(v) => setAuthConsent(v === true)} className="mt-0.5" />
              <label className="text-xs text-muted-foreground cursor-pointer" onClick={() => setAuthConsent(!authConsent)}>
                I authorize Cooperative Limited to deduct the monthly repayment from my Savings Account with the Cooperative.
              </label>
            </div>
          </div>
        );
        
      default: return null;
    }
  };
  
return (
    <div className="p-4 md:p-6 space-y-4 max-w-7xl mx-auto app-stagger">
      {!requestAvailability.loading && !requestAvailability.open && (
        <RequestAvailabilityNotice message={requestAvailability.message} />
      )}
      {/* Header with Cart */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-foreground">Shopping Portal</h1>
        <Button size="sm" onClick={() => setShowCart(true)} className="relative bg-gradient-to-r from-primary to-primary/80 shadow-md shadow-primary/25 hover:brightness-105">
          <ShoppingBag className="h-4 w-4 mr-2" />
          Cart
          {cartItems.length > 0 && (
            <Badge className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center bg-background p-0 text-foreground shadow-sm">
              {cartItems.length}
            </Badge>
          )}
        </Button>
      </div>
      
      {/* Active Purchase Obligation Summary (if any) */}
      {purchaseObligations.length > 0 && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">Active Purchase Obligation</span>
              </div>
              <Badge variant="outline" className="text-primary border-primary/30">Repaying</Badge>
            </div>
            {purchaseObligations.map(po => (
              <div key={po.id} className="mt-2 space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Balance</span>
                  <span className="font-semibold">₦{formatAmount(po.balance)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Monthly: ₦{formatAmount(po.monthlyRepayment)}</span>
                  <span>{po.monthsRemaining} months remaining</span>
                </div>
                <Progress value={((po.totalAmount - po.balance) / po.totalAmount) * 100} className="h-1.5" />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      
      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="shop">Shop</TabsTrigger>
          <TabsTrigger value="history">Purchase History</TabsTrigger>
        </TabsList>
        
        <TabsContent value="shop" className="space-y-4 mt-4">
          {/* Search and Filter */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search products..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{filteredProducts.length} product{filteredProducts.length === 1 ? "" : "s"}</span>
            {searchTerm && (
              <button className="text-primary hover:underline" onClick={() => setSearchTerm("")}>
                Clear search
              </button>
            )}
          </div>
          {/* Products Grid - Responsive */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
            {filteredProducts.map((product) => {
              const isSelected = selectedItems.has(product.id);
              const selectedItem = selectedItems.get(product.id);
              
              return (
                <Card 
                  key={product.id} 
                  className={`app-card-press cursor-pointer hover:shadow-md ${
                    isSelected ? 'border-primary bg-primary/5' : ''
                  }`}
                  onClick={() => toggleProduct(product)}
                >
                  <CardContent className="p-3">
                    <div className="mb-2 h-32 w-full overflow-hidden rounded-md bg-muted/40">
                      {product.productImage ? (
                        <img
                          src={product.productImage}
                          alt={product.name}
                          className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <Package className="h-9 w-9 text-muted-foreground/40" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col">
                      <div className="flex items-start justify-between gap-1">
                        <h3 className={`font-semibold text-sm truncate flex-1 ${isSelected ? 'text-primary' : ''}`}>
                          {product.name}
                        </h3>
                        {isSelected && <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <Badge variant={product.quantityInStock > 5 ? "secondary" : product.quantityInStock > 0 ? "outline" : "destructive"} className="text-[10px]">
                          {product.quantityInStock > 5 ? "In stock" : product.quantityInStock > 0 ? `Low stock: ${product.quantityInStock}` : "Out of stock"}
                        </Badge>
                        {product.unit && <span className="text-[10px] text-muted-foreground">per {product.unit}</span>}
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <p className="text-base font-bold text-primary">₦{formatAmount(product.sellingPrice)}</p>
                        {isSelected && selectedItem && (
                          <span className="text-sm font-semibold text-primary">{selectedItem.quantity}</span>
                        )}
                      </div>
                      {isSelected && selectedItem && (
                        <div className="mt-1 text-xs text-muted-foreground text-right">
                          Subtotal: ₦{formatAmount(selectedItem.total)}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          
          {filteredProducts.length === 0 && (
            <div className="text-center py-12 col-span-full">
              <Package className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">No products found</p>
            </div>
          )}
        </TabsContent>
        
        <TabsContent value="history" className="space-y-4 mt-4">
          {/* Purchase history content - keep same as before */}
          {purchaseHistory.length === 0 && !openingPurchase ? (
            <Card>
              <CardContent className="py-12 text-center">
                <ShoppingBag className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground">No purchase history</p>
              </CardContent>
            </Card>
          ) : (
            <>
              {openingPurchase && (
                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Landmark className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">Opening Balance</p>
                        <p className="text-[11px] text-muted-foreground">
                          Brought forward from the previous system
                          {openingPurchase.date ? ` · ${new Date(openingPurchase.date).toLocaleDateString()}` : ""}
                        </p>
                      </div>
                      <p className="shrink-0 font-mono text-sm font-semibold">NGN {formatAmount(openingPurchase.amount)}</p>
                    </div>
                  </CardContent>
                </Card>
              )}
              {purchaseHistory.map((order) => {
              const obligation = purchaseObligations.find(
                (o) => Math.abs(Number(o.totalAmount) - Number(order.payload.requestedAmount)) < 1,
              );
              const isActive = order.status === "Approved" || order.status === "Fulfilled" || obligation?.status === "Active";
              const statusText = order.status === "Approved" ? "Awaiting pickup" : order.status === "Fulfilled" ? "Fulfilled" : order.status;
              const pickupId = order.payload.pickupCode || order.reference || order.id.toUpperCase();
              const total = Number(obligation?.totalAmount ?? order.payload.requestedAmount) || 0;
              const balance = Number(obligation?.balance ?? total) || 0;
              const paidPct = total > 0 ? Math.min(100, Math.max(0, ((total - balance) / total) * 100)) : 0;
              const itemCount = (order.payload.items ?? []).reduce((sum, item) => sum + item.quantity, 0);
              return (
                <Card key={order.id} className="cursor-pointer transition-shadow hover:shadow-md" onClick={() => setSelectedPurchase(order)}>
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">NGN {formatAmount(order.payload.requestedAmount)}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {new Date(order.createdAt).toLocaleDateString()} · {itemCount} item{itemCount === 1 ? "" : "s"}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">Pickup ID: {pickupId}</p>
                      </div>
                      <Badge className={getStatusColor(order.status)}>{statusText}</Badge>
                    </div>
                    {isActive && (
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Repayment progress</span>
                          <span>{paidPct.toFixed(0)}%</span>
                        </div>
                        <Progress value={paidPct} className="mt-1 h-1.5" />
                        {obligation?.monthsRemaining != null && (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            About {obligation.monthsRemaining} month{obligation.monthsRemaining === 1 ? "" : "s"} remaining
                          </p>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
              })}
            </>
          )}
        </TabsContent>
      </Tabs>
      
      <Dialog open={!!selectedPurchase} onOpenChange={(open) => { if (!open) setSelectedPurchase(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          {selectedPurchase && (() => {
            const order = selectedPurchase;
            const obligation = purchaseObligations.find(
              (o) => Math.abs(Number(o.totalAmount) - Number(order.payload.requestedAmount)) < 1,
            );
            const total = Number(obligation?.totalAmount ?? order.payload.requestedAmount) || 0;
            const balance = Number(obligation?.balance ?? total) || 0;
            const paidPct = total > 0 ? Math.min(100, Math.max(0, ((total - balance) / total) * 100)) : 0;
            const trancheLabel = order.payload.repaymentTranches?.selection === "both"
              ? "Both tranches"
              : order.payload.repaymentTranches?.selection === "first"
                ? "First tranche only"
                : order.payload.repaymentTranches?.selection === "second"
                  ? "Second tranche only"
                  : "Single deduction";
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center justify-between gap-2">
                    <span>Purchase Details</span>
                    <Badge className={getStatusColor(order.status)}>{order.status === "Approved" ? "Awaiting pickup" : order.status === "Fulfilled" ? "Fulfilled" : order.status}</Badge>
                  </DialogTitle>
                </DialogHeader>

                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Pickup ID: <strong className="font-mono font-bold text-foreground">{order.payload.pickupCode || order.reference || order.id.toUpperCase()}</strong></span>
                    <span>{new Date(order.createdAt).toLocaleDateString()}</span>
                  </div>

                  <div className="overflow-hidden rounded-lg border">
                    <div className="grid grid-cols-[1fr_45px_90px] gap-2 bg-muted/40 px-3 py-2 text-[11px] font-medium text-muted-foreground">
                      <span>Item</span><span className="text-center">Qty</span><span className="text-right">Amount</span>
                    </div>
                    <div className="divide-y">
                      {(order.payload.items ?? []).map((item, index) => (
                        <div key={index} className="grid grid-cols-[1fr_45px_90px] gap-2 px-3 py-2 text-xs">
                          <span className="min-w-0 truncate">{item.productName}</span>
                          <span className="text-center">{item.quantity}</span>
                          <span className="text-right font-medium">NGN {formatAmount(item.totalAmount)}</span>
                        </div>
                      ))}
                      {(!order.payload.items || order.payload.items.length === 0) && (
                        <p className="px-3 py-3 text-xs text-muted-foreground">{order.payload.purpose}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <span className="text-muted-foreground">Purchase amount</span>
                    <span className="text-right font-semibold">NGN {formatAmount(order.payload.requestedAmount)}</span>
                    <span className="text-muted-foreground">Repayment period</span>
                    <span className="text-right">{order.payload.repaymentPeriod} months</span>
                    <span className="text-muted-foreground">Monthly deduction</span>
                    <span className="text-right">NGN {formatAmount(Math.ceil(order.payload.requestedAmount / Math.max(1, order.payload.repaymentPeriod)))}</span>
                    <span className="text-muted-foreground">Deduction tranche</span>
                    <span className="text-right">{trancheLabel}</span>
                    {order.payload.remarks && (
                      <>
                        <span className="text-muted-foreground">Recovery start</span>
                        <span className="text-right">{order.payload.remarks.replace("Recovery starts ", "")}</span>
                      </>
                    )}
                  </div>

                  {(order.status === "Approved" || order.status === "Fulfilled") && (
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Repayment progress</span>
                        <span className="font-semibold">{paidPct.toFixed(0)}%</span>
                      </div>
                      <Progress value={paidPct} className="mt-2 h-1.5" />
                      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
                        <span>Paid: NGN {formatAmount(total - balance)}</span>
                        <span>Balance: NGN {formatAmount(balance)}</span>
                      </div>
                    </div>
                  )}

                  {order.reviewerNotes && order.status === "Rejected" && (
                    <p className="text-xs italic text-muted-foreground">{order.reviewerNotes}</p>
                  )}
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Cart Dialog */}
      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Shopping Cart ({cartItems.length} items)</DialogTitle>
          </DialogHeader>
          {cartItems.length === 0 ? (
            <div className="text-center py-8">
              <ShoppingBag className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">Your cart is empty</p>
              <p className="text-xs text-muted-foreground mt-1">Tap on products to add them</p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {cartItems.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                    {item.image && <img src={item.image} alt={item.name} className="w-12 h-12 object-cover rounded" />}
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{item.name}</p>
                      <p className="text-xs text-muted-foreground">₦{formatAmount(item.price)} / {item.unit}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => updateSelectedQuantity(item.id, item.quantity - 1)}>
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="text-sm w-8 text-center">{item.quantity}</span>
                        <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => updateSelectedQuantity(item.id, item.quantity + 1)}>
                          <Plus className="h-3 w-3" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" onClick={() => removeFromCart(item.id)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    <p className="font-semibold text-sm">₦{formatAmount(item.total)}</p>
                  </div>
                ))}
              </div>
              <div className="border-t pt-4 flex justify-between font-bold">
                <span>Total</span>
                <span className="text-primary">₦{formatAmount(cartTotal)}</span>
              </div>
              <Button className="w-full mt-2" onClick={() => { setShowCart(false); handleCheckout(); }}>
                Proceed to Checkout
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      {/* Quantity Modal */}
      <Dialog open={quantityModalOpen} onOpenChange={setQuantityModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Select Quantity</DialogTitle>
          </DialogHeader>
          {selectedProductForQuantity && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                {selectedProductForQuantity.productImage && (
                  <img 
                    src={selectedProductForQuantity.productImage} 
                    alt={selectedProductForQuantity.name} 
                    className="w-16 h-16 object-cover rounded-lg"
                  />
                )}
                <div>
                  <p className="font-semibold">{selectedProductForQuantity.name}</p>
                  <p className="text-sm text-primary">₦{formatAmount(selectedProductForQuantity.sellingPrice)}</p>
                </div>
              </div>
              
              <div className="flex items-center justify-center gap-4">
                <Button 
                  variant="outline" 
                  size="icon" 
                  className="h-10 w-10"
                  onClick={() => setTempQuantity(Math.max(1, tempQuantity - 1))}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="text-2xl font-bold w-16 text-center">{tempQuantity}</span>
                <Button 
                  variant="outline" 
                  size="icon" 
                  className="h-10 w-10"
                  onClick={() => setTempQuantity(Math.min(selectedProductForQuantity.quantityInStock, tempQuantity + 1))}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              
              <p className="text-center text-sm text-muted-foreground">
                Stock: {selectedProductForQuantity.quantityInStock} units
              </p>
              
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setQuantityModalOpen(false)}>
                  Cancel
                </Button>
                <Button className="flex-1" onClick={confirmAddWithQuantity}>
                  Add to Cart (₦{formatAmount(tempQuantity * selectedProductForQuantity.sellingPrice)})
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      
      {/* Checkout Wizard Dialog */}
      <Dialog open={wizardOpen} onOpenChange={(v) => { setWizardOpen(v); if (!v) resetWizard(); }}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Credit Purchase Application</DialogTitle>
          </DialogHeader>
          
          {/* Progress Steps */}
          <div className="flex items-center gap-1 mb-4">
            {stepLabels.map((label, i) => (
              <div key={label} className="flex-1 flex flex-col items-center">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${i <= step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                  {i+1}
                </div>
                <span className="text-[9px] text-muted-foreground mt-1 hidden sm:block">{label}</span>
              </div>
            ))}
          </div>
          
          {renderWizardStep()}
          
          {/* Navigation Buttons */}
          <div className="flex gap-2 pt-4">
            {step > 0 && (
              <Button variant="outline" className="flex-1" onClick={() => setStep(step-1)}>
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
            )}
            {step < 2 ? (
              <Button 
                className="flex-1" 
                disabled={(step===0 && !canProceedStep0) || (step===1 && !canProceedStep1)}
                onClick={() => setStep(step+1)}
              >
                Proceed <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button className="flex-1" disabled={!canProceedStep2} onClick={handleSubmitPurchase}>
                Submit Application
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};


export default MemberShopping;