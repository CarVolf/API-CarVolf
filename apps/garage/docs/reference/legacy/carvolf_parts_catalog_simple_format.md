# CarVolf Garage OS — Parts Catalog (Simple Format)

## Objective
Design a clean, simple **Parts Catalog** screen for CarVolf Garage OS using the existing CarVolf design system.

## Required Table Columns
Use **only these six columns**, in this exact order:

1. Part Name
2. Qnt
3. Manufacturer
4. Model
5. Purchase Price
6. Sell Price

## Table Preview
| Part Name | Qnt | Manufacturer | Model | Purchase Price | Sell Price |
|---|---:|---|---|---:|---:|
| Engine Oil Filter | 12 | Example Manufacturer | Maruti Swift | ₹250 | ₹350 |
| Air Filter | 8 | Example Manufacturer | Hyundai Creta | ₹300 | ₹420 |
| Front Brake Pads | 5 | Example Manufacturer | Tata Nexon | ₹900 | ₹1,250 |

*The rows above are illustrative UI examples only. Do not treat the manufacturers, vehicle compatibility, quantities, or prices as verified catalog data.*

## Design Requirements
- Use the existing CarVolf design system and reusable components from the supplied Figma file.
- Light mode only.
- Use CarVolf Blue: `#1C70D4` for primary actions and selected states.
- Create a clear page title: **Parts Catalog**.
- Add a primary **Add Part** action.
- Provide a search field for finding parts by part name, manufacturer, or model.
- Render the six required columns in a tidy, readable data table.
- Use Indian Rupee formatting for Purchase Price and Sell Price.
- Allow users to add and edit records using only these fields: Part Name, Qnt, Manufacturer, Model, Purchase Price, Sell Price.
- Use sensible form validation: Part Name is required; Qnt must be a non-negative whole number; prices must be non-negative amounts.
- Include a useful empty state when no parts have been added.
- Do not add extra columns, fields, status badges, SKU, OEM number, category, stock alerts, supplier, or other metadata.
- Keep spacing, typography, borders, controls, and table behavior consistent with the existing design system.

## Data Shape
Each part record must contain only the following fields:

```json
{
  "part_name": "Engine Oil Filter",
  "qnt": 12,
  "manufacturer": "Example Manufacturer",
  "model": "Maruti Swift",
  "purchase_price": 250,
  "sell_price": 350
}
```

## Expected Screens
1. **Parts Catalog List** — page title, search, Add Part action, and the six-column table.
2. **Add/Edit Part** — a simple form containing exactly the six fields listed above.

Follow the supplied Figma design system rather than inventing a new visual style or component library.
