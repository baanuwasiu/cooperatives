import { useState, useEffect } from "react";
import {
  ShoppingBag,
  Search,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  CheckCircle2,
  X,
  AlertCircle,
  ChevronRight,
  Package,
} from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Label } from "@/shared/ui/label";
import { Checkbox } from "@/shared/ui/checkbox";
import { Textarea } from "@/shared/ui/textarea";
import { listShopProducts, type ShopProduct } from "@/shared/services/products";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";
import { submitDirectPurchaseRequest, type DirectPurchaseItemPayload } from "@/shared/services/requests";

// Cooperative bank details (from admin settings)
const COOP_BANK = {
  bankName: "First Bank of Nigeria",
  accountName: "Cooperative Limited",
  accountNumber: "2012345678",
};

// Approval numbers are assigned by admin upon approval. Until then, we show the request id.

// Type for order item
interface OrderItem {
  productId: number;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
}

// Type for order (matches DirectPurchaseRequest)
interface DirectPurchaseRequest {
  id: string;
  approvalNumber: string;
  requesterName: string;
  phone: string;
  email: string;
  items: OrderItem[];
  totalAmount: number;
  status:
    | "pending"
    | "approved"
    | "payment_confirmed"
    | "ready_pickup"
    | "fulfilled"
    | "rejected";
  rejectionReason?: string;
  paymentConfirmed: boolean;
  fulfilled: boolean;
  createdAt: string;
  paymentConfirmedAt?: string;
  fulfilledAt?: string;
}

