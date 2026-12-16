import { useState, useEffect, useMemo } from "react";
import { Search, Package, Edit, RefreshCw, Power, Eye, Upload, Loader2, FileDown, Printer, PackagePlus, Link2, Scale, MoreHorizontal } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { Label } from "@/shared/ui/label";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/hooks/use-toast";
import { formatAmount } from "@/shared/utils/formatAmount";
import { useAuth } from "@/shared/AuthContext";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import {
  Product, listProducts, generateNextSku, updateProduct,
  setProductActive, calcSellingPrice, receiveGoods,
  listMatchableJournals, matchStockToJournal, adjustProduct,
  type MatchableJournal, type ProductAdjustmentKind,
} from "@/shared/services/products";
import { listSuppliers, type Supplier } from "@/shared/services/suppliers";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { uploadProductImage, PRODUCT_PLACEHOLDER_IMAGE } from "@/shared/services/products";

const PAGE_SIZE = 10;
const NAIRA = "\u20A6";

const emptyForm = {
  sku: "", name: "", supplier_id: "", image_url: "",
  unit_cost: "", unit: "", sales_margin: "", quantity: "", invoice_amount: "",
};

const emptyMatchForm = {
  supplier_id: "", sku: "", name: "", unit: "",
  quantity: "", invoice_amount: "", sales_margin: "", image_url: "",
};

