import { useState, useEffect } from "react";
import { Routes, Route, Link, useLocation, useNavigate } from "react-router-dom";
import { ClipboardList } from "lucide-react";
import { Button } from "@/shared/ui/button";
import PageTransition from "@/shared/components/PageTransition";
import ShopProducts from "./ShopProducts";
import TrackOrder from "./TrackOrder";
import logo from "@/shared/assets/images/cmsmcs_logo.png";

export default function ShopPortal() {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("shop");

  useEffect(() => {
    if (location.pathname === "/shop/track") setActiveTab("track");
    else setActiveTab("shop");
  }, [location]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-50">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md shadow-sm border-b">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/shop" className="flex items-center gap-2">
            <img src={logo} alt="Cooperative Limited" className="h-8 w-8 object-contain" />
            <div>
              <h1 className="text-lg font-bold text-gray-900">Cooperative Store</h1>
              <p className="text-xs text-gray-500">Shop online – pickup at cooperative</p>
            </div>
          </Link>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/shop/track">
                <ClipboardList className="h-4 w-4 mr-1" /> Track
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/">Home</Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        <div className="mx-auto mb-6 flex max-w-md rounded-full bg-muted/60 p-1 shadow-sm backdrop-blur-sm">
          <button
            onClick={() => navigate("/shop")}
            className={`app-press flex-1 rounded-full px-4 py-2.5 text-sm font-semibold ${
              activeTab === "shop"
                ? "bg-background text-foreground shadow"
                : "text-muted-foreground"
            }`}
          >
            Shop
          </button>
          <button
            onClick={() => navigate("/shop/track")}
            className={`app-press flex-1 rounded-full px-4 py-2.5 text-sm font-semibold ${
              activeTab === "track"
                ? "bg-background text-foreground shadow"
                : "text-muted-foreground"
            }`}
          >
            Track Order
          </button>
        </div>

        <PageTransition>
          <Routes>
            <Route index element={<ShopProducts />} />
            <Route path="track" element={<TrackOrder />} />
          </Routes>
        </PageTransition>
      </div>

    </div>
  );
}