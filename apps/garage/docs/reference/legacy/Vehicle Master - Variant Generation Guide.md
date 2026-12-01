# Vehicle Master — Variant Generation Guide

Reference for adding Variants (trim + fuel) under each Model in Vehicle Master. This is a generation TEMPLATE, not verified factory spec sheets — use it as a starting structure, then edit trim names/fuel options to match real published variants before treating as authoritative.

## Naming convention

`<Trim Tier> <Fuel/Powertrain> <Transmission>` — e.g. `VXI Petrol MT`, `ZXI+ Petrol AT`, `Long Range RWD` (EV).

Generic trim tiers to adapt per model: **Base, Mid, High, Top** (rename to the brand's real trim words: LXI/VXI/ZXI, Smart/Style/Titanium, S/SE/SEL, etc).

Fuel type defaults by category:
- EV manufacturers/models → `Electric` only (add range/battery variants: e.g. Standard Range, Long Range)
- Everything else → `Petrol` (+ `Diesel` for SUV/MUV/Pickup, `CNG` for hatchback/sedan mass-market)

---

## Maruti Suzuki (India — Mass Market)

- **Alto K10** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **S-Presso** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Celerio** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Wagon R** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Swift** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Dzire** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Baleno** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Fronx** (Crossover) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Ignis** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Brezza** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Ertiga** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XL6** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Grand Vitara** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Jimny** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Invicto** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **e Vitara** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Hyundai (South Korea — Mass Market)

- **Grand i10 Nios** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **i20** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **i20 N Line** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Aura** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Exter** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Venue** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Venue N Line** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Creta** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Creta N Line** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Creta Electric** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Alcazar** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Verna** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Ioniq 5** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Tata Motors (India — Mass Market)

- **Tiago** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Tiago NRG** (Crossover) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Tigor** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Altroz** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Punch** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Nexon** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Curvv** (Crossover) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Harrier** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Safari** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Tiago EV** (Hatchback) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Tigor EV** (Sedan) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Punch EV** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Nexon EV** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Curvv EV** (Crossover) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Harrier EV** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Sierra** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Mahindra (India — Mass Market)

- **Bolero** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Bolero Neo** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Scorpio** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Scorpio N** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Thar** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Thar Roxx** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XUV 3XO** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XUV700** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XUV400** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **BE 6** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XEV 9e** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric

## Toyota (Japan — Mass Market)

- **Glanza** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Urban Cruiser Taisor** (Crossover) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Rumion** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Urban Cruiser Hyryder** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Urban Cruiser Ebella** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Innova Crysta** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Innova Hycross** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Hilux** (Pickup) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Fortuner** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Fortuner Legender** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Camry** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Vellfire** (Van) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Land Cruiser 300** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Kia (South Korea — Mass Market)

- **Sonet** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Seltos** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Carens** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Carens Clavis** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Carens Clavis EV** (MUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Syros** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Syros EV** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **EV6** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **EV9** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Sorento** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Honda (Japan — Mass Market)

- **Amaze** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Amaze 2nd Gen** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **City** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Elevate** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **ZR-V** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Renault (France — Mass Market)

- **Kwid** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Kiger** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Triber** (MUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Duster** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Nissan (Japan — Mass Market)

- **Magnite** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Gravite** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Tekton** (Pickup) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **X-Trail** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Volkswagen (Germany — Mass Market)

- **Taigun** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Virtus** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Tiguan R-Line** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Tayron** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Golf GTI** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG

## Skoda (Czech Republic — Mass Market)

- **Kylaq** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Kushaq** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Slavia** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Kodiaq** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## JSW MG Motor (UK / China — Mass Market)

- **Comet EV** (Hatchback) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Windsor EV** (Crossover) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Windsor EV Pro** (Crossover) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **ZS EV** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Astor** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Hector** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Hector Tomahawk EV** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Hector Tomahawk PHEV** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Majestor** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Citroën (France — Mass Market)

- **C3** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **C3 Aircross** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Basalt** (Crossover) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **eC3** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **C5 Aircross** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Jeep (USA — Mass Market)

- **Compass** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Meridian** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Wrangler** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Grand Cherokee** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## BYD (China — EV)

- **Atto 3** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Seal** (Sedan) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **eMAX 7** (MUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Sealion 7** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Dolphin** (Hatchback) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric

## Isuzu (Japan — Mass Market)

- **D-Max** (Pickup) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Hi-Lander** (Pickup) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **V-Cross** (Pickup) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **MU-X** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Force Motors (India — Mass Market)

- **Gurkha** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Gurkha 5-Door** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Trax Cruiser** (Van) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Mercedes-Benz (Germany — Luxury)

- **A-Class Hatchback** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **C-Class** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **E-Class** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **S-Class** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **EQA** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **EQB** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **EQE** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **EQS** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **GLA** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **GLB** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **GLC** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **GLE** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **GLS** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **G-Class** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **GLC Coupé** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **GLE Coupé** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **CLE Coupé** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **CLE Cabriolet** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Mercedes-AMG GT Coupé** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Mercedes-Maybach GLS** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Mercedes-Maybach SL** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol

## BMW (Germany — Luxury)

- **2 Series Gran Coupé** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **3 Series** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **5 Series** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **7 Series** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **X1** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **X1 LWB** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **X3** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **X5** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **X6** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **X7** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **i4** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **i5** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **i7** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **iX** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **iX1 LWB** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Z4** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **M2** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **M3** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **M4** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **M5** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **XM** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Audi (Germany — Luxury)

- **A4** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **A6** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Q3** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Q3 Sportback** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Q5** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Q7** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Q8** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **SQ8** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **RS Q8** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Volvo Cars (Sweden — Luxury)

- **EX30** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XC40** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XC40 Recharge** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XC60** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **XC90** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **C40 Recharge** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **EC40** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **EX40** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **EM90** (Van) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Lexus (Japan — Luxury)

- **ES** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **ES 500e** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **NX** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **RX** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **LX** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **LM** (Van) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Jaguar (UK — Luxury)

- **F-PACE** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **I-PACE** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Land Rover (UK — Luxury)

- **Range Rover** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Range Rover Sport** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Range Rover Velar** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Range Rover Evoque** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Defender 90** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Defender 110** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Defender 130** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Discovery** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Discovery Sport** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## MINI (UK — Premium)

- **Cooper** (Hatchback) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Countryman** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Aceman** (Crossover) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Convertible** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol

## Porsche (Germany — Performance)

- **911** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Taycan** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Panamera** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Macan** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Macan Electric** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Cayenne** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Cayenne Electric** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric

## Ferrari (Italy — Performance)

- **296 GTB** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **296 GTS** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Roma** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Roma Spider** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Purosangue** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **SF90 Stradale** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **SF90 Spider** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **12Cilindri** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **12Cilindri Spider** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol

## Lamborghini (Italy — Performance)

- **Revuelto** (Sports Car) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Temerario** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Urus** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Urus SE** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Aston Martin (UK — Performance)

- **Vantage** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **DB12** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Vanquish** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **DBX** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Bentley (UK — Luxury)

- **Continental GT** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Continental GTC** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Flying Spur** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Bentayga** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel

## Rolls-Royce (UK — Luxury)

- **Phantom** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Ghost** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG
- **Cullinan** (Luxury SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **Spectre** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Phantom Extended** (Sedan) — fuel: Petrol, CNG — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base CNG, Mid CNG, Top CNG

## Maserati (Italy — Luxury)

- **Grecale** (SUV) — fuel: Petrol, Diesel — suggested variants: Base Petrol, Mid Petrol, Top Petrol; Base Diesel, Mid Diesel, Top Diesel
- **GranTurismo** (Coupe) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **GranCabrio** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **MC20** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **MC20 Cielo** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **Levante** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric

## McLaren (UK — Performance)

- **Artura** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **750S** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **750S Spider** (Convertible) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol
- **GTS** (Sports Car) — fuel: Petrol — suggested variants: Base Petrol, Mid Petrol, High Petrol, Top Petrol

## Tesla (USA — EV)

- **Model Y** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **Model Y L** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric

## VinFast (Vietnam — EV)

- **VF 6** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **VF 7** (SUV) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric

## Leapmotor (China — EV)

- **T03** (Hatchback, Upcoming) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric
- **C10** (SUV, Upcoming) — fuel: Electric — suggested variants: Base Electric, Mid Electric, High Electric, Top Electric

---

Totals in current seed: 36 manufacturers, 261 models.
