import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

const Header = () => {
  return (
    <header className="border-b bg-background">
      <nav className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
              <MapPin className="h-6 w-6 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">FoodConnect</h1>
              <p className="text-xs text-muted-foreground">Community Food Resources</p>
            </div>
          </Link>
          
          <div className="hidden md:flex items-center gap-6">
            <ThemeToggle />
            <Link to="/" className="text-sm font-medium text-foreground hover:text-primary transition-colors">
              Home
            </Link>
            <Link to="/food-banks" className="text-sm font-medium text-foreground hover:text-primary transition-colors">
              Food Banks
            </Link>
            <Link to="/grocery-stores" className="text-sm font-medium text-foreground hover:text-primary transition-colors">
              Grocery Stores
            </Link>
            <Link to="/receipt-scanner" className="text-sm font-medium text-foreground hover:text-primary transition-colors">
              Receipt Scanner
            </Link>
            <Link to="/gallery" className="text-sm font-medium text-foreground hover:text-primary transition-colors">
              Gallery
            </Link>
            <Link to="/about" className="text-sm font-medium text-foreground hover:text-primary transition-colors">
              About
            </Link>
            <Link to="/contact" className="text-sm font-medium text-foreground hover:text-primary transition-colors">
              Contact
            </Link>
          </div>
        </div>
      </nav>
    </header>
  );
};

export default Header;
