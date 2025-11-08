import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { MapPin, Phone, Clock, Loader2, Navigation } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/Header";
import { MapView } from "@/components/MapView";

interface FoodBank {
  name: string;
  address: string;
  distance: number;
  phone?: string;
  hours?: string;
  lat?: number;
  lon?: number;
}

const FoodBanks = () => {
  const [searchParams] = useSearchParams();
  const [zipCode, setZipCode] = useState(searchParams.get("zip") || "");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<FoodBank[]>([]);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const { toast } = useToast();

  const searchFoodBanks = async () => {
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
      const { data, error } = await supabase.functions.invoke("find-food-banks", {
        body: { zipCode, radius: 10 },
      });

      if (error) throw error;

      setResults(data.results || []);
      
      if (data.results?.length === 0) {
        toast({
          title: "No results found",
          description: "Try expanding your search radius or check the ZIP code",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to search food banks",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleNearMe = () => {
    if (navigator.geolocation) {
      setLoading(true);
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          setUserLocation({ lat, lon });

          try {
            const { data, error } = await supabase.functions.invoke("find-food-banks", {
              body: { lat, lon, radius: 10 },
            });

            if (error) throw error;
            setResults(data.results || []);
          } catch (error: any) {
            toast({
              title: "Error",
              description: error.message || "Failed to find nearby food banks",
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

  useEffect(() => {
    if (searchParams.get("zip")) {
      searchFoodBanks();
    }
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-6">Find Food Banks & SNAP Retailers</h1>
        
        <div className="mb-8 flex gap-4 max-w-2xl">
          <Input
            placeholder="Enter ZIP code"
            value={zipCode}
            onChange={(e) => setZipCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && searchFoodBanks()}
          />
          <Button onClick={searchFoodBanks} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Searching...
              </>
            ) : (
              "Search"
            )}
          </Button>
          <Button onClick={handleNearMe} disabled={loading} variant="outline">
            <Navigation className="mr-2 h-4 w-4" />
            Near Me
          </Button>
        </div>

        {results.length > 0 && (
          <div className="mb-8">
            <MapView 
              locations={results.filter(r => r.lat && r.lon).map(r => ({
                lat: r.lat!,
                lon: r.lon!,
                name: r.name,
                address: r.address,
                distance: r.distance,
              }))}
              center={userLocation}
            />
          </div>
        )}

        {results.length > 0 && (
          <div className="space-y-4">
            <p className="text-muted-foreground">
              Found {results.length} location(s) near {zipCode}
            </p>
            
            {results.map((bank, index) => (
              <Card key={index} className="p-6">
                <h3 className="text-xl font-semibold mb-2">{bank.name}</h3>
                
                <div className="space-y-2 text-muted-foreground">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-5 w-5 mt-0.5 flex-shrink-0" />
                    <p>{bank.address}</p>
                  </div>
                  
                  {bank.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-5 w-5" />
                      <p>{bank.phone}</p>
                    </div>
                  )}
                  
                  {bank.hours && (
                    <div className="flex items-center gap-2">
                      <Clock className="h-5 w-5" />
                      <p>{bank.hours}</p>
                    </div>
                  )}
                  
                  <p className="text-sm font-medium text-primary">
                    {bank.distance.toFixed(1)} miles away
                  </p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default FoodBanks;
