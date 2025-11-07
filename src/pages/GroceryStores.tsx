import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { MapPin, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/Header";

interface Store {
  name: string;
  address: string;
  distance: number;
}

const GroceryStores = () => {
  const [zipCode, setZipCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Store[]>([]);
  const { toast } = useToast();

  const searchStores = async () => {
    if (!zipCode.trim()) {
      toast({
        title: "ZIP code required",
        description: "Please enter a ZIP code to search",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("find-grocery-stores", {
        body: { zipCode, radius: 5 },
      });

      if (error) throw error;

      setResults(data.results || []);
      
      if (data.results?.length === 0) {
        toast({
          title: "No results found",
          description: "Try expanding your search area",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to search grocery stores",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFindNearby = () => {
    if (navigator.geolocation) {
      setLoading(true);
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            const { data, error } = await supabase.functions.invoke("find-grocery-stores", {
              body: {
                lat: position.coords.latitude,
                lon: position.coords.longitude,
                radius: 5,
              },
            });

            if (error) throw error;
            setResults(data.results || []);
          } catch (error: any) {
            toast({
              title: "Error",
              description: error.message || "Failed to find nearby stores",
              variant: "destructive",
            });
          } finally {
            setLoading(false);
          }
        },
        () => {
          setLoading(false);
          toast({
            title: "Location access denied",
            description: "Please enable location access or enter a ZIP code",
            variant: "destructive",
          });
        }
      );
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-6">Find Grocery Stores</h1>
        
        <div className="mb-8 flex gap-4 max-w-2xl">
          <Input
            placeholder="Enter ZIP code"
            value={zipCode}
            onChange={(e) => setZipCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && searchStores()}
          />
          <Button onClick={searchStores} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Search
          </Button>
          <Button onClick={handleFindNearby} disabled={loading} variant="outline">
            <MapPin className="mr-2 h-4 w-4" />
            Near Me
          </Button>
        </div>

        {results.length > 0 && (
          <div className="space-y-4">
            <p className="text-muted-foreground">Found {results.length} store(s)</p>
            
            {results.map((store, index) => (
              <Card key={index} className="p-6">
                <h3 className="text-xl font-semibold mb-2">{store.name}</h3>
                <div className="flex items-start gap-2 text-muted-foreground">
                  <MapPin className="h-5 w-5 mt-0.5 flex-shrink-0" />
                  <div>
                    <p>{store.address}</p>
                    <p className="text-sm font-medium text-primary mt-1">
                      {store.distance.toFixed(1)} miles away
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default GroceryStores;
