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

// Helper to calculate distance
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
    
    console.log('Finding EBT-accepting grocery stores for:', { zipCode, lat, lon, radius });

    let searchLat = lat;
    let searchLon = lon;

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

    // Query USDA SNAP Retailer Locator API using ArcGIS Feature Service
    const snapApiUrl = 'https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/Store_Locations/FeatureServer/0/query';
    
    // Calculate bounding box (approximate)
    const latDelta = radius / 69; // 1 degree latitude ≈ 69 miles
    const lonDelta = radius / (69 * Math.cos(searchLat * Math.PI / 180));
    
    const params = new URLSearchParams({
      f: 'json',
      where: '1=1',
      outFields: 'Store_Name,Address,Address2,City,State,Zip5,Longitude,Latitude',
      geometry: JSON.stringify({
        xmin: searchLon - lonDelta,
        ymin: searchLat - latDelta,
        xmax: searchLon + lonDelta,
        ymax: searchLat + latDelta,
        spatialReference: { wkid: 4326 }
      }),
      geometryType: 'esriGeometryEnvelope',
      spatialRel: 'esriSpatialRelIntersects',
      returnGeometry: 'false',
      outSR: '4326',
    });

    const snapResponse = await fetch(`${snapApiUrl}?${params.toString()}`);

    if (!snapResponse.ok) {
      throw new Error(`SNAP API error: ${snapResponse.status}`);
    }

    const snapData = await snapResponse.json();

    if (!snapData.features || snapData.features.length === 0) {
      console.log('No EBT-accepting stores found');
      return new Response(
        JSON.stringify({ results: [] }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Process the results
    const stores = snapData.features
      .map((feature: any) => {
        const attrs = feature.attributes;
        const storeLat = attrs.Latitude;
        const storeLon = attrs.Longitude;
        
        if (!storeLat || !storeLon) return null;
        
        const distance = calculateDistance(searchLat, searchLon, storeLat, storeLon);
        
        if (distance > radius) return null;

        const address = [
          attrs.Address,
          attrs.Address2,
          attrs.City,
          attrs.State,
          attrs.Zip5
        ].filter(Boolean).join(', ');

        return {
          name: attrs.Store_Name || 'Unknown Store',
          address: address || 'Address not available',
          distance: distance,
          lat: storeLat,
          lon: storeLon,
          acceptsEBT: true,
        };
      })
      .filter(Boolean);

    // Sort by distance and limit results
    stores.sort((a: any, b: any) => a.distance - b.distance);
    const limitedStores = stores.slice(0, 50);

    console.log(`Found ${limitedStores.length} EBT-accepting stores`);

    return new Response(
      JSON.stringify({ results: limitedStores }),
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
