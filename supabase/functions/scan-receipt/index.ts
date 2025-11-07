import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import "https://deno.land/x/xhr@0.1.0/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const lovableApiKey = Deno.env.get('LOVABLE_API_KEY');
const aiGatewayUrl = 'https://ai.gateway.lovable.dev/v1/chat/completions';

async function extractItemsFromReceipt(base64Image: string): Promise<string[]> {
  const response = await fetch(aiGatewayUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${lovableApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'google/gemini-2.5-flash',
      messages: [
        {
          role: 'system',
          content: 'Extract grocery or food item names from this receipt and return them as a comma-separated list. Only include the actual food items, not store names, totals, or other receipt information.'
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Extract the list of food items from this receipt image:' },
            { 
              type: 'image_url', 
              image_url: { 
                url: base64Image 
              } 
            }
          ]
        }
      ],
      max_tokens: 500
    })
  });

  if (!response.ok) {
    const error = await response.text();
    console.error('OpenAI API error:', error);
    throw new Error('Failed to extract items from receipt');
  }

  const data = await response.json();
  const itemsText = data.choices[0].message.content.trim();
  
  // Split by commas and clean up
  return itemsText
    .split(',')
    .map((item: string) => item.trim())
    .filter((item: string) => item.length > 0);
}

async function generateRecipes(items: string[]) {
  const itemsList = items.join(', ');
  
  const response = await fetch(aiGatewayUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${lovableApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'google/gemini-2.5-flash',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful chef assistant. Generate creative, easy recipes using available ingredients.'
        },
        {
          role: 'user',
          content: `I have these ingredients: ${itemsList}. 
          
Suggest 3 easy, creative recipes that mostly use them.

For each recipe, provide:
1. Recipe name
2. Short description (1 sentence)
3. List of ingredients (including amounts)
4. Step-by-step instructions
5. Basic nutritional information (calories, protein, carbs, fat per serving)

Format each recipe clearly with headers.`
        }
      ],
      max_tokens: 2000
    })
  });

  if (!response.ok) {
    throw new Error('Failed to generate recipes');
  }

  const data = await response.json();
  const recipesText = data.choices[0].message.content.trim();
  
  // Parse the recipes from the text
  return parseRecipes(recipesText);
}

function parseRecipes(text: string) {
  const recipes = [];
  
  // Split by recipe numbers or headers
  const recipeSections = text.split(/(?=Recipe \d+|### )/i).filter(s => s.trim());
  
  for (const section of recipeSections) {
    if (section.length < 50) continue; // Skip very short sections
    
    const lines = section.split('\n').filter(l => l.trim());
    
    // Extract recipe name (first substantial line)
    const nameMatch = section.match(/(?:Recipe \d+:|###\s+)?(.+?)(?:\n|Description)/i);
    const name = nameMatch ? nameMatch[1].trim().replace(/[*#]/g, '') : 'Delicious Recipe';
    
    // Extract description
    const descMatch = section.match(/Description:?\s*(.+?)(?:\n|Ingredients)/i);
    const description = descMatch ? descMatch[1].trim() : 'A tasty dish made with your ingredients';
    
    // Extract ingredients
    const ingredientsSection = section.match(/Ingredients:?\s*\n([\s\S]+?)(?:\n\n|Instructions|Steps)/i);
    const ingredients = ingredientsSection 
      ? ingredientsSection[1]
          .split('\n')
          .map(line => line.trim())
          .filter(line => line && (line.startsWith('-') || line.startsWith('*') || line.match(/^\d/)))
          .map(line => line.replace(/^[-*\d.)\s]+/, '').trim())
      : [];
    
    // Extract instructions
    const instructionsSection = section.match(/(?:Instructions|Steps):?\s*\n([\s\S]+?)(?:\n\n|Nutrition|$)/i);
    const instructions = instructionsSection
      ? instructionsSection[1]
          .split('\n')
          .map(line => line.trim())
          .filter(line => line && (line.match(/^\d/) || line.startsWith('-') || line.startsWith('*')))
          .map(line => line.replace(/^[-*\d.)\s]+/, '').trim())
      : [];
    
    // Extract nutrition
    const nutritionSection = section.match(/Nutrition(?:al Information)?:?\s*([\s\S]+?)(?:Recipe \d+|###|$)/i);
    const nutrition = nutritionSection ? nutritionSection[1].trim() : null;
    
    if (ingredients.length > 0 && instructions.length > 0) {
      recipes.push({
        name,
        description,
        ingredients,
        instructions,
        nutrition
      });
    }
  }
  
  return recipes.slice(0, 3); // Limit to 3 recipes
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (!lovableApiKey) {
      throw new Error('Lovable API key not configured');
    }

    const { image } = await req.json();
    
    if (!image) {
      throw new Error('No image provided');
    }

    console.log('Extracting items from receipt...');
    const items = await extractItemsFromReceipt(image);
    console.log('Found items:', items);

    console.log('Generating recipes...');
    const recipes = await generateRecipes(items);
    console.log('Generated recipes:', recipes.length);

    return new Response(
      JSON.stringify({ items, recipes }),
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
