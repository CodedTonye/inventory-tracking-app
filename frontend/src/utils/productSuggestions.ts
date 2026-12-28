export interface ProductSuggestion {
  name: string;
  category: string;
  unit: string;
  referenceLevel: number;
}

export const COMMON_CATEGORIES = [
  'Grains & Flour',
  'Oils & Condiments',
  'Dairy & Beverages',
  'Beverages',
  'Groceries',
  'Pantry',
  'Breakfast',
  'Canned Goods',
  'Pharmacy',
  'Personal Care',
  'Household',
  'Snacks',
  'Frozen & Chilled',
];

export const COMMON_UNITS = [
  'piece',
  'pack',
  'carton',
  'bag',
  'bottle',
  'tin',
  'jar',
  'box',
  'keg',
  'sachet',
  'tube',
  'roll',
  'kg',
];

export const SUGGESTED_PRODUCTS: ProductSuggestion[] = [
  { name: 'Organic Basmati Rice 5kg', category: 'Grains & Flour', unit: 'bag', referenceLevel: 50 },
  { name: 'Parboiled Long Grain Rice 50kg', category: 'Grains & Flour', unit: 'bag', referenceLevel: 30 },
  { name: 'Golden Penny Semovita 5kg', category: 'Grains & Flour', unit: 'bag', referenceLevel: 40 },
  { name: 'Garri Ijebu 5kg', category: 'Grains & Flour', unit: 'bag', referenceLevel: 40 },
  { name: 'Plantain Flour 1kg', category: 'Grains & Flour', unit: 'bag', referenceLevel: 35 },
  { name: 'Honeywell Wheat Meal 5kg', category: 'Grains & Flour', unit: 'bag', referenceLevel: 30 },
  { name: 'Indomie Instant Noodles Carton', category: 'Groceries', unit: 'carton', referenceLevel: 40 },
  { name: 'Golden Penny Spaghetti 500g', category: 'Groceries', unit: 'pack', referenceLevel: 60 },
  { name: 'Kings Vegetable Oil 5L', category: 'Oils & Condiments', unit: 'keg', referenceLevel: 30 },
  { name: 'Cold-Pressed Olive Oil 1L', category: 'Oils & Condiments', unit: 'bottle', referenceLevel: 35 },
  { name: 'Red Palm Oil 5L', category: 'Oils & Condiments', unit: 'keg', referenceLevel: 30 },
  { name: 'Gino Tomato Paste 400g', category: 'Oils & Condiments', unit: 'tin', referenceLevel: 50 },
  { name: 'Knorr Seasoning Cubes Pack', category: 'Oils & Condiments', unit: 'pack', referenceLevel: 50 },
  { name: 'Peak Evaporated Milk 160g', category: 'Dairy & Beverages', unit: 'tin', referenceLevel: 60 },
  { name: 'Peak Full Cream Milk Powder 400g', category: 'Dairy & Beverages', unit: 'tin', referenceLevel: 40 },
  { name: 'Dano Full Cream Milk 400g', category: 'Dairy & Beverages', unit: 'tin', referenceLevel: 40 },
  { name: 'Barista Oat Milk 1L', category: 'Dairy & Beverages', unit: 'carton', referenceLevel: 40 },
  { name: 'Organic Almond Milk 1L', category: 'Dairy & Beverages', unit: 'carton', referenceLevel: 30 },
  { name: 'Milo Chocolate Drink 500g', category: 'Dairy & Beverages', unit: 'tin', referenceLevel: 40 },
  { name: 'Bournvita Cocoa Drink 500g', category: 'Dairy & Beverages', unit: 'jar', referenceLevel: 35 },
  { name: 'Single-Origin Espresso Beans 1kg', category: 'Beverages', unit: 'pack', referenceLevel: 25 },
  { name: 'Nescafe Classic Coffee 200g', category: 'Beverages', unit: 'jar', referenceLevel: 30 },
  { name: 'Eva Bottled Water 75cl (Pack of 12)', category: 'Beverages', unit: 'pack', referenceLevel: 50 },
  { name: 'Coca-Cola 50cl (Pack of 12)', category: 'Beverages', unit: 'pack', referenceLevel: 50 },
  { name: 'Maltina Classic 33cl (Pack of 24)', category: 'Beverages', unit: 'pack', referenceLevel: 35 },
  { name: 'Chivita Active Juice 1L', category: 'Beverages', unit: 'carton', referenceLevel: 40 },
  { name: 'Dangote Refined Sugar 1kg', category: 'Pantry', unit: 'pack', referenceLevel: 50 },
  { name: 'Dangote Table Salt 500g', category: 'Pantry', unit: 'pack', referenceLevel: 60 },
  { name: 'Wildflower Raw Honey 500g', category: 'Pantry', unit: 'jar', referenceLevel: 30 },
  { name: 'Kelloggs Cornflakes 500g', category: 'Breakfast', unit: 'box', referenceLevel: 30 },
  { name: 'Quaker Oats 500g', category: 'Breakfast', unit: 'tin', referenceLevel: 30 },
  { name: 'Titus Sardines in Vegetable Oil 125g', category: 'Canned Goods', unit: 'tin', referenceLevel: 60 },
  { name: 'Heinz Baked Beans 415g', category: 'Canned Goods', unit: 'tin', referenceLevel: 40 },
  { name: 'Paracetamol 500mg Tablets', category: 'Pharmacy', unit: 'pack', referenceLevel: 80 },
  { name: 'Vitamin C 1000mg Effervescent', category: 'Pharmacy', unit: 'tube', referenceLevel: 50 },
  { name: 'Amoxicillin 500mg Capsules', category: 'Pharmacy', unit: 'pack', referenceLevel: 50 },
  { name: 'Artemether-Lumefantrine Antimalarial', category: 'Pharmacy', unit: 'pack', referenceLevel: 60 },
  { name: 'Blood Tonic 200ml', category: 'Pharmacy', unit: 'bottle', referenceLevel: 40 },
  { name: 'Dettol Antiseptic Liquid 500ml', category: 'Personal Care', unit: 'bottle', referenceLevel: 40 },
  { name: 'Hand Sanitizer 500ml', category: 'Personal Care', unit: 'bottle', referenceLevel: 40 },
  { name: 'Oral-B Toothpaste 140g', category: 'Personal Care', unit: 'tube', referenceLevel: 50 },
  { name: 'Ariel Washing Powder 1kg', category: 'Household', unit: 'pack', referenceLevel: 45 },
  { name: 'Morning Fresh Dishwashing Liquid 450ml', category: 'Household', unit: 'bottle', referenceLevel: 45 },
  { name: 'Hypo Bleach 1L', category: 'Household', unit: 'bottle', referenceLevel: 50 },
  { name: 'Toilet Tissue Roll (Pack of 12)', category: 'Household', unit: 'pack', referenceLevel: 40 },
];