export default function ShopProducts() {
  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItems, setSelectedItems] = useState<
    Map<
      number,
      {
        id: number;
        name: string;
        price: number;
        quantity: number;
        total: number;
        image: string;
        unit: string;
        sku: string;
      }
    >
  >(new Map());
  const [showCart, setShowCart] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [formData, setFormData] = useState({ name: "", email: "", phone: "" });
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderComplete, setOrderComplete] = useState<{
    approvalNumber: string;
    total: number;
    dueAt?: string;
    hours?: number;
  } | null>(null);

  // Load products from backend
  useEffect(() => {
    listShopProducts()
      .then((rows) => setProducts(rows as any))
      .catch((e) => toast.error(e.message ?? "Failed to load products"));
  }, []);

  // Load cart from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("public_cart");
    if (saved) {
      const parsed = JSON.parse(saved);
      const restoredMap = new Map();
      parsed.forEach((item) => restoredMap.set(item.id, item));
      setSelectedItems(restoredMap);
    }
  }, []);

  // Save cart
  useEffect(() => {
    if (selectedItems.size > 0) {
      const toSave = Array.from(selectedItems.values());
      localStorage.setItem("public_cart", JSON.stringify(toSave));
    } else {
      localStorage.removeItem("public_cart");
    }
  }, [selectedItems]);

  const cartItems = Array.from(selectedItems.values());
  const cartTotal = cartItems.reduce((sum, item) => sum + item.total, 0);

  // Filter products
  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  // Toggle product selection with quantity modal
  const [quantityModal, setQuantityModal] = useState<{
    product: any;
    open: boolean;
  }>({ product: null, open: false });
  const [tempQuantity, setTempQuantity] = useState(1);

  const handleProductClick = (product) => {
    if (selectedItems.has(product.id)) {
      // Remove from cart
      const newMap = new Map(selectedItems);
      newMap.delete(product.id);
      setSelectedItems(newMap);
      toast.info(`${product.name} removed from cart`);
    } else {
      // Open quantity modal
      setQuantityModal({ product, open: true });
      setTempQuantity(1);
    }
  };

  const confirmAdd = () => {
    const product = quantityModal.product;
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
      sku: product.sku,
    };
    const newMap = new Map(selectedItems);
    newMap.set(product.id, newItem);
    setSelectedItems(newMap);
    toast.success(`${tempQuantity} × ${product.name} added to cart`);
    setQuantityModal({ product: null, open: false });
  };

  const updateQuantity = (productId, newQuantity) => {
    const item = selectedItems.get(productId);
    if (!item) return;
    const product = products.find((p) => p.id === productId);
    if (newQuantity > product.quantityInStock) {
      toast.error(`Only ${product.quantityInStock} units available`);
      return;
    }
    if (newQuantity < 1) {
      const newMap = new Map(selectedItems);
      newMap.delete(productId);
      setSelectedItems(newMap);
      toast.info(`${item.name} removed`);
    } else {
      const updated = {
        ...item,
        quantity: newQuantity,
        total: newQuantity * item.price,
      };
      const newMap = new Map(selectedItems);
      newMap.set(productId, updated);
      setSelectedItems(newMap);
    }
  };

  const removeItem = (productId) => {
    const newMap = new Map(selectedItems);
    const item = newMap.get(productId);
    newMap.delete(productId);
    setSelectedItems(newMap);
    toast.info(`${item?.name} removed`);
  };

  const handleCheckout = () => {
    if (cartItems.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    setCheckoutOpen(true);
  };

  const submitOrder = async () => {
    if (!formData.name.trim() || !formData.email.trim() || !formData.phone.trim()) {
      toast.error("Please fill all fields");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      toast.error("Enter a valid email address");
      return;
    }
    if (formData.phone.replace(/\D/g, "").length < 10) {
      toast.error("Enter a working phone number");
      return;
    }
    if (!agreementAccepted) {
      toast.error("Please accept the purchase agreement");
      return;
    }
    setSubmitting(true);
    const items: DirectPurchaseItemPayload[] = cartItems.map((item) => ({
      productId: typeof item.id === "string" ? item.id : null,
      productName: item.name,
      sku: item.sku,
      quantity: item.quantity,
      unitPrice: item.price,
      totalAmount: item.total,
    }));
    try {
      const row = await submitDirectPurchaseRequest({
        requesterName: formData.name,
        email: formData.email,
        phone: formData.phone,
        items,
        totalAmount: cartTotal,
        paymentConfirmed: false,
        fulfilled: false,
      });
      // Until admin approves, the tracking reference is the request id.
      setSelectedItems(new Map());
      setCheckoutOpen(false);
      setFormData({ name: "", email: "", phone: "" });
      setAgreementAccepted(false);
      setOrderComplete({
        approvalNumber: row.reference || row.id,
        total: cartTotal,
        dueAt: row.payload.paymentDueAt,
        hours: row.payload.reservationHours,
      });
      toast.success("Order placed! Save your tracking code to check status.");
    } catch (e: any) {
      toast.error(e.message ?? "Failed to place order");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 app-stagger">
      {/* Header with cart button */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Shop Products</h1>
        <Button
          onClick={() => setShowCart(true)}
          className="relative bg-gradient-to-r from-primary to-primary/80 shadow-md shadow-primary/25 hover:brightness-105"
        >
          <ShoppingBag className="h-4 w-4 mr-2" />
          Cart ({cartItems.length})
        </Button>
      </div>

      {/* Search and filter */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search products..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
        />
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
                isSelected ? "border-primary bg-primary/5" : ""
              }`}
              onClick={() => handleProductClick(product)}
            >
              <CardContent className="p-3">
                {/* Product image - make it full width */}
                {product.productImage && (
                  <div className="w-full h-32 mb-2 overflow-hidden rounded-md">
                    <img
                      src={product.productImage}
                      alt={product.name}
                      className="w-full h-full object-cover transition-transform group-hover:scale-105"
                    />
                  </div>
                )}

                {/* Product details */}
                <div className="flex flex-col">
                  <div className="flex items-start justify-between gap-1">
                    <h3
                      className={`font-semibold text-sm truncate flex-1 ${isSelected ? "text-primary" : ""}`}
                    >
                      {product.name}
                    </h3>
                    {isSelected && (
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground mt-1">
                    Stock: {product.quantityInStock}
                  </p>

                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-base font-bold text-primary">
                      ₦{formatAmount(product.sellingPrice)}
                    </p>

                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* No products message */}
      {filteredProducts.length === 0 && (
        <div className="col-span-full text-center py-12">
          <Package className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">No products found</p>
        </div>
      )}

      {/* Cart Dialog */}
      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Your Cart ({cartItems.length})</DialogTitle>
          </DialogHeader>
          {cartItems.length === 0 ? (
            <div className="text-center py-8">
              <ShoppingBag className="h-12 w-12 text-muted-foreground/30 mx-auto" />
              <p>Cart is empty</p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {cartItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg"
                  >
                    {item.image && (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-12 h-12 object-cover rounded"
                      />
                    )}
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{item.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-6 w-6"
                          onClick={() =>
                            updateQuantity(item.id, item.quantity - 1)
                          }
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="text-sm w-8 text-center">
                          {item.quantity}
                        </span>
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-6 w-6"
                          onClick={() =>
                            updateQuantity(item.id, item.quantity + 1)
                          }
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-destructive"
                          onClick={() => removeItem(item.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    <p className="font-semibold">₦{formatAmount(item.total)}</p>
                  </div>
                ))}
              </div>
              <div className="border-t pt-4 flex justify-between font-bold">
                <span>Total</span>
                <span>₦{formatAmount(cartTotal)}</span>
              </div>
              <Button
                className="w-full"
                onClick={() => {
                  setShowCart(false);
                  handleCheckout();
                }}
              >
                Proceed to Checkout
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Checkout Dialog */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Complete Your Order</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Full Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                placeholder="John Doe"
              />
            </div>
            <div>
              <Label>Email Address *</Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                placeholder="you@example.com"
              />
            </div>
            <div>
              <Label>Phone Number *</Label>
              <Input
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
                placeholder="08012345678"
              />
            </div>
            <div className="bg-muted/30 p-3 rounded-lg">
              <p className="text-sm font-medium">Order Summary</p>
              {cartItems.map((item) => (
                <div key={item.id} className="flex justify-between text-xs">
                  <span>
                    {item.quantity}×{item.name}
                  </span>
                  <span>₦{formatAmount(item.total)}</span>
                </div>
              ))}
              <div className="border-t mt-2 pt-2 flex justify-between font-bold">
                <span>Total</span>
                <span>₦{formatAmount(cartTotal)}</span>
              </div>
            </div>
            <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
              <p className="text-xs font-semibold">Before you order</p>
              <ul className="list-disc space-y-1 pl-4 text-[11px] text-muted-foreground">
                <li>Use a valid email address and a working phone number. We use them for payment and pickup updates.</li>
                <li>Items are non-refundable and non-returnable once purchased.</li>
                <li>If an item is unavailable after payment, we will refund your money.</li>
              </ul>
              <label className="flex items-start gap-2 pt-1 text-[11px] text-foreground">
                <Checkbox
                  checked={agreementAccepted}
                  onCheckedChange={(v) => setAgreementAccepted(v === true)}
                  className="mt-0.5"
                />
                <span>I have read and agree to the purchase terms above.</span>
              </label>
            </div>
            <Button
              className="w-full"
              disabled={submitting || !agreementAccepted}
              onClick={submitOrder}
            >
              Place Order
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Order Success Dialog */}
      <Dialog
        open={!!orderComplete}
        onOpenChange={() => setOrderComplete(null)}
      >
        <DialogContent className="max-w-md text-center">
          <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto mb-3" />
          <DialogHeader>
            <DialogTitle>Order Placed Successfully!</DialogTitle>
          </DialogHeader>
          <p>Your tracking code:</p>
          <p className="text-xl font-mono font-bold bg-muted p-2 rounded">
            {orderComplete?.approvalNumber}
          </p>
          <p>Total: ₦{formatAmount(orderComplete?.total || 0)}</p>
          <div className="rounded-lg bg-amber-50 p-3 text-left text-sm text-amber-900">
            <p className="font-semibold">Payment window: {orderComplete?.hours} hours</p>
            <p className="mt-1 text-xs">
              Your items are reserved until {orderComplete?.dueAt ? new Date(orderComplete.dueAt).toLocaleString() : "the deadline"}.
              Complete payment before then or the reservation will expire.
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            Use the code above on the Track Order page for status and the live countdown.
          </p>
          <Button onClick={() => setOrderComplete(null)}>
            Continue Shopping
          </Button>
        </DialogContent>
      </Dialog>

      {/* Quantity modal */}
      <Dialog
        open={quantityModal.open}
        onOpenChange={(open) =>
          !open && setQuantityModal({ product: null, open: false })
        }
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Select Quantity</DialogTitle>
          </DialogHeader>
          {quantityModal.product && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                {quantityModal.product.productImage && (
                  <img
                    src={quantityModal.product.productImage}
                    alt=""
                    className="w-16 h-16 object-cover rounded"
                  />
                )}
                <div>
                  <p className="font-semibold">{quantityModal.product.name}</p>
                  <p className="text-primary">
                    ₦{formatAmount(quantityModal.product.sellingPrice)}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-center gap-4">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setTempQuantity(Math.max(1, tempQuantity - 1))}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="text-2xl font-bold w-16 text-center">
                  {tempQuantity}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() =>
                    setTempQuantity(
                      Math.min(
                        quantityModal.product.quantityInStock,
                        tempQuantity + 1,
                      ),
                    )
                  }
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-center text-sm text-muted-foreground">
                Stock: {quantityModal.product.quantityInStock}
              </p>
              <Button className="w-full" onClick={confirmAdd}>
                Add to Cart (₦
                {formatAmount(
                  tempQuantity * quantityModal.product.sellingPrice,
                )}
                )
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
