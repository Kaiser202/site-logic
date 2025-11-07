import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Helper to geocode ZIP to coordinates
async function geocodeZip(zipCode: string) {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?postalcode=${zipCode}&country=USA&format=json`,
      {
        headers: {
          'User-Agent': 'FoodConnect/1.0'
        }
      }
    );
    
    const data = await response.json();
    if (data && data.length > 0) {
      return {
        lat: parseFloat(data[0].lat),
        lon: parseFloat(data[0].lon)
      };
    }
  } catch (error) {
    console.error('Geocoding error:', error);
  }
  return null;
}

// Helper to calculate distance between two points
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 3959; // Earth's radius in miles
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { zipCode, lat, lon, radius = 10 } = await req.json();
    
    console.log('Finding food banks for:', { zipCode, lat, lon, radius });

    let searchLat = lat;
    let searchLon = lon;

    // If we have a ZIP code but no coordinates, geocode it
    if (zipCode && (!searchLat || !searchLon)) {
      const coords = await geocodeZip(zipCode);
      if (coords) {
        searchLat = coords.lat;
        searchLon = coords.lon;
      } else {
        throw new Error('Could not find coordinates for ZIP code');
      }
    }

    if (!searchLat || !searchLon) {
      throw new Error('Location coordinates are required');
    }

    console.log('Searching near:', searchLat, searchLon);

    // Use Overpass API to find food banks, food pantries, and soup kitchens
    const radiusMeters = radius * 1609.34; // Convert miles to meters
    
    const overpassQuery = `
      [out:json][timeout:25];
      (
        node["amenity"="food_bank"](around:${radiusMeters},${searchLat},${searchLon});
        way["amenity"="food_bank"](around:${radiusMeters},${searchLat},${searchLon});
        node["amenity"="social_facility"]["social_facility"="food_bank"](around:${radiusMeters},${searchLat},${searchLon});
        way["amenity"="social_facility"]["social_facility"="food_bank"](around:${radiusMeters},${searchLat},${searchLon});
        node["amenity"="community_centre"]["community_centre:for"="food_distribution"](around:${radiusMeters},${searchLat},${searchLon});
        way["amenity"="community_centre"]["community_centre:for"="food_distribution"](around:${radiusMeters},${searchLat},${searchLon});
      );
      out center;
    `;

    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: overpassQuery,
      headers: {
        'Content-Type': 'text/plain'
      }
    });

    if (!response.ok) {
      console.error(`Overpass API error: ${response.status}`);
      throw new Error(`Overpass API error: ${response.status}`);
    }

    const data = await response.json();
    
    const results = data.elements
      .map((element: any) => {
        // Get coordinates (different for nodes vs ways)
        const bankLat = element.lat || element.center?.lat;
        const bankLon = element.lon || element.center?.lon;
        
        if (!bankLat || !bankLon) return null;

        const distance = calculateDistance(searchLat, searchLon, bankLat, bankLon);

        // Build address from tags
        const tags = element.tags || {};
        const addressParts = [
          tags['addr:housenumber'],
          tags['addr:street'],
          tags['addr:city'],
          tags['addr:state'],
          tags['addr:postcode']
        ].filter(Boolean);

        return {
          name: tags.name || tags.operator || 'Food Bank',
          address: addressParts.length > 0 
            ? addressParts.join(', ')
            : 'Address not available',
          distance: distance,
          phone: tags.phone || tags['contact:phone'] || null,
          hours: tags.opening_hours || null
        };
      })
      .filter((bank: any) => bank !== null)
      .sort((a: any, b: any) => a.distance - b.distance)
      .slice(0, 20); // Limit to 20 results

    console.log(`Found ${results.length} food banks`);

    return new Response(
      JSON.stringify({ results }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ 
        error: error.message,
        results: [] 
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
