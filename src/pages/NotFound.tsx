import { useLocation, Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { Home, ArrowLeft, Search, Compass, Heart, ShoppingBag, Users } from "lucide-react";
import { Button } from "@/shared/ui/button";
import logo from "@/shared/assets/images/cmsmcs_logo.png";

const NotFound = () => {
  const location = useLocation();
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [particles, setParticles] = useState([]);

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname
    );
    
    // Create particles for background effect
    const newParticles = Array.from({ length: 50 }, () => ({
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 3 + 1,
      duration: Math.random() * 20 + 10,
      delay: Math.random() * 5
    }));
    setParticles(newParticles);
  }, [location.pathname]);

  useEffect(() => {
    const handleMouseMove = (e) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const suggestedLinks = [
    { title: "Members Portal", path: "/members", icon: Users, color: "from-blue-500 to-blue-600" },
    { title: "Shop Online", path: "/shop", icon: ShoppingBag, color: "from-green-500 to-green-600" },
    { title: "Home Page", path: "/", icon: Home, color: "from-purple-500 to-purple-600" }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-100 overflow-hidden relative">
      {/* Animated Background Particles */}
      <div className="absolute inset-0 overflow-hidden">
        {particles.map((particle, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-primary/10"
            style={{
              left: `${particle.x}%`,
              top: `${particle.y}%`,
              width: `${particle.size}px`,
              height: `${particle.size}px`,
              animation: `float ${particle.duration}s ease-in-out infinite`,
              animationDelay: `${particle.delay}s`
            }}
          />
        ))}
      </div>

      {/* Gradient Orb that follows mouse */}
      <div 
        className="absolute w-96 h-96 rounded-full blur-3xl transition-transform duration-300 ease-out pointer-events-none"
        style={{
          background: 'radial-gradient(circle, rgba(13,148,136,0.15) 0%, rgba(13,148,136,0) 70%)',
          left: `${mousePosition.x}%`,
          top: `${mousePosition.y}%`,
          transform: 'translate(-50%, -50%)'
        }}
      />

      {/* Header */}
      <header className="relative z-10 bg-white/80 backdrop-blur-sm border-b border-gray-100">
        <div className="container mx-auto px-4 py-4">
          <Link to="/" className="flex items-center gap-3 group w-fit">
            <div className="w-10 h-10 bg-gradient-to-br from-primary to-primary/70 rounded-xl flex items-center justify-center shadow-lg transform transition-transform group-hover:scale-105">
              <img src={logo} alt="Cooperative Limited Logo" className="w-6 h-6 object-contain" />
            </div>
            <div>
              <h1 className="text-lg font-bold bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">
                Cooperative Limited
              </h1>
              <p className="text-xs text-gray-500">Cooperative Management System</p>
            </div>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <div className="relative z-10 container mx-auto px-4 py-16 md:py-24">
        <div className="max-w-4xl mx-auto">
          {/* 404 Animation */}
          <div className="text-center mb-12 animate-fade-in">
            <div className="relative inline-block">
              <div className="text-[150px] md:text-[200px] font-black leading-none tracking-tighter bg-gradient-to-r from-gray-900 via-primary to-gray-900 bg-clip-text text-transparent animate-float">
                404
              </div>
              <div className="absolute inset-0 text-[150px] md:text-[200px] font-black leading-none tracking-tighter bg-gradient-to-r from-primary/20 via-transparent to-primary/20 bg-clip-text text-transparent blur-sm animate-pulse">
                404
              </div>
            </div>
            
            {/* Animated Divider */}
            <div className="flex items-center justify-center gap-3 my-6">
              <div className="h-px w-12 bg-gradient-to-r from-transparent to-primary"></div>
              <Compass className="h-6 w-6 text-primary animate-spin-slow" />
              <div className="h-px w-12 bg-gradient-to-l from-transparent to-primary"></div>
            </div>
            
            <h2 className="text-2xl md:text-3xl font-bold text-gray-800 mb-4">
              Oops! Page Not Found
            </h2>
            <p className="text-gray-600 text-lg mb-2">
              The page you're looking for doesn't exist or has been moved.
            </p>
            <p className="text-gray-500 text-sm font-mono bg-gray-100 rounded-lg px-4 py-2 inline-block mt-2">
              {location.pathname}
            </p>
          </div>

          {/* Search Section */}
          <div className="max-w-md mx-auto mb-12 animate-slide-up">
            <div className="relative group">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400 group-focus-within:text-primary transition-colors" />
              <input
                type="text"
                placeholder="Search for members portal, shop, or help..."
                className="w-full pl-12 pr-4 py-4 bg-white border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-sm"
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    // Handle search - can implement later
                    console.log('Search:', (e.target as HTMLInputElement).value);
                  }
                }}
              />
            </div>
          </div>

          {/* Suggested Links */}
          <div className="mb-12 animate-slide-up" style={{ animationDelay: "200ms" }}>
            <h3 className="text-center text-gray-700 font-semibold mb-6 flex items-center justify-center gap-2">
              <Heart className="h-5 w-5 text-primary" />
              You might be looking for
              <Heart className="h-5 w-5 text-primary" />
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {suggestedLinks.map((link, idx) => (
                <Link key={link.title} to={link.path}>
                  <div className="group bg-white rounded-xl p-4 shadow-md hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1 border border-gray-100">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 bg-gradient-to-br ${link.color} rounded-lg flex items-center justify-center shadow-md transform transition-transform group-hover:scale-110`}>
                        <link.icon className="h-5 w-5 text-white" />
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold text-gray-800 group-hover:text-primary transition-colors">
                          {link.title}
                        </h4>
                        <p className="text-xs text-gray-500">Click to navigate →</p>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center animate-slide-up" style={{ animationDelay: "400ms" }}>
            <Button asChild className="bg-gradient-to-r from-primary to-primary/80 hover:shadow-lg transition-all rounded-full px-8 group">
              <Link to="/">
                <Home className="mr-2 h-4 w-4 transition-transform group-hover:scale-110" />
                Back to Home
              </Link>
            </Button>
            <Button asChild variant="outline" className="border-gray-300 hover:border-primary hover:text-primary transition-all rounded-full px-8 group">
              <button onClick={() => window.history.back()}>
                <ArrowLeft className="mr-2 h-4 w-4 transition-transform group-hover:-translate-x-1" />
                Go Back
              </button>
            </Button>
          </div>

          {/* Help Text */}
          <div className="text-center mt-12 text-sm text-gray-400 animate-fade-in" style={{ animationDelay: "600ms" }}>
            <p>Need assistance? Contact our support team at <a href="mailto:admin@cooperative.example" className="text-primary hover:underline">admin@cooperative.example</a></p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="relative z-10 bg-white/80 backdrop-blur-sm border-t border-gray-100 mt-16">
        <div className="container mx-auto px-4 py-6">
          <div className="text-center text-sm text-gray-500">
            © {new Date().getFullYear()} Cooperative Limited. All rights reserved.
          </div>
        </div>
      </footer>

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slide-up {
          from { opacity: 0; transform: translateY(40px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0px) translateX(0px); }
          50% { transform: translateY(-20px) translateX(10px); }
        }
        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-fade-in { animation: fade-in 0.8s ease-out forwards; }
        .animate-slide-up { animation: slide-up 0.8s ease-out forwards; opacity: 0; }
        .animate-float { animation: float 6s ease-in-out infinite; }
        .animate-spin-slow { animation: spin-slow 8s linear infinite; }
      ` }} />
    </div>
  );
};

export default NotFound;
