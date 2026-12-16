import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { useToast } from "@/shared/hooks/use-toast";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/shared/ui/dialog";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Badge } from "@/shared/ui/badge";
import { Separator } from "@/shared/ui/separator";
import ConfirmActionDialog from "@/portals/staff/components/ConfirmActionDialog";
import {
  Search, Plus, Pencil, Eye, Power, ChevronLeft, ChevronRight, Warehouse,
} from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { cn } from "@/shared/lib/utils";
import {
  listSuppliers, createSupplier, updateSupplier, setSupplierActive,
  type Supplier, type NewSupplierInput,
} from "@/shared/services/suppliers";
import { listBanks, type Bank } from "@/shared/services/banks";
import { useAuth } from "@/shared/AuthContext";

type StatusFilter = "active" | "inactive" | "all";
const PAGE_SIZE = 7;

function supplierLedgerPath(supplier: Supplier): string {
  const base = "/staff/ledgers/payables/account-payables";
  return supplier.account_id ? `${base}/${supplier.account_id}` : base;
}

const emptyForm = (): NewSupplierInput => ({
  name: "",
  contact_person: "",
  phone: "",
  email: "",
  address: "",
  bank_name: "",
  bank_account_name: "",
  bank_account_no: "",
  is_active: true,
});

export default function Suppliers() {
  const { toast } = useToast();
  const { isAuditor } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const [detailOpen, setDetailOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selected, setSelected] = useState<Supplier | null>(null);
  const [formData, setFormData] = useState<NewSupplierInput>(emptyForm());
  const [isEditing, setIsEditing] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<Supplier | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const [s, b] = await Promise.all([listSuppliers(), listBanks(true)]);
      setSuppliers(s);
      setBanks(b);
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); /* eslint-disable-next-line */ }, []);

  const filtered = useMemo(() => {
    let list = suppliers;
    if (statusFilter !== "all") list = list.filter((s) => (statusFilter === "active") === s.is_active);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.contact_person ?? "").toLowerCase().includes(q) ||
          (s.email ?? "").toLowerCase().includes(q),
      );
    }
    return list;
  }, [suppliers, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openDetail = (s: Supplier) => { setSelected(s); setDetailOpen(true); };
  const openCreate = () => { setFormData(emptyForm()); setIsEditing(false); setFormOpen(true); };
  const openEdit = (s: Supplier) => {
    setFormData({
      name: s.name,
      contact_person: s.contact_person ?? "",
      phone: s.phone ?? "",
      email: s.email ?? "",
      address: s.address ?? "",
      bank_name: s.bank_name ?? "",
      bank_account_name: s.bank_account_name ?? "",
      bank_account_no: s.bank_account_no ?? "",
    });
    setSelected(s);
    setIsEditing(true);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name?.trim()) {
      toast({ title: "Validation", description: "Company name is required.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      if (isEditing && selected) {
        await updateSupplier(selected.id, formData);
        toast({ title: "Updated", description: `${formData.name} updated.` });
      } else {
        await createSupplier(formData);
        toast({ title: "Created", description: `${formData.name} added.` });
      }
      setFormOpen(false);
      await refresh();
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const requestToggle = (s: Supplier) => { setToggleTarget(s); setConfirmOpen(true); };
  const confirmToggle = async () => {
    if (!toggleTarget) return;
    try {
      await setSupplierActive(toggleTarget.id, !toggleTarget.is_active);
      toast({
        title: !toggleTarget.is_active ? "Activated" : "Deactivated",
        description: `${toggleTarget.name} is now ${!toggleTarget.is_active ? "active" : "inactive"}.`,
      });
      setConfirmOpen(false);
      setToggleTarget(null);
      await refresh();
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-1">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Suppliers & Vendors</h1>
          <p className="text-muted-foreground text-sm">Manage your cooperative's suppliers and vendor bank details.</p>
        </div>
        {!isAuditor && <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" /> New Supplier
        </Button>}
      </div>

      <div className="flex flex-wrap items-end gap-3 mt-4 mb-3">
        <div className="flex-1 min-w-[200px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Search</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Company, contact, email..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-9 h-9"
            />
          </div>
        </div>
        <div className="w-[150px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v as StatusFilter); setPage(1); }}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="text-sm text-muted-foreground mb-3">
        Total: <span className="font-semibold text-foreground">{filtered.length}</span>
      </div>

      <div className="rounded-lg border overflow-x-auto">
        <Table className="table-fixed min-w-[720px]">
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="w-[48px] text-center">SN</TableHead>
              <TableHead className="w-[100px]">Account</TableHead>
              <TableHead className="w-[180px]">Company</TableHead>
              <TableHead className="hidden w-[150px] lg:table-cell">Contact</TableHead>
              <TableHead className="hidden w-[120px] xl:table-cell">Phone</TableHead>
              <TableHead className="hidden w-[220px] lg:table-cell">Address</TableHead>
              <TableHead className="hidden w-[140px] 2xl:table-cell">Bank</TableHead>
              <TableHead className="w-[80px] text-center">Status</TableHead>
              <TableHead className="w-[110px] text-center">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={9} className="text-center py-10 text-muted-foreground">Loading...</TableCell></TableRow>
            ) : paged.length === 0 ? (
              <TableRow><TableCell colSpan={9} className="text-center py-10 text-muted-foreground">No suppliers found.</TableCell></TableRow>
            ) : (
              paged.map((s, index) => (
                <TableRow key={s.id} className="cursor-pointer hover:bg-muted/30" onClick={() => openDetail(s)}>
                  <TableCell className="text-center text-xs text-muted-foreground">
                    {(page - 1) * PAGE_SIZE + index + 1}
                  </TableCell>
                  <TableCell>
                    {s.account_code ? (
                      <Link
                        to={supplierLedgerPath(s)}
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono text-xs text-primary hover:underline"
                        title="Open this account in the Chart of Accounts"
                      >
                        {s.account_code}
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">Not allocated</span>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">
                    <span className="block truncate" title={s.name}>{s.name}</span>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="block truncate" title={s.contact_person ?? undefined}>{s.contact_person ?? "-"}</span>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">{s.phone ?? "-"}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="block max-w-[220px] truncate text-sm text-muted-foreground" title={s.address ?? undefined}>
                      {s.address ?? "-"}
                    </span>
                  </TableCell>
                  <TableCell className="hidden 2xl:table-cell text-xs">{s.bank_name ?? "-"}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant={s.is_active ? "default" : "secondary"} className="text-[10px]">
                      {s.is_active ? "active" : "inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openDetail(s)}><Eye className="h-3.5 w-3.5" /></Button>
                      {!isAuditor && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(s)}><Pencil className="h-3.5 w-3.5" /></Button>}
                      {!isAuditor && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => requestToggle(s)}>
                        <Power className={cn("h-3.5 w-3.5", s.is_active ? "text-destructive" : "text-primary")} />
                      </Button>}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-3">
          <span className="text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      {/* Detail */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Warehouse className="h-5 w-5 text-primary" /> Supplier Details</DialogTitle>
            <DialogDescription>{selected?.name}</DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                <div className="col-span-2"><span className="text-muted-foreground">Company:</span> <span className="font-medium">{selected.name}</span></div>
                <div className="col-span-2"><span className="text-muted-foreground">COA Account:</span> {selected.account_code ? <Link to={supplierLedgerPath(selected)} onClick={() => setDetailOpen(false)} className="font-mono text-primary hover:underline">{selected.account_code}</Link> : <span className="text-muted-foreground">Not allocated</span>}</div>
                <div><span className="text-muted-foreground">Contact:</span> <span>{selected.contact_person ?? "-"}</span></div>
                <div><span className="text-muted-foreground">Phone:</span> <span>{selected.phone ?? "-"}</span></div>
                <div className="col-span-2"><span className="text-muted-foreground">Email:</span> <span>{selected.email ?? "-"}</span></div>
                <div className="col-span-2"><span className="text-muted-foreground">Address:</span> <span>{selected.address ?? "-"}</span></div>
              </div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Bank Details</p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                <div><span className="text-muted-foreground">Bank:</span> <span className="font-medium">{selected.bank_name ?? "-"}</span></div>
                <div><span className="text-muted-foreground">Account Name:</span> <span className="font-medium">{selected.bank_account_name ?? "-"}</span></div>
                <div className="col-span-2"><span className="text-muted-foreground">Account No:</span> <span className="font-mono">{selected.bank_account_no ?? "-"}</span></div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            {!isAuditor && <Button variant="outline" onClick={() => { setDetailOpen(false); if (selected) openEdit(selected); }}>
              <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
            </Button>}
            <Button variant="outline" onClick={() => setDetailOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Form */}
      <Sheet open={formOpen} onOpenChange={setFormOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-lg"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>{isEditing ? "Edit Supplier" : "New Supplier"}</SheetTitle>
            <SheetDescription>{isEditing ? "Update supplier details below." : "Add a new vendor."}</SheetDescription>
          </SheetHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Company Name *</Label>
              <Input value={formData.name ?? ""} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="h-9" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Contact Person</Label>
                <Input value={formData.contact_person ?? ""} onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })} className="h-9" />
              </div>
              <div>
                <Label className="text-xs">Phone</Label>
                <Input value={formData.phone ?? ""} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="h-9" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Email</Label>
              <Input value={formData.email ?? ""} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="h-9" />
            </div>
            <div>
              <Label className="text-xs">Address</Label>
              <Input value={formData.address ?? ""} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="h-9" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Bank</Label>
                <Select
                  value={formData.bank_name ?? ""}
                  onValueChange={(v) => setFormData({ ...formData, bank_name: v })}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select bank" /></SelectTrigger>
                  <SelectContent>
                    {banks.map((b) => <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Account No</Label>
                <Input value={formData.bank_account_no ?? ""} onChange={(e) => setFormData({ ...formData, bank_account_no: e.target.value })} className="h-9" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Account Name</Label>
              <Input value={formData.bank_account_name ?? ""} onChange={(e) => setFormData({ ...formData, bank_account_name: e.target.value })} className="h-9" />
            </div>
          </div>
          <SheetFooter className="mt-6 gap-2 pt-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : isEditing ? "Save Changes" : "Create"}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ConfirmActionDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={toggleTarget?.is_active ? "Deactivate Supplier" : "Activate Supplier"}
        description={`Are you sure you want to ${toggleTarget?.is_active ? "deactivate" : "activate"} ${toggleTarget?.name}?`}
        confirmLabel={toggleTarget?.is_active ? "Deactivate" : "Activate"}
        variant={toggleTarget?.is_active ? "destructive" : "warning"}
        onConfirm={confirmToggle}
      />
    </div>
  );
}
