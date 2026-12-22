const SPEC={
  "slug": "pack-ratio",
  "name": "Pack Ratio",
  "rate": "",
  "host": "Excel",
  "tag": "Apparel order planning",
  "title": "Buy the right mix of size packs.",
  "blurb": "Find the best whole-pack order for a size curve and see where surplus or shortages remain.",
  "body": "Compare fixed pack ratios from a supplier. Set the cost of a missing unit and the cost of excess stock for each size. Calculate a whole-pack mix, compare the next best option, and review the exact quantity to order per size. Reuse the same workflow for the next colorway.",
  "keywords": "size curve, prepack, apparel buying",
  "accent": "#7446ac",
  "symbol": "M8 3l-6 4 3 6 3-2v10h8V11l3 2 3-6-6-4 Q12 9 8 3z M9 16h6",
  "action": "Optimize packs",
  "limit": "Run one style and color at a time. This minimizes your shortage and surplus penalties within the stated pack limits. It does not model freight, discounts or the cost of placing an order. Up to 500,000 combinations and 30 sizes.",
  "inputs": [
    {
      "name": "Size targets",
      "mode": "grid",
      "tip": "Enter whole units and penalty per unit in the same currency.",
      "sample": "size,target,short_cost,extra_cost\nXS,7,18,8\nS,16,22,6\nM,29,25,6\nL,20,22,6\nXL,9,16,8"
    },
    {
      "name": "Supplier packs",
      "mode": "grid",
      "tip": "List one row per pack and size. Repeat the pack limit on its rows. Omitted sizes count as zero.",
      "sample": "pack,max_packs,size,units\nClassic,16,XS,1\nClassic,16,S,2\nClassic,16,M,2\nClassic,16,L,2\nClassic,16,XL,1\nCore,14,S,1\nCore,14,M,3\nCore,14,L,2\nWide,8,XS,1\nWide,8,M,1\nWide,8,XL,2"
    }
  ]
}
