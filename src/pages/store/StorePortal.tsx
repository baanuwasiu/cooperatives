
import { Link } from "react-router-dom";
import { Store, ArrowLeft, Package, BarChart3, Users, Settings } from "lucide-react";
import { Button } from "@/shared/ui/button";
import logo from "@/shared/assets/images/cmsmcs_logo.png";

const StorePortal = () => {
  const features = [
    {
      title: "Inventory Management",
      description: "Track stock levels and manage products",
      icon: Package,
      comingSoon: true
    },
    {
      title: "Sales Analytics",
      description: "View sales reports and performance metrics",
      icon: BarChart3,
      comingSoon: true
    },
    {
      title: "Customer Management",
      description: "Manage customer accounts and orders",
      icon: Users,
      comingSoon: true
    },
    {
      title: "Store Settings",
      description: "Configure store preferences and settings",
      icon: Settings,
      comingSoon: true
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 to-background">
      {/* Header */}
      <header className="bg-background border-b shadow-sm">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Home
              </Link>
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
              <img src={logo} alt="Cooperative Limited" className="w-6 h-6 object-contain" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-primary">Store Management</h1>
              <p className="text-xs text-muted-foreground">Cooperative Limited</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto text-center mb-12 animate-fade-in">
          <Store className="h-16 w-16 text-primary mx-auto mb-4" />
          <h1 className="text-4xl font-bold mb-4 text-primary">Store Management Portal</h1>
          <p className="text-lg text-muted-foreground mb-8">
            Manage your cooperative store operations, inventory, and sales efficiently.
          </p>
          <div className="bg-primary/10 border border-primary/20 rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-2 text-primary">Under Development</h2>
            <p className="text-muted-foreground">
              The store management portal is currently being developed. 
              Soon you'll be able to manage inventory, track sales, and handle customer orders.
            </p>
          </div>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
          {features.map((feature, index) => (
            <div 
              key={feature.title}
              className="bg-background border rounded-lg p-6 shadow-sm animate-fade-in"
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-primary/10 rounded-lg">
                  <feature.icon className="h-6 w-6 text-primary" />
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold mb-2 text-primary">{feature.title}</h3>
                  <p className="text-muted-foreground text-sm mb-3">{feature.description}</p>
                  {feature.comingSoon && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                      Coming Soon
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};

export default StorePortal;