export default function Products() {
  const { toast } = useToast();
  const { user, isAuditor } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [approvers, setApprovers] = useState<StaffUser[]>([]);
  const [approverId, setApproverId] = useState("");
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [createEditDialog, setCreateEditDialog] = useState(false);
  const [restockDialog, setRestockDialog] = useState(false);
  const [matchDialog, setMatchDialog] = useState(false);
  const [adjustDialog, setAdjustDialog] = useState(false);
  const [detailDialog, setDetailDialog] = useState(false);
  const [discontinueDialog, setDiscontinueDialog] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    kind: "write-off" as ProductAdjustmentKind,
    reason: "Expired",
    quantity: "",
    new_unit_cost: "",
    new_unit_price: "",
    notes: "",
  });

  const [matchForm, setMatchForm] = useState(emptyMatchForm);
  const [matchMode, setMatchMode] = useState<"new" | "existing">("new");
  const [matchProductId, setMatchProductId] = useState("");
  const [matchJournalId, setMatchJournalId] = useState("");
  const [matchJournals, setMatchJournals] = useState<MatchableJournal[]>([]);
  const [matchLoading, setMatchLoading] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [restockData, setRestockData] = useState({ quantity: "" });
  const [uploading, setUploading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const [p, s] = await Promise.all([listProducts(), listSuppliers()]);
      setProducts(p);
      setSuppliers(s);
    } catch (e: any) {
      toast({ title: "Failed to load products", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    listAdminUsers()
      .then((users) => setApprovers(users.filter((a) => String(a.userId) !== String(user?.id))))
      .catch(() => setApprovers([]));
  }, [user?.id]);

  const filtered = useMemo(() => products.filter((p) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    const matchesStatus = statusFilter === "all"
      || (statusFilter === "active" && p.is_active)
      || (statusFilter === "inactive" && !p.is_active);
    return matchesSearch && matchesStatus;
  }), [products, searchTerm, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const totalStockValue = useMemo(
    () => products.reduce((s, p) => s + Number(p.unit_cost) * p.stock_qty, 0),
    [products]
  );

  const receiveQuantity = parseInt(formData.quantity, 10) || 0;
  const invoiceTotal = parseFloat(formData.invoice_amount) || 0;
  const effectiveUnitCost = !isEditMode && receiveQuantity > 0
    ? invoiceTotal / receiveQuantity
    : (parseFloat(formData.unit_cost) || 0);

  const calcedSellingPrice = useMemo(() => {
    const m = parseFloat(formData.sales_margin);
    return !isNaN(m) && effectiveUnitCost > 0
      ? calcSellingPrice(effectiveUnitCost, m)
      : 0;
  }, [effectiveUnitCost, formData.sales_margin]);

  const approverName = (() => {
    const a = approvers.find((x) => x.userId === approverId);
    return a ? `${a.firstName} ${a.lastName}`.trim() || a.role : "";
  })();

  const matchJournal = matchJournals.find((j) => j.id === matchJournalId);
  const matchQty = parseInt(matchForm.quantity, 10) || 0;
  const matchInvoice = parseFloat(matchForm.invoice_amount) || 0;
  const matchUnitCost = matchQty > 0 ? matchInvoice / matchQty : 0;
  const matchSellingPrice = matchUnitCost > 0
    ? calcSellingPrice(matchUnitCost, parseFloat(matchForm.sales_margin) || 0)
    : 0;

  const restockQty = parseInt(restockData.quantity, 10) || 0;
  const restockInvoice = Math.round(
    (restockQty * Number(selectedProduct?.unit_cost ?? 0) + Number.EPSILON) * 100
  ) / 100;

  const adjustQty = parseInt(adjustForm.quantity, 10) || 0;
  const adjustCurrentCost = Number(selectedProduct?.unit_cost ?? 0);
  const adjustCurrentPrice = Number(selectedProduct?.unit_price ?? 0);
  const adjustNewCost = parseFloat(adjustForm.new_unit_cost) || 0;
  const adjustNewPrice = parseFloat(adjustForm.new_unit_price) || 0;
  const revaluationDifference = (adjustNewCost - adjustCurrentCost) * Number(selectedProduct?.stock_qty ?? 0);
  const adjustAmount = adjustForm.kind === "revaluation"
    ? Math.abs(Math.round((revaluationDifference + Number.EPSILON) * 100) / 100)
    : Math.round((adjustQty * adjustCurrentCost + Number.EPSILON) * 100) / 100;
  const adjustIsGain = adjustForm.kind === "stock-gain"
    || (adjustForm.kind === "revaluation" && revaluationDifference > 0);

  const handleCreate = async () => {
    setIsEditMode(false);
    setSelectedProduct(null);
    setApproverId("");
    const sku = await generateNextSku();
    setFormData({ ...emptyForm, sku });
    setCreateEditDialog(true);
  };

  const handleEdit = (p: Product) => {
    setIsEditMode(true);
    setSelectedProduct(p);
    setApproverId("");
    setFormData({
      sku: p.sku,
      name: p.name,
      supplier_id: p.supplier_id ?? "",
      image_url: p.image_url ?? "",
      unit_cost: String(p.unit_cost),
      unit: p.unit,
      sales_margin: String(p.sales_margin),
      quantity: String(p.stock_qty),
      invoice_amount: "",
    });
    setCreateEditDialog(true);
  };

  const handleSave = async () => {
    if (isEditMode) {
      if (!selectedProduct || !formData.name || !formData.unit_cost
        || !formData.unit || !formData.sales_margin || !formData.quantity) {
        toast({ title: "Missing fields", description: "Please fill in all required fields.", variant: "destructive" });
        return;
      }
      try {
        await updateProduct(selectedProduct.id, {
          sku: (formData.sku || selectedProduct.sku).trim(),
          name: formData.name,
          supplier_id: formData.supplier_id || null,
          image_url: formData.image_url || null,
          unit: formData.unit,
          unit_cost: parseFloat(formData.unit_cost),
          sales_margin: parseFloat(formData.sales_margin),
        });
        toast({ title: "Product updated" });
        setCreateEditDialog(false);
        await refresh();
      } catch (e: any) {
        toast({ title: "Save failed", description: e.message, variant: "destructive" });
      }
      return;
    }

    if (!formData.name || !formData.supplier_id || !formData.unit
      || !formData.sales_margin || !formData.quantity || !formData.invoice_amount) {
      toast({ title: "Missing fields", description: "Enter the supplier, product, quantity and invoice amount.", variant: "destructive" });
      return;
    }
    if (!approverId) {
      toast({ title: "Approver required", description: "Select the administrator who should approve this receipt.", variant: "destructive" });
      return;
    }
    const quantity = parseInt(formData.quantity, 10);
    const invoice = parseFloat(formData.invoice_amount);
    if (!quantity || quantity <= 0 || !invoice || invoice <= 0) {
      toast({ title: "Invalid receipt", description: "Quantity and invoice amount must be greater than zero.", variant: "destructive" });
      return;
    }

    try {
      const result = await receiveGoods({
        sku: formData.sku,
        name: formData.name,
        supplier_id: formData.supplier_id,
        approver_id: approverId,
        image_url: formData.image_url || null,
        unit: formData.unit,
        sales_margin: parseFloat(formData.sales_margin),
        quantity,
        invoice_amount: invoice,
      });
      toast({
        title: "Goods received",
        description: `${result.journal_entry_no} sent to ${approverName} for approval. Stock will be released when it is approved.`,
      });
      setCreateEditDialog(false);
      await refresh();
    } catch (e: any) {
      toast({ title: "Receipt failed", description: e.message, variant: "destructive" });
    }
  };

  const handleOpenRestock = (p: Product) => {
    setSelectedProduct(p);
    setApproverId("");
    setRestockData({ quantity: "" });
    setRestockDialog(true);
  };

  const handleConfirmRestock = async () => {
    if (!selectedProduct) return;
    const qty = parseInt(restockData.quantity, 10);
    const unitCost = Number(selectedProduct.unit_cost) || 0;
    const invoice = Math.round((qty * unitCost + Number.EPSILON) * 100) / 100;
    if (!qty || qty <= 0 || invoice <= 0) {
      toast({ title: "Invalid quantity", description: "Quantity must be greater than zero and the product must have a valid cost price.", variant: "destructive" });
      return;
    }
    if (!approverId) {
      toast({ title: "Approver required", description: "Select the administrator who should approve this receipt.", variant: "destructive" });
      return;
    }
    try {
      const result = await receiveGoods({
        product_id: selectedProduct.id,
        approver_id: approverId,
        quantity: qty,
        invoice_amount: invoice,
        sales_margin: Number(selectedProduct.sales_margin),
      });
      toast({
        title: "Goods received",
        description: `${result.journal_entry_no} sent to ${approverName} for approval. Stock will be released when it is approved.`,
      });
      setRestockDialog(false);
      await refresh();
    } catch (e: any) {
      toast({ title: "Receipt failed", description: e.message, variant: "destructive" });
    }
  };

  const openAdjust = (p: Product) => {
    if (p.pending_adjustment) {
      toast({ title: "Adjustment already pending", description: "Wait for the pending adjustment to be approved or rejected." });
      return;
    }
    setSelectedProduct(p);
    setApproverId("");
    setAdjustForm({
      kind: "write-off",
      reason: "Expired",
      quantity: "",
      new_unit_cost: String(p.unit_cost),
      new_unit_price: String(p.unit_price),
      notes: "",
    });
    setAdjustDialog(true);
  };

  const adjustReasons = adjustForm.kind === "write-off"
    ? ["Expired", "Damaged", "Theft", "Lost", "Stock count shortage", "Other"]
    : adjustForm.kind === "stock-gain"
      ? ["Stock count gain", "Other"]
      : ["Price review", "Other"];

  const changeAdjustKind = (kind: ProductAdjustmentKind) => {
    const reason = kind === "write-off"
      ? "Expired"
      : kind === "stock-gain"
        ? "Stock count gain"
        : "Price review";
    setAdjustForm((f) => ({ ...f, kind, reason }));
  };

  const handleAdjust = async () => {
    if (!selectedProduct) return;
    if (!approverId) {
      toast({ title: "Approver required", description: "Select the administrator who should approve this adjustment.", variant: "destructive" });
      return;
    }
    if (!adjustForm.reason.trim()) {
      toast({ title: "Reason required", description: "Choose a reason for the adjustment.", variant: "destructive" });
      return;
    }

    let payload: Parameters<typeof adjustProduct>[1];
    if (adjustForm.kind === "write-off" || adjustForm.kind === "stock-gain") {
      if (adjustQty <= 0) {
        toast({ title: "Quantity required", description: "Enter the quantity being adjusted.", variant: "destructive" });
        return;
      }
      if (adjustForm.kind === "write-off" && adjustQty > Number(selectedProduct.stock_qty)) {
        toast({ title: "Quantity too high", description: `Only ${selectedProduct.stock_qty} unit(s) are in stock.`, variant: "destructive" });
        return;
      }
      payload = {
        kind: adjustForm.kind,
        reason: adjustForm.reason,
        approver_id: approverId,
        quantity: adjustQty,
        notes: adjustForm.notes || undefined,
      };
    } else {
      if (adjustNewCost <= 0 || adjustNewPrice <= 0) {
        toast({ title: "Prices required", description: "Enter the new cost and selling prices.", variant: "destructive" });
        return;
      }
      if (adjustNewCost === adjustCurrentCost) {
        toast({ title: "Cost unchanged", description: "This adjustment is for cost revaluation. Selling-price-only changes do not affect inventory value.", variant: "destructive" });
        return;
      }
      if (Number(selectedProduct.stock_qty) <= 0) {
        toast({ title: "No stock", description: "There is no sellable stock to revalue.", variant: "destructive" });
        return;
      }
      payload = {
        kind: "revaluation",
        reason: adjustForm.reason,
        approver_id: approverId,
        new_unit_cost: adjustNewCost,
        new_unit_price: adjustNewPrice,
        notes: adjustForm.notes || undefined,
      };
    }

    try {
      const result = await adjustProduct(selectedProduct.id, payload);
      toast({
        title: "Adjustment raised",
        description: `${result.journal_entry_no} sent to ${approverName} for approval. Stock and value change only when it is approved.`,
      });
      setAdjustDialog(false);
      await refresh();
    } catch (e: any) {
      toast({ title: "Adjustment failed", description: e.message, variant: "destructive" });
    }
  };

  const openMatchDialog = async () => {
    setMatchDialog(true);
    setMatchLoading(true);
    setMatchMode("new");
    setMatchProductId("");
    setMatchForm(emptyMatchForm);
    try {
      const [journals, sku] = await Promise.all([
        listMatchableJournals(),
        generateNextSku(),
      ]);
      setMatchJournals(journals);
      setMatchJournalId(journals[0]?.id ?? "");
      setMatchForm((f) => ({ ...f, sku }));
    } catch (e: any) {
      toast({ title: "Failed to load journals", description: e.message, variant: "destructive" });
    } finally {
      setMatchLoading(false);
    }
  };

  const handleMatchStock = async () => {
    if (!matchJournalId) {
      toast({ title: "Select a journal", description: "Choose the journal that already debits Inventory.", variant: "destructive" });
      return;
    }
    if (matchMode === "existing" && !matchProductId) {
      toast({ title: "Select a product", description: "Choose the existing product to add stock to.", variant: "destructive" });
      return;
    }
    if (matchMode === "new" && (!matchForm.sku || !matchForm.name || !matchForm.unit)) {
      toast({ title: "Missing product details", description: "Enter the SKU, name and unit.", variant: "destructive" });
      return;
    }
    const qty = parseInt(matchForm.quantity, 10);
    const invoice = parseFloat(matchForm.invoice_amount);
    if (!qty || qty <= 0 || !invoice || invoice <= 0) {
      toast({ title: "Invalid match", description: "Quantity and matched value must be greater than zero.", variant: "destructive" });
      return;
    }
    try {
      const result = await matchStockToJournal({
        journal_entry_id: matchJournalId,
        product_id: matchMode === "existing" ? matchProductId : undefined,
        supplier_id: matchMode === "new" ? (matchForm.supplier_id || undefined) : undefined,
        quantity: qty,
        invoice_amount: invoice,
        sales_margin: parseFloat(matchForm.sales_margin) || 0,
        sku: matchForm.sku,
        name: matchForm.name,
        unit: matchForm.unit,
        image_url: matchForm.image_url || null,
      });
      toast({
        title: result.journal_status === "Posted" ? "Stock matched" : "Stock held for approval",
        description: result.journal_status === "Posted"
          ? `${result.name} is now in stock against ${result.journal_entry_no}; no new journal was raised.`
          : `${result.name} is pending against ${result.journal_entry_no}; stock will be released when that journal is approved.`,
      });
      setMatchDialog(false);
      await refresh();
    } catch (e: any) {
      toast({ title: "Match failed", description: e.message, variant: "destructive" });
    }
  };

  const handleImageFile = async (file?: File | null) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadProductImage(file);
      setFormData((f) => ({ ...f, image_url: url }));
      toast({ title: "Image uploaded" });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const exportRows = () =>
    filtered.map((p) => ({
      SKU: p.sku,
      Name: p.name,
      Supplier: p.supplier_name ?? "",
      "Cost Price": Number(p.unit_cost).toFixed(2),
      "Margin %": Number(p.sales_margin).toFixed(2),
      "Selling Price": Number(p.unit_price).toFixed(2),
      Unit: p.unit,
      Stock: p.stock_qty,
      "Last Received": p.last_restocked_at
        ? new Date(p.last_restocked_at).toLocaleDateString("en-GB")
        : "",
      Status: p.is_active ? "Active" : "Discontinued",
    }));

  const handleExportCsv = () => {
    const rows = exportRows();
    if (!rows.length) {
      toast({ title: "Nothing to export", variant: "destructive" });
      return;
    }
    exportToCsv(`products-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  const handleExportPdf = () => {
    const rows = exportRows();
    if (!rows.length) {
      toast({ title: "Nothing to export", variant: "destructive" });
      return;
    }
    const headers = Object.keys(rows[0]);
    const html = `<!doctype html><html><head><title>Products</title>
      <style>
        body{font-family:system-ui,sans-serif;padding:24px;color:#111}
        h1{font-size:18px;margin:0 0 4px}
        p.sub{font-size:11px;color:#555;margin:0 0 16px}
        table{width:100%;border-collapse:collapse;font-size:11px}
        th,td{border:1px solid #ddd;padding:6px 8px;text-align:left}
        th{background:#f3f4f6}
        td.num{text-align:right}
      </style></head><body>
      <h1>Product List</h1>
      <p class="sub">Generated ${new Date().toLocaleString()} - ${rows.length} product(s)</p>
      <table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
      <tbody>${rows
        .map(
          (r: any) =>
            `<tr>${headers
              .map((h) => `<td class="${typeof r[h] === "number" || /Price|Margin|Stock/.test(h) ? "num" : ""}">${r[h] ?? ""}</td>`)
              .join("")}</tr>`
        )
        .join("")}</tbody></table></body></html>`;
    const win = window.open("", "_blank", "width=1000,height=700");
    if (!win) {
      toast({ title: "Pop-up blocked", description: "Allow pop-ups to export as PDF.", variant: "destructive" });
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  };

  const handleToggleStatus = (p: Product) => {
    setSelectedProduct(p);
    setDiscontinueDialog(true);
  };

  const confirmToggleStatus = async () => {
    if (!selectedProduct) return;
    try {
      await setProductActive(selectedProduct.id, !selectedProduct.is_active);
      toast({ title: selectedProduct.is_active ? "Product discontinued" : "Product reactivated" });
      setDiscontinueDialog(false);
      await refresh();
    } catch (e: any) {
      toast({ title: "Action failed", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="flex-1 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Products</h2>
          <p className="text-muted-foreground">Manage stockroom inventory and pricing</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExportCsv} className="gap-2">
            <FileDown className="h-4 w-4" /> CSV
          </Button>
          <Button variant="outline" onClick={handleExportPdf} className="gap-2">
            <Printer className="h-4 w-4" /> PDF
          </Button>
          {!isAuditor && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={openMatchDialog}>
                <Link2 className="mr-2 h-4 w-4" />Match Existing Stock
              </Button>
              <Button onClick={handleCreate}><PackagePlus className="mr-2 h-4 w-4" />Receive Goods</Button>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center gap-2"><Package className="h-5 w-5 text-muted-foreground" /><p className="text-sm font-medium text-muted-foreground">Total Products</p></div>
          <p className="mt-2 text-2xl font-bold">{products.length}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center gap-2"><Package className="h-5 w-5 text-muted-foreground" /><p className="text-sm font-medium text-muted-foreground">Active</p></div>
          <p className="mt-2 text-2xl font-bold">{products.filter((p) => p.is_active).length}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <div className="flex items-center gap-2"><Package className="h-5 w-5 text-muted-foreground" /><p className="text-sm font-medium text-muted-foreground">Total Stock Value</p></div>
          <p className="mt-2 text-2xl font-bold">{"\u20A6"}{formatAmount(totalStockValue)}</p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by name or SKU..." value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }} className="pl-10" />
        </div>
        <Select value={statusFilter} onValueChange={(v: any) => { setStatusFilter(v); setCurrentPage(1); }}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Filter by status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Discontinued</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-md border">
        <Table className="w-full table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[80px]">SKU</TableHead>
              <TableHead className="w-[140px]">Name</TableHead>
              <TableHead className="w-[120px]">Supplier</TableHead>
              <TableHead className="w-[80px] text-right">Cost</TableHead>
              <TableHead className="w-[60px] text-right">Margin %</TableHead>
              <TableHead className="w-[80px] text-right">Price</TableHead>
              <TableHead className="w-[50px]">Unit</TableHead>
              <TableHead className="w-[60px] text-right">Stock</TableHead>
              <TableHead className="w-[90px]">Last Received</TableHead>
              <TableHead className="w-[100px]">Status</TableHead>
              <TableHead className="w-[60px] text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
            ) : paginated.length === 0 ? (
              <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-8">No products found</TableCell></TableRow>
            ) : paginated.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="min-w-0">
                  <span className="block truncate font-mono text-sm" title={p.sku}>{p.sku}</span>
                </TableCell>
                <TableCell className="min-w-0">
                  <span className="block truncate font-medium" title={p.name}>{p.name}</span>
                </TableCell>
                <TableCell className="min-w-0">
                  <span className="block truncate text-sm text-muted-foreground" title={p.supplier_name ?? undefined}>
                    {p.supplier_name ?? "-"}
                  </span>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">{"\u20A6"}{formatAmount(Number(p.unit_cost))}</TableCell>
                <TableCell className="text-right whitespace-nowrap">{Number(p.sales_margin)}%</TableCell>
                <TableCell className="text-right font-medium whitespace-nowrap">{"\u20A6"}{formatAmount(Number(p.unit_price))}</TableCell>
                <TableCell className="min-w-0">
                  <span className="block truncate text-sm" title={p.unit ?? undefined}>{p.unit}</span>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <span className={p.stock_qty === 0 ? "text-destructive font-medium" : p.stock_qty < 20 ? "text-orange-500 font-medium" : ""}>
                    {p.stock_qty}
                  </span>
                  {!!p.pending_stock_qty && (
                    <p className="text-[10px] text-amber-600">+{p.pending_stock_qty} pending</p>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  {p.last_restocked_at
                    ? new Date(p.last_restocked_at).toLocaleDateString("en-GB")
                    : "-"}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Badge
                    variant={
                      p.receipt_status === "pending"
                        ? "outline"
                        : p.receipt_status === "rejected"
                          ? "destructive"
                          : p.is_active ? "default" : "secondary"
                    }
                    className="max-w-full truncate text-[10px]"
                    title={
                      p.is_active
                        ? (p.pending_stock_qty ? "active - receipt pending" : "active")
                        : p.receipt_status === "pending"
                          ? "pending approval"
                          : p.receipt_status === "rejected"
                            ? "receipt rejected"
                            : "discontinued"
                    }
                  >
                    {p.is_active
                      ? (p.pending_stock_qty ? "active - receipt pending" : "active")
                      : p.receipt_status === "pending"
                        ? "pending approval"
                        : p.receipt_status === "rejected"
                          ? "receipt rejected"
                          : "discontinued"}
                  </Badge>
                  {p.pending_adjustment && (
                    <p className="mt-1 text-[10px] text-amber-600">adjustment pending</p>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="ghost" aria-label="Product actions">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => { setSelectedProduct(p); setDetailDialog(true); }}>
                        <Eye className="mr-2 h-4 w-4" /> View details
                      </DropdownMenuItem>
                      {!isAuditor && (
                        <>
                          <DropdownMenuItem onClick={() => handleEdit(p)}>
                            <Edit className="mr-2 h-4 w-4" /> Edit product
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleOpenRestock(p)}
                            disabled={p.receipt_status === "pending"}
                          >
                            <RefreshCw className="mr-2 h-4 w-4" /> Receive goods
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => openAdjust(p)}
                            disabled={!!p.pending_adjustment}
                          >
                            <Scale className="mr-2 h-4 w-4" /> Adjust stock / price
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => handleToggleStatus(p)}
                            className={p.is_active ? "text-destructive focus:text-destructive" : ""}
                          >
                            <Power className="mr-2 h-4 w-4" />
                            {p.is_active ? "Discontinue" : "Reactivate"}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Showing {(currentPage - 1) * PAGE_SIZE + 1}-{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}</p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}>Previous</Button>
            <span className="text-sm">Page {currentPage} of {totalPages}</span>
            <Button variant="outline" size="sm" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>Next</Button>
          </div>
        </div>
      )}

      {/* Receive Goods / Edit */}
      <Sheet open={createEditDialog} onOpenChange={setCreateEditDialog}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
          <SheetHeader>
            <SheetTitle>{isEditMode ? "Edit Product" : "Receive Goods"}</SheetTitle>
            <SheetDescription>
              {isEditMode
                ? "Update the product details. Stock changes should go through Receive Goods."
                : "Record goods delivered by a supplier. Inventory and the supplier payable are journaled automatically."}
            </SheetDescription>
          </SheetHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>SKU</Label><Input value={formData.sku} onChange={(e) => setFormData({ ...formData, sku: e.target.value })} /></div>
              <div className="space-y-2"><Label>Product Name *</Label><Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Premium Rice 50kg" /></div>
            </div>
            <div className="space-y-2">
              <Label>Supplier *</Label>
              <Select value={formData.supplier_id} onValueChange={(v) => setFormData({ ...formData, supplier_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select supplier" /></SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}{s.is_active ? "" : " (inactive)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!isEditMode && (
              <div className="space-y-2">
                <Label>Send journal to approver *</Label>
                <Select value={approverId} onValueChange={setApproverId}>
                  <SelectTrigger><SelectValue placeholder="Select approver" /></SelectTrigger>
                  <SelectContent>
                    {approvers.length === 0 ? (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">No other administrators available</div>
                    ) : approvers.map((a) => (
                      <SelectItem key={a.userId} value={a.userId}>
                        {`${a.firstName} ${a.lastName}`.trim() || a.role} - {a.role.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">The pending journal is assigned to this person for approval.</p>
              </div>
            )}
            <div className="space-y-2">
              <Label>Product Image (optional)</Label>
              <div className="flex items-center gap-4">
                <img
                  src={formData.image_url || PRODUCT_PLACEHOLDER_IMAGE}
                  alt="Product preview"
                  className="h-16 w-16 rounded border object-cover bg-muted"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = PRODUCT_PLACEHOLDER_IMAGE; }}
                />
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm" disabled={uploading}>
                    <label className="cursor-pointer">
                      {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                      {uploading ? "Uploading..." : "Upload image"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageFile(e.target.files?.[0])}
                      />
                    </label>
                  </Button>
                  {formData.image_url && (
                    <Button variant="ghost" size="sm" onClick={() => setFormData({ ...formData, image_url: "" })}>
                      Remove
                    </Button>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">A generic placeholder is used when no image is uploaded.</p>
            </div>

            {isEditMode ? (
              <>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2"><Label>Cost Price (per unit)</Label><Input type="number" value={formData.unit_cost} disabled className="bg-muted" /></div>
                  <div className="space-y-2"><Label>Unit *</Label><Input value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })} placeholder="bag" /></div>
                  <div className="space-y-2"><Label>Sales Margin (%) *</Label><Input type="number" value={formData.sales_margin} onChange={(e) => setFormData({ ...formData, sales_margin: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>Current Selling Price</Label><Input value={formatAmount(calcedSellingPrice)} disabled className="bg-muted" /></div>
                  <div className="space-y-2"><Label>Current Stock</Label><Input type="number" value={formData.quantity} disabled className="bg-muted" /></div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Stock is controlled by Receive Goods and cost price changes by Adjust Stock / Price. Editing here updates the selling margin only.
                </p>
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2"><Label>Quantity Received *</Label><Input type="number" min="1" value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: e.target.value })} /></div>
                  <div className="space-y-2"><Label>Invoice Amount *</Label><Input type="number" min="0.01" step="0.01" value={formData.invoice_amount} onChange={(e) => setFormData({ ...formData, invoice_amount: e.target.value })} placeholder="Total invoice" /></div>
                  <div className="space-y-2"><Label>Unit *</Label><Input value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })} placeholder="bag" /></div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2"><Label>Unit Cost (computed)</Label><Input value={formatAmount(effectiveUnitCost)} disabled className="bg-muted" /></div>
                  <div className="space-y-2"><Label>Sales Margin (%) *</Label><Input type="number" value={formData.sales_margin} onChange={(e) => setFormData({ ...formData, sales_margin: e.target.value })} /></div>
                  <div className="space-y-2"><Label>Selling Price (computed)</Label><Input value={formatAmount(calcedSellingPrice)} disabled className="bg-muted" /></div>
                </div>

                <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-1.5">
                  <p className="font-semibold text-foreground">Journal raised when you click Receive Goods</p>
                  <div className="flex justify-between gap-3"><span>Dr Inventory</span><span className="font-mono">{formatAmount(invoiceTotal)}</span></div>
                  <div className="flex justify-between gap-3"><span>Cr {suppliers.find((s) => s.id === formData.supplier_id)?.name ?? "Supplier"} payable</span><span className="font-mono">{formatAmount(invoiceTotal)}</span></div>
                  <p className="text-muted-foreground">The journal is raised for approval; stock is added immediately.</p>
                </div>
              </>
            )}
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setCreateEditDialog(false)}>Cancel</Button>
            <Button onClick={handleSave}>{isEditMode ? "Update" : "Receive Goods"}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Receive more stock */}
      <Sheet open={restockDialog} onOpenChange={setRestockDialog}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
          <SheetHeader>
            <SheetTitle>Receive Goods</SheetTitle>
            <SheetDescription>
              Add more of the same item without changing its supplier, cost price or selling price.
            </SheetDescription>
          </SheetHeader>
          <div className="grid gap-4 py-4">
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100">
              <p className="font-semibold">Same item only - please read carefully</p>
              <p className="mt-1">
                This action reuses {selectedProduct?.name}'s existing vendor, unit cost, selling price and margin. If the product, cost, vendor or selling price is different, cancel and use <strong>Receive Goods</strong> to create a new product instead.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Quantity Received *</Label>
              <Input type="number" min="1" step="1" value={restockData.quantity} onChange={(e) => setRestockData({ quantity: e.target.value })} />
            </div>
            <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1.5">
              <div className="flex justify-between gap-3"><span>Supplier</span><span className="font-medium text-foreground">{selectedProduct?.supplier_name ?? "Not set"}</span></div>
              <div className="flex justify-between gap-3"><span>Unit cost</span><span className="font-mono">{NAIRA}{formatAmount(Number(selectedProduct?.unit_cost ?? 0))}</span></div>
              <div className="flex justify-between gap-3"><span>Existing stock</span><span>{selectedProduct?.stock_qty ?? 0} {selectedProduct?.unit ?? ""}</span></div>
              <div className="flex justify-between gap-3 font-medium text-foreground"><span>Invoice amount (auto)</span><span className="font-mono">{NAIRA}{formatAmount(restockInvoice)}</span></div>
            </div>
            <div className="space-y-2">
              <Label>Send journal to approver *</Label>
              <Select value={approverId} onValueChange={setApproverId}>
                <SelectTrigger><SelectValue placeholder="Select approver" /></SelectTrigger>
                <SelectContent>
                  {approvers.length === 0 ? (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">No other administrators available</div>
                  ) : approvers.map((a) => (
                    <SelectItem key={a.userId} value={a.userId}>
                      {`${a.firstName} ${a.lastName}`.trim() || a.role} - {a.role.replace(/_/g, " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setRestockDialog(false)}>Cancel</Button>
            <Button onClick={handleConfirmRestock}>Receive Goods</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Stock / value adjustment */}
      <Sheet open={adjustDialog} onOpenChange={setAdjustDialog}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
          <SheetHeader>
            <SheetTitle>Adjust Stock / Price</SheetTitle>
            <SheetDescription>
              Raise a pending journal for a stock write-off, stock gain or cost revaluation.
            </SheetDescription>
          </SheetHeader>

          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Adjustment type *</Label>
                <Select value={adjustForm.kind} onValueChange={(v) => changeAdjustKind(v as ProductAdjustmentKind)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="write-off">Write-off (expiry, damage, theft, loss)</SelectItem>
                    <SelectItem value="stock-gain">Stock gain / count overage</SelectItem>
                    <SelectItem value="revaluation">Cost price revaluation</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Reason *</Label>
                <Select value={adjustForm.reason} onValueChange={(v) => setAdjustForm({ ...adjustForm, reason: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {adjustReasons.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {adjustForm.kind === "write-off" || adjustForm.kind === "stock-gain" ? (
              <>
                <div className="space-y-2">
                  <Label>Quantity *</Label>
                  <Input type="number" min="1" step="1" value={adjustForm.quantity} onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })} />
                  <p className="text-xs text-muted-foreground">
                    Current sellable stock: {selectedProduct?.stock_qty ?? 0} {selectedProduct?.unit ?? ""}
                  </p>
                </div>
                <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1.5">
                  <div className="flex justify-between gap-3"><span>Unit cost</span><span className="font-mono">{NAIRA}{formatAmount(adjustCurrentCost)}</span></div>
                  <div className="flex justify-between gap-3 font-medium text-foreground"><span>{adjustForm.kind === "write-off" ? "Value to write off" : "Value of stock gain"}</span><span className="font-mono">{NAIRA}{formatAmount(adjustAmount)}</span></div>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>New unit cost *</Label>
                    <Input type="number" min="0.01" step="0.01" value={adjustForm.new_unit_cost} onChange={(e) => setAdjustForm({ ...adjustForm, new_unit_cost: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>New selling price *</Label>
                    <Input type="number" min="0.01" step="0.01" value={adjustForm.new_unit_price} onChange={(e) => setAdjustForm({ ...adjustForm, new_unit_price: e.target.value })} />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Current cost {NAIRA}{formatAmount(adjustCurrentCost)} <span className="mx-1">·</span>
                  Current price {NAIRA}{formatAmount(adjustCurrentPrice)} <span className="mx-1">·</span>
                  Stock {selectedProduct?.stock_qty ?? 0}
                </p>
                <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1.5">
                  <div className="flex justify-between gap-3"><span>Inventory value change</span><span className="font-mono">{NAIRA}{formatAmount(adjustAmount)}</span></div>
                  <p className="text-muted-foreground">
                    {revaluationDifference > 0
                      ? "Inventory value increases; the gain is credited to Inventory Adjustment Gain."
                      : revaluationDifference < 0
                        ? "Inventory value decreases; the loss is debited to Inventory Loss / Write-off."
                        : "Enter a different cost price to revalue inventory."}
                  </p>
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea rows={2} value={adjustForm.notes} onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })} placeholder="Optional explanation for the approver" />
            </div>

            <div className="space-y-2">
              <Label>Send journal to approver *</Label>
              <Select value={approverId} onValueChange={setApproverId}>
                <SelectTrigger><SelectValue placeholder="Select approver" /></SelectTrigger>
                <SelectContent>
                  {approvers.length === 0 ? (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">No other administrators available</div>
                  ) : approvers.map((a) => (
                    <SelectItem key={a.userId} value={a.userId}>
                      {`${a.firstName} ${a.lastName}`.trim() || a.role} - {a.role.replace(/_/g, " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1.5">
              <p className="font-semibold text-foreground">Journal preview</p>
              <div className="flex justify-between gap-3">
                <span>{adjustIsGain ? "Dr Stock Inventory" : "Dr Inventory Loss / Write-off"}</span>
                <span className="font-mono">{NAIRA}{formatAmount(adjustAmount)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span>{adjustIsGain ? "Cr Inventory Adjustment Gain" : "Cr Stock Inventory"}</span>
                <span className="font-mono">{NAIRA}{formatAmount(adjustAmount)}</span>
              </div>
              <p className="text-muted-foreground">The stock or cost changes only after this journal is approved.</p>
            </div>
          </div>

          <SheetFooter>
            <Button variant="outline" onClick={() => setAdjustDialog(false)}>Cancel</Button>
            <Button onClick={handleAdjust}>Raise Adjustment</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Match existing stock / bring forward */}
      <Sheet open={matchDialog} onOpenChange={setMatchDialog}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
          <SheetHeader>
            <SheetTitle>Match Existing Stock</SheetTitle>
            <SheetDescription>
              Bring forward items when the Inventory value is already in a journal. No new journal is raised.
            </SheetDescription>
          </SheetHeader>

          {matchLoading ? (
            <div className="py-10 text-center text-muted-foreground">
              <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" /> Loading unmatched journals...
            </div>
          ) : matchJournals.length === 0 ? (
            <div className="rounded-lg border bg-muted/30 p-6 text-center">
              <Link2 className="mx-auto mb-2 h-7 w-7 text-muted-foreground/40" />
              <p className="text-sm font-medium">No unmatched Inventory journals</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Raise a manual journal that debits Inventory, or match the remaining value of an existing one.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 py-2">
              <div className="space-y-2">
                <Label>Journal *</Label>
                <Select value={matchJournalId} onValueChange={setMatchJournalId}>
                  <SelectTrigger><SelectValue placeholder="Select journal" /></SelectTrigger>
                  <SelectContent>
                    {matchJournals.map((j) => (
                      <SelectItem key={j.id} value={j.id}>
                        {j.entry_no} - {j.status} - {NAIRA}{formatAmount(Number(j.remaining_amount))} remaining
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {matchJournal && (
                <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1">
                  <p className="font-medium text-foreground">{matchJournal.narration}</p>
                  <div className="flex justify-between gap-3">
                    <span>Inventory debit</span>
                    <span className="font-mono">{NAIRA}{formatAmount(Number(matchJournal.inventory_total))}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span>Already matched</span>
                    <span className="font-mono">{NAIRA}{formatAmount(Number(matchJournal.matched_amount))}</span>
                  </div>
                  <div className="flex justify-between gap-3 font-medium text-foreground">
                    <span>Remaining to match</span>
                    <span className="font-mono">{NAIRA}{formatAmount(Number(matchJournal.remaining_amount))}</span>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label>Product route</Label>
                <Select value={matchMode} onValueChange={(v) => setMatchMode(v as "new" | "existing")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">Create a new product</SelectItem>
                    <SelectItem value="existing">Add to an existing product</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {matchMode === "existing" ? (
                <div className="space-y-2">
                  <Label>Existing product *</Label>
                  <Select
                    value={matchProductId}
                    onValueChange={(v) => {
                      setMatchProductId(v);
                      const p = products.find((x) => x.id === v);
                      setMatchForm((f) => ({ ...f, sales_margin: p ? String(p.sales_margin) : "" }));
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.name} ({p.sku})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-2"><Label>SKU *</Label><Input value={matchForm.sku} onChange={(e) => setMatchForm({ ...matchForm, sku: e.target.value })} /></div>
                    <div className="space-y-2"><Label>Product Name *</Label><Input value={matchForm.name} onChange={(e) => setMatchForm({ ...matchForm, name: e.target.value })} /></div>
                    <div className="space-y-2"><Label>Unit *</Label><Input value={matchForm.unit} onChange={(e) => setMatchForm({ ...matchForm, unit: e.target.value })} placeholder="bag" /></div>
                  </div>
                  <div className="space-y-2">
                    <Label>Supplier (optional)</Label>
                    <Select value={matchForm.supplier_id} onValueChange={(v) => setMatchForm({ ...matchForm, supplier_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Select supplier" /></SelectTrigger>
                      <SelectContent>
                        {suppliers.map((s) => (
                          <SelectItem key={s.id} value={s.id}>{s.name}{s.is_active ? "" : " (inactive)"}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-2"><Label>Quantity *</Label><Input type="number" min="1" value={matchForm.quantity} onChange={(e) => setMatchForm({ ...matchForm, quantity: e.target.value })} /></div>
                <div className="space-y-2"><Label>Value matched *</Label><Input type="number" min="0.01" step="0.01" value={matchForm.invoice_amount} onChange={(e) => setMatchForm({ ...matchForm, invoice_amount: e.target.value })} placeholder="From inventory debit" /></div>
                <div className="space-y-2"><Label>Sales Margin (%)</Label><Input type="number" value={matchForm.sales_margin} onChange={(e) => setMatchForm({ ...matchForm, sales_margin: e.target.value })} /></div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label>Unit Cost (computed)</Label><Input value={formatAmount(matchUnitCost)} disabled className="bg-muted" /></div>
                <div className="space-y-2"><Label>Selling Price (computed)</Label><Input value={formatAmount(matchSellingPrice)} disabled className="bg-muted" /></div>
              </div>

              <p className="text-xs text-muted-foreground">
                {matchJournal?.status === "Posted"
                  ? "This journal is already posted, so matching will release the stock immediately."
                  : "This journal is still pending approval, so the stock will be held until it is approved."}
              </p>
            </div>
          )}

          <SheetFooter>
            <Button variant="outline" onClick={() => setMatchDialog(false)}>Cancel</Button>
            <Button onClick={handleMatchStock} disabled={matchLoading || !matchJournals.length}>
              Match Stock
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Detail */}
      <Dialog open={detailDialog} onOpenChange={setDetailDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Product Details</DialogTitle></DialogHeader>
          {selectedProduct && (
            <div className="grid gap-4 py-4">
              <img
                src={selectedProduct.image_url || PRODUCT_PLACEHOLDER_IMAGE}
                alt={`${selectedProduct.name} product photo`}
                className="h-40 w-full rounded border object-contain bg-muted"
                onError={(e) => { (e.currentTarget as HTMLImageElement).src = PRODUCT_PLACEHOLDER_IMAGE; }}
              />
              <div><p className="text-sm font-medium text-muted-foreground">SKU</p><p className="font-mono">{selectedProduct.sku}</p></div>
              <div><p className="text-sm font-medium text-muted-foreground">Name</p><p className="text-lg font-medium">{selectedProduct.name}</p></div>
              <div><p className="text-sm font-medium text-muted-foreground">Supplier</p><p>{selectedProduct.supplier_name ?? "-"}</p></div>
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div><p className="text-muted-foreground">Cost</p><p>{"\u20A6"}{formatAmount(Number(selectedProduct.unit_cost))}</p></div>
                <div><p className="text-muted-foreground">Margin</p><p>{Number(selectedProduct.sales_margin)}%</p></div>
                <div><p className="text-muted-foreground">Price</p><p>{"\u20A6"}{formatAmount(Number(selectedProduct.unit_price))}</p></div>
                <div><p className="text-muted-foreground">Unit</p><p>{selectedProduct.unit}</p></div>
                <div><p className="text-muted-foreground">In Stock</p><p>{selectedProduct.stock_qty}</p></div>
                <div><p className="text-muted-foreground">Purchased</p><p>{selectedProduct.quantity_purchased}</p></div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Discontinue confirm */}
      <AlertDialog open={discontinueDialog} onOpenChange={setDiscontinueDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{selectedProduct?.is_active ? "Discontinue Product?" : "Reactivate Product?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedProduct?.is_active
                ? `${selectedProduct?.name} will be hidden from new sales.`
                : `${selectedProduct?.name} will be available for sale again.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmToggleStatus}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