/** Returns up to 6 matching product completions ranked by prefix match first. */
export function searchProductSuggestions(query: string): ProductSuggestion[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const starts = SUGGESTED_PRODUCTS.filter((p) => p.name.toLowerCase().startsWith(q));
  const includes = SUGGESTED_PRODUCTS.filter(
    (p) => !p.name.toLowerCase().startsWith(q) && (p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
  );
  return [...starts, ...includes].slice(0, 6);
}

/** Smart keyword inference for brand-new product names not in the catalog list. */
export function inferProductDefaults(name: string): { category: string; unit: string } | null {
  const s = name.toLowerCase();
  if (s.trim().length < 3) return null;

  let unit = 'piece';
  if (/\b(carton|ctn)\b/.test(s)) unit = 'carton';
  else if (/\b(keg|jerrycan|5l|10l|25l)\b/.test(s)) unit = 'keg';
  else if (/\b(bag|sack|5kg|10kg|25kg|50kg)\b/.test(s)) unit = 'bag';
  else if (/\b(bottle|ml|cl|1l|2l|syrup|tonic|oil|bleach|sanitizer)\b/.test(s)) unit = 'bottle';
  else if (/\b(tin|can|sardine|milk|milo|oat|paste)\b/.test(s)) unit = 'tin';
  else if (/\b(jar|honey|coffee|jam|mayo)\b/.test(s)) unit = 'jar';
  else if (/\b(box|cereal|cornflake|biscuit)\b/.test(s)) unit = 'box';
  else if (/\b(tube|toothpaste|cream|ointment|effervescent)\b/.test(s)) unit = 'tube';
  else if (/\b(pack|tablet|capsule|water|soda|sugar|salt|pasta|spaghetti|noodle|diaper|tissue|detergent)\b/.test(s)) unit = 'pack';
  else if (/\b(sachet)\b/.test(s)) unit = 'sachet';

  if (/\b(rice|garri|semo|semovita|flour|wheat|beans|yam|grain)\b/.test(s)) return { category: 'Grains & Flour', unit };
  if (/\b(oil|palm|tomato|paste|seasoning|maggi|knorr|curry|thyme|pepper|sauce)\b/.test(s)) return { category: 'Oils & Condiments', unit };
  if (/\b(milk|milo|bournvita|yoghurt|yogurt|butter|cheese|cream)\b/.test(s)) return { category: 'Dairy & Beverages', unit };
  if (/\b(water|cola|coke|fanta|malt|juice|drink|tea|coffee|espresso|soda|wine)\b/.test(s)) return { category: 'Beverages', unit };
  if (/\b(tablet|capsule|syrup|vitamin|paracetamol|amoxicillin|malaria|tonic|drug|med|antibiotic|pain)\b/.test(s)) return { category: 'Pharmacy', unit };
  if (/\b(soap|dettol|sanitizer|toothpaste|shampoo|lotion|deodorant|perfume|cream)\b/.test(s)) return { category: 'Personal Care', unit };
  if (/\b(bleach|detergent|washing|dish|tissue|paper|mop|broom|hypo|ariel|omo)\b/.test(s)) return { category: 'Household', unit };
  if (/\b(sugar|salt|honey|jam|peanut|spaghetti|noodle|indomie|pasta|macaroni)\b/.test(s)) return { category: 'Groceries', unit };
  if (/\b(oat|cereal|cornflake|bread|biscuit|cracker|chin|snack)\b/.test(s)) return { category: 'Breakfast', unit };

  return unit !== 'piece' ? { category: 'Groceries', unit } : null;
}
