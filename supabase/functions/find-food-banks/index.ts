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

    // Query USDA SNAP Retailer API
    const featureServiceUrl = 
      "https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/Store_Locations/FeatureServer/0/query";
    
    const params = new URLSearchParams({
      where: '1=1',
      geometry: `${searchLon},${searchLat}`,
      geometryType: 'esriGeometryPoint',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      distance: String(radius * 1609.34), // Convert miles to meters
      units: 'esriSRUnit_Meter',
      outFields: '*',
      returnGeometry: 'true',
      f: 'json'
    });
    
    const response = await fetch(`${featureServiceUrl}?${params}`);
    
    if (!response.ok) {
      throw new Error(`USDA API error: ${response.status}`);
    }
    
    const data = await response.json();
    
    const results = (data.features || []).map((feature: any) => {
      const attrs = feature.attributes;
      const geom = feature.geometry;
      
      const distance = calculateDistance(
        searchLat,
        searchLon,
        geom.y,
        geom.x
      );

      return {
        name: attrs.Store_Name || 'Unknown Store',
        address: `${attrs.Address || ''}, ${attrs.City || ''}, ${attrs.State || ''} ${attrs.Zip5 || ''}`.trim(),
        distance: distance,
        phone: attrs.Store_Phone || null,
        hours: null
      };
    }).sort((a: any, b: any) => a.distance - b.distance);

    console.log(`Found ${results.length} locations`);

    return new Response(
      JSON.stringify({ results }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
