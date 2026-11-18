(function () {
const VM_STORAGE_KEY = "carvolf_vehicle_master_v2";
function vmM(name, body, status, variants) { return { name, body, status: status || "Active", variants: variants || null }; }
function vmV(name, fuelType) { return { name, fuelType, status: "Active" }; }
const VM_SEED = [
  { name: "Maruti Suzuki", country: "India", type: "Mass Market", status: "Active", models: [
    vmM("Alto K10", "Hatchback", "Active", [vmV("Std", "Petrol"), vmV("LXI", "Petrol"), vmV("VXI", "Petrol"), vmV("VXI+", "Petrol")]),
    vmM("S-Presso", "Hatchback", "Active", [vmV("LXI", "Petrol"), vmV("VXI", "Petrol"), vmV("VXI+", "Petrol"), vmV("VXI+ AGS", "Petrol")]),
    vmM("Celerio", "Hatchback", "Active", [vmV("LXI", "Petrol"), vmV("VXI", "Petrol"), vmV("ZXI", "Petrol"), vmV("ZXI AGS", "Petrol"), vmV("VXI CNG", "CNG")]),
    vmM("Wagon R", "Hatchback", "Active", [vmV("LXI", "Petrol"), vmV("VXI", "Petrol"), vmV("VXI+", "Petrol"), vmV("ZXI", "Petrol"), vmV("VXI CNG", "CNG")]),
    vmM("Swift", "Hatchback", "Active", [vmV("LXI", "Petrol"), vmV("VXI", "Petrol"), vmV("ZXI", "Petrol"), vmV("ZXI+", "Petrol")]),
    vmM("Dzire", "Sedan", "Active", [vmV("LXI", "Petrol"), vmV("VXI", "Petrol"), vmV("ZXI", "Petrol"), vmV("ZXI+", "Petrol")]),
    vmM("Baleno", "Hatchback", "Active", [vmV("Sigma", "Petrol"), vmV("Delta", "Petrol"), vmV("Zeta", "Petrol"), vmV("Alpha", "Petrol")]),
    vmM("Fronx", "Crossover", "Active", [vmV("Sigma", "Petrol"), vmV("Delta", "Petrol"), vmV("Zeta", "Petrol"), vmV("Alpha", "Petrol"), vmV("Alpha Turbo", "Petrol")]),
    vmM("Ignis", "Hatchback", "Active", [vmV("Sigma", "Petrol"), vmV("Delta", "Petrol"), vmV("Zeta", "Petrol"), vmV("Alpha", "Petrol")]),
    vmM("Brezza", "SUV", "Active", [vmV("LXI", "Petrol"), vmV("VXI", "Petrol"), vmV("ZXI", "Petrol"), vmV("ZXI+", "Petrol")]),
    vmM("Ertiga", "MUV", "Active", [vmV("LXI", "Petrol"), vmV("VXI", "Petrol"), vmV("ZXI", "Petrol"), vmV("ZXI+", "Petrol"), vmV("VXI CNG", "CNG")]),
    vmM("XL6", "MUV", "Active", [vmV("Zeta", "Petrol"), vmV("Alpha", "Petrol"), vmV("Alpha+", "Petrol")]),
    vmM("Grand Vitara", "SUV", "Active", [vmV("Sigma", "Petrol"), vmV("Delta", "Petrol"), vmV("Zeta+", "Hybrid"), vmV("Alpha", "Hybrid"), vmV("Alpha+", "Hybrid")]),
    vmM("Jimny", "SUV", "Active", [vmV("Zeta", "Petrol"), vmV("Alpha", "Petrol")]),
    vmM("Invicto", "MUV", "Active", [vmV("Zeta+", "Hybrid"), vmV("Alpha+", "Hybrid")]),
    vmM("e Vitara", "SUV", "Upcoming", [vmV("Standard Range", "Electric"), vmV("Long Range", "Electric")]) ] },
  { name: "Hyundai", country: "South Korea", type: "Mass Market", status: "Active", models: [
    vmM("Grand i10 Nios", "Hatchback", "Active", [vmV("Era", "Petrol"), vmV("Magna", "Petrol"), vmV("Sportz", "Petrol"), vmV("Asta", "Petrol")]),
    vmM("i20", "Hatchback", "Active", [vmV("Era", "Petrol"), vmV("Magna", "Petrol"), vmV("Sportz", "Petrol"), vmV("Asta", "Petrol")]),
    vmM("i20 N Line", "Hatchback", "Active", [vmV("N6", "Petrol"), vmV("N8", "Petrol")]),
    vmM("Aura", "Sedan", "Active", [vmV("Era", "Petrol"), vmV("Magna", "Petrol"), vmV("Sportz", "Petrol"), vmV("SX", "Petrol"), vmV("SX CNG", "CNG")]),
    vmM("Exter", "SUV", "Active", [vmV("EX", "Petrol"), vmV("S", "Petrol"), vmV("SX", "Petrol"), vmV("SX(O)", "Petrol"), vmV("SX CNG", "CNG")]),
    vmM("Venue", "SUV", "Active", [vmV("E", "Petrol"), vmV("S", "Petrol"), vmV("SX", "Petrol"), vmV("SX(O)", "Petrol")]),
    vmM("Venue N Line", "SUV", "Active", [vmV("N6", "Petrol"), vmV("N8", "Petrol")]),
    vmM("Creta", "SUV", "Active", [vmV("E", "Petrol"), vmV("EX", "Petrol"), vmV("S", "Petrol"), vmV("SX", "Petrol"), vmV("SX(O)", "Diesel")]),
    vmM("Creta N Line", "SUV", "Active", [vmV("N8", "Petrol"), vmV("N10", "Petrol")]),
    vmM("Creta Electric", "SUV", "Active", [vmV("Executive", "Electric"), vmV("Smart", "Electric"), vmV("Premium", "Electric")]),
    vmM("Alcazar", "SUV", "Active", [vmV("Executive", "Petrol"), vmV("Prestige", "Diesel"), vmV("Platinum", "Diesel"), vmV("Signature", "Diesel")]),
    vmM("Verna", "Sedan", "Active", [vmV("EX", "Petrol"), vmV("S", "Petrol"), vmV("SX", "Petrol"), vmV("SX(O)", "Petrol")]),
    vmM("Ioniq 5", "SUV", "Active", [vmV("Standard Range", "Electric"), vmV("Long Range", "Electric")]) ] },
  { name: "Tata Motors", country: "India", type: "Mass Market", status: "Active", models: [
    vmM("Tiago", "Hatchback", "Active", [vmV("XE", "Petrol"), vmV("XM", "Petrol"), vmV("XT", "Petrol"), vmV("XZ+", "Petrol"), vmV("XT CNG", "CNG")]),
    vmM("Tiago NRG", "Crossover", "Active", [vmV("XT", "Petrol"), vmV("XZ+", "Petrol")]),
    vmM("Tigor", "Sedan", "Active", [vmV("XE", "Petrol"), vmV("XM", "Petrol"), vmV("XZ", "Petrol"), vmV("XZ+", "Petrol")]),
    vmM("Altroz", "Hatchback", "Active", [vmV("XE", "Petrol"), vmV("XM", "Petrol"), vmV("XT", "Petrol"), vmV("XZ+", "Petrol"), vmV("XZ+ Diesel", "Diesel")]),
    vmM("Punch", "SUV", "Active", [vmV("Pure", "Petrol"), vmV("Adventure", "Petrol"), vmV("Accomplished", "Petrol"), vmV("Creative", "Petrol")]),
    vmM("Nexon", "SUV", "Active", [vmV("Smart", "Petrol"), vmV("Pure", "Petrol"), vmV("Creative", "Petrol"), vmV("Fearless", "Diesel")]),
    vmM("Curvv", "Crossover", "Active", [vmV("Creative", "Petrol"), vmV("Accomplished", "Petrol"), vmV("Fearless", "Diesel")]),
    vmM("Harrier", "SUV", "Active", [vmV("Smart", "Diesel"), vmV("Pure", "Diesel"), vmV("Adventure", "Diesel"), vmV("Fearless", "Diesel")]),
    vmM("Safari", "SUV", "Active", [vmV("Smart", "Diesel"), vmV("Pure", "Diesel"), vmV("Adventure", "Diesel"), vmV("Fearless", "Diesel")]),
    vmM("Tiago EV", "Hatchback", "Active", [vmV("XE", "Electric"), vmV("XT", "Electric"), vmV("XZ+", "Electric")]),
    vmM("Tigor EV", "Sedan", "Active", [vmV("XE", "Electric"), vmV("XZ+", "Electric")]),
    vmM("Punch EV", "SUV", "Active", [vmV("Smart", "Electric"), vmV("Empowered", "Electric")]),
    vmM("Nexon EV", "SUV", "Active", [vmV("Creative", "Electric"), vmV("Empowered", "Electric")]),
    vmM("Curvv EV", "Crossover", "Active", [vmV("Creative", "Electric"), vmV("Empowered", "Electric")]),
    vmM("Harrier EV", "SUV", "Active", [vmV("Adventure", "Electric"), vmV("Fearless", "Electric")]),
    vmM("Sierra", "SUV", "Upcoming", [vmV("Base", "Petrol"), vmV("Top", "Petrol")]) ] },
  { name: "Mahindra", country: "India", type: "Mass Market", status: "Active", models: [
    vmM("Bolero", "SUV", "Active", [vmV("B4", "Diesel"), vmV("B6", "Diesel")]),
    vmM("Bolero Neo", "SUV", "Active", [vmV("N4", "Diesel"), vmV("N8", "Diesel"), vmV("N10", "Diesel")]),
    vmM("Scorpio", "SUV", "Active", [vmV("S3", "Diesel"), vmV("S5", "Diesel"), vmV("S7", "Diesel")]),
    vmM("Scorpio N", "SUV", "Active", [vmV("Z2", "Diesel"), vmV("Z4", "Diesel"), vmV("Z6", "Diesel"), vmV("Z8", "Diesel")]),
    vmM("Thar", "SUV", "Active", [vmV("AX(O)", "Petrol"), vmV("LX", "Diesel")]),
    vmM("Thar Roxx", "SUV", "Active", [vmV("MX3", "Petrol"), vmV("AX5", "Diesel"), vmV("AX7", "Diesel"), vmV("AX7L", "Diesel")]),
    vmM("XUV 3XO", "SUV", "Active", [vmV("MX1", "Petrol"), vmV("MX2", "Petrol"), vmV("AX5", "Petrol"), vmV("AX7", "Diesel")]),
    vmM("XUV700", "SUV", "Active", [vmV("MX", "Petrol"), vmV("AX3", "Petrol"), vmV("AX5", "Diesel"), vmV("AX7", "Diesel")]),
    vmM("XUV400", "SUV", "Active", [vmV("EC", "Electric"), vmV("EL", "Electric")]),
    vmM("BE 6", "SUV", "Active", [vmV("Pack One", "Electric"), vmV("Pack Two", "Electric"), vmV("Pack Three", "Electric")]),
    vmM("XEV 9e", "SUV", "Active", [vmV("Pack One", "Electric"), vmV("Pack Two", "Electric"), vmV("Pack Three", "Electric")]) ] },
  { name: "Toyota", country: "Japan", type: "Mass Market", status: "Active", models: [
    vmM("Glanza", "Hatchback", "Active", [vmV("E", "Petrol"), vmV("S", "Petrol"), vmV("G", "Petrol"), vmV("V", "Petrol")]),
    vmM("Urban Cruiser Taisor", "Crossover", "Active", [vmV("E", "Petrol"), vmV("S", "Petrol"), vmV("G", "Petrol"), vmV("V", "Petrol")]),
    vmM("Rumion", "MUV", "Active", [vmV("E", "Petrol"), vmV("S", "Petrol"), vmV("G", "Petrol"), vmV("V", "Petrol")]),
    vmM("Urban Cruiser Hyryder", "SUV", "Active", [vmV("E", "Petrol"), vmV("S", "Hybrid"), vmV("G", "Hybrid"), vmV("V", "Hybrid")]),
    vmM("Urban Cruiser Ebella", "Sedan", "Active", [vmV("E", "Petrol"), vmV("S", "Petrol"), vmV("G", "Petrol"), vmV("V", "Petrol")]),
    vmM("Innova Crysta", "MUV", "Active", [vmV("GX", "Diesel"), vmV("VX", "Diesel"), vmV("ZX", "Diesel")]),
    vmM("Innova Hycross", "MUV", "Active", [vmV("GX", "Hybrid"), vmV("VX", "Hybrid"), vmV("ZX", "Hybrid"), vmV("ZX(O)", "Hybrid")]),
    vmM("Hilux", "Pickup", "Active", [vmV("Std", "Diesel"), vmV("High", "Diesel")]),
    vmM("Fortuner", "SUV", "Active", [vmV("Std", "Diesel"), vmV("MT", "Diesel"), vmV("AT", "Diesel"), vmV("Legender", "Diesel")]),
    vmM("Fortuner Legender", "SUV", "Active", [vmV("Legender", "Diesel"), vmV("Legender 4x4", "Diesel")]),
    vmM("Camry", "Sedan", "Active", [vmV("Hybrid", "Hybrid")]),
    vmM("Vellfire", "Van", "Active", [vmV("Executive Lounge", "Hybrid")]),
    vmM("Land Cruiser 300", "SUV", "Active", [vmV("VX", "Diesel"), vmV("ZX", "Diesel")]) ] },
  { name: "Kia", country: "South Korea", type: "Mass Market", status: "Active", models: [
    vmM("Sonet", "SUV", "Active", [vmV("HTE", "Petrol"), vmV("HTK", "Petrol"), vmV("HTX", "Petrol"), vmV("GTX+", "Petrol")]),
    vmM("Seltos", "SUV", "Active", [vmV("HTE", "Petrol"), vmV("HTK", "Petrol"), vmV("HTX", "Petrol"), vmV("GTX+", "Diesel")]),
    vmM("Carens", "MUV", "Active", [vmV("Premium", "Petrol"), vmV("Prestige", "Petrol"), vmV("Luxury", "Diesel")]),
    vmM("Carens Clavis", "MUV", "Active", [vmV("HTE", "Petrol"), vmV("HTK", "Petrol"), vmV("HTX", "Diesel")]),
    vmM("Carens Clavis EV", "MUV", "Active", [vmV("Standard", "Electric"), vmV("Long Range", "Electric")]),
    vmM("Syros", "SUV", "Active", [vmV("HTE", "Petrol"), vmV("HTK", "Petrol"), vmV("HTX", "Petrol"), vmV("HTX+", "Diesel")]),
    vmM("Syros EV", "SUV", "Active", [vmV("Standard", "Electric"), vmV("Long Range", "Electric")]),
    vmM("EV6", "SUV", "Active", [vmV("GT Line", "Electric")]),
    vmM("EV9", "SUV", "Active", [vmV("GT Line", "Electric")]),
    vmM("Sorento", "SUV", "Active", [vmV("HTX+", "Diesel")]) ] },
  { name: "Honda", country: "Japan", type: "Mass Market", status: "Active", models: [
    vmM("Amaze", "Sedan", "Active", [vmV("E", "Petrol"), vmV("S", "Petrol"), vmV("V", "Petrol"), vmV("VX", "Petrol")]),
    vmM("Amaze 2nd Gen", "Sedan", "Active", [vmV("SV", "Petrol"), vmV("V", "Petrol"), vmV("VX", "Petrol"), vmV("ZX", "Petrol")]),
    vmM("City", "Sedan", "Active", [vmV("SV", "Petrol"), vmV("V", "Petrol"), vmV("VX", "Petrol"), vmV("ZX", "Petrol")]),
    vmM("Elevate", "SUV", "Active", [vmV("SV", "Petrol"), vmV("V", "Petrol"), vmV("VX", "Petrol"), vmV("ZX", "Petrol")]),
    vmM("ZR-V", "SUV", "Active", [vmV("VX", "Petrol"), vmV("ZX", "Petrol")]) ] },
  { name: "Renault", country: "France", type: "Mass Market", status: "Active", models: [
    vmM("Kwid", "Hatchback", "Active", [vmV("RXE", "Petrol"), vmV("RXL", "Petrol"), vmV("RXT", "Petrol"), vmV("Climber", "Petrol")]),
    vmM("Kiger", "SUV", "Active", [vmV("RXE", "Petrol"), vmV("RXL", "Petrol"), vmV("RXT", "Petrol"), vmV("RXZ", "Petrol")]),
    vmM("Triber", "MUV", "Active", [vmV("RXE", "Petrol"), vmV("RXL", "Petrol"), vmV("RXT", "Petrol"), vmV("RXZ", "Petrol")]),
    vmM("Duster", "SUV", "Upcoming", [vmV("RXE", "Petrol"), vmV("RXZ", "Petrol")]) ] },
  { name: "Nissan", country: "Japan", type: "Mass Market", status: "Active", models: [
    vmM("Magnite", "SUV", "Active", [vmV("XE", "Petrol"), vmV("XL", "Petrol"), vmV("XV", "Petrol"), vmV("XV Premium", "Petrol")]),
    vmM("Gravite", "SUV", "Upcoming", [vmV("XE", "Petrol"), vmV("XV", "Petrol")]),
    vmM("Tekton", "Pickup", "Upcoming", [vmV("Std", "Diesel"), vmV("High", "Diesel")]),
    vmM("X-Trail", "SUV", "Active", [vmV("Premium", "Petrol"), vmV("Platinum", "Petrol")]) ] },
  { name: "Volkswagen", country: "Germany", type: "Mass Market", status: "Active", models: [
    vmM("Taigun", "SUV", "Active", [vmV("Comfortline", "Petrol"), vmV("Highline", "Petrol"), vmV("GT", "Petrol"), vmV("GT Plus", "Petrol")]),
    vmM("Virtus", "Sedan", "Active", [vmV("Comfortline", "Petrol"), vmV("Highline", "Petrol"), vmV("GT", "Petrol"), vmV("GT Plus", "Petrol")]),
    vmM("Tiguan R-Line", "SUV", "Active", [vmV("R-Line", "Petrol")]),
    vmM("Tayron", "SUV", "Upcoming", [vmV("Elegance", "Petrol")]),
    vmM("Golf GTI", "Hatchback", "Active", [vmV("GTI", "Petrol")]) ] },
  { name: "Skoda", country: "Czech Republic", type: "Mass Market", status: "Active", models: [
    vmM("Kylaq", "SUV", "Active", [vmV("Classic", "Petrol"), vmV("Signature", "Petrol"), vmV("Signature+", "Petrol"), vmV("Prestige", "Petrol")]),
    vmM("Kushaq", "SUV", "Active", [vmV("Classic", "Petrol"), vmV("Signature", "Petrol"), vmV("Signature+", "Petrol"), vmV("Prestige", "Petrol")]),
    vmM("Slavia", "Sedan", "Active", [vmV("Classic", "Petrol"), vmV("Signature", "Petrol"), vmV("Signature+", "Petrol"), vmV("Prestige", "Petrol")]),
    vmM("Kodiaq", "SUV", "Active", [vmV("Sportline", "Petrol"), vmV("Laurin & Klement", "Petrol")]) ] },
  { name: "JSW MG Motor", country: "UK / China", type: "Mass Market", status: "Active", models: [
    vmM("Comet EV", "Hatchback", "Active", [vmV("Pace", "Electric"), vmV("Play", "Electric"), vmV("Plush", "Electric")]),
    vmM("Windsor EV", "Crossover", "Active", [vmV("Excite", "Electric"), vmV("Exclusive", "Electric"), vmV("Essence", "Electric")]),
    vmM("Windsor EV Pro", "Crossover", "Active", [vmV("Exclusive Pro", "Electric"), vmV("Essence Pro", "Electric")]),
    vmM("ZS EV", "SUV", "Active", [vmV("Excite", "Electric"), vmV("Exclusive", "Electric")]),
    vmM("Astor", "SUV", "Active", [vmV("Style", "Petrol"), vmV("Super", "Petrol"), vmV("Smart", "Petrol"), vmV("Sharp", "Petrol")]),
    vmM("Hector", "SUV", "Active", [vmV("Style", "Petrol"), vmV("Super", "Petrol"), vmV("Smart", "Diesel"), vmV("Sharp", "Diesel")]),
    vmM("Hector Tomahawk EV", "SUV", "Upcoming", [vmV("Exclusive", "Electric")]),
    vmM("Hector Tomahawk PHEV", "SUV", "Upcoming", [vmV("Sharp", "Hybrid")]),
    vmM("Majestor", "SUV", "Active", [vmV("Sharp", "Diesel")]) ] },
  { name: "Citroën", country: "France", type: "Mass Market", status: "Active", models: [
    vmM("C3", "Hatchback", "Active", [vmV("Live", "Petrol"), vmV("Feel", "Petrol"), vmV("Shine", "Petrol")]),
    vmM("C3 Aircross", "SUV", "Active", [vmV("You", "Petrol"), vmV("Plus", "Petrol"), vmV("Max", "Petrol")]),
    vmM("Basalt", "Crossover", "Active", [vmV("Plus", "Petrol"), vmV("Max", "Petrol")]),
    vmM("eC3", "Hatchback", "Active", [vmV("Live", "Electric"), vmV("Feel", "Electric"), vmV("Shine", "Electric")]),
    vmM("C5 Aircross", "SUV", "Active", [vmV("Shine", "Petrol"), vmV("Shine Pack", "Petrol")]) ] },
  { name: "Jeep", country: "USA", type: "Mass Market", status: "Active", models: [
    vmM("Compass", "SUV", "Active", [vmV("Sport", "Diesel"), vmV("Longitude", "Diesel"), vmV("Limited", "Diesel"), vmV("Trailhawk", "Diesel")]),
    vmM("Meridian", "SUV", "Active", [vmV("Longitude", "Diesel"), vmV("Limited", "Diesel"), vmV("Limited (O)", "Diesel")]),
    vmM("Wrangler", "SUV", "Active", [vmV("Unlimited", "Petrol"), vmV("Rubicon", "Petrol")]),
    vmM("Grand Cherokee", "SUV", "Active", [vmV("Limited", "Petrol"), vmV("Summit", "Petrol")]) ] },
  { name: "BYD", country: "China", type: "EV", status: "Active", models: [
    vmM("Atto 3", "SUV", "Active", [vmV("Dynamic", "Electric"), vmV("Premium", "Electric")]),
    vmM("Seal", "Sedan", "Active", [vmV("Dynamic", "Electric"), vmV("Premium", "Electric"), vmV("Performance", "Electric")]),
    vmM("eMAX 7", "MUV", "Active", [vmV("Premium 6-Seater", "Electric"), vmV("Superior 7-Seater", "Electric")]),
    vmM("Sealion 7", "SUV", "Active", [vmV("Premium", "Electric"), vmV("Performance", "Electric")]),
    vmM("Dolphin", "Hatchback", "Active", [vmV("Dynamic", "Electric"), vmV("Premium", "Electric")]) ] },
  { name: "Isuzu", country: "Japan", type: "Mass Market", status: "Active", models: [
    vmM("D-Max", "Pickup", "Active", [vmV("Std", "Diesel"), vmV("High", "Diesel")]),
    vmM("Hi-Lander", "Pickup", "Active", [vmV("Std", "Diesel")]),
    vmM("V-Cross", "Pickup", "Active", [vmV("Z", "Diesel"), vmV("Z Prestige", "Diesel")]),
    vmM("MU-X", "SUV", "Active", [vmV("4x2", "Diesel"), vmV("4x4", "Diesel")]) ] },
  { name: "Force Motors", country: "India", type: "Mass Market", status: "Active", models: [
    vmM("Gurkha", "SUV", "Active", [vmV("Std", "Diesel"), vmV("Xplorer", "Diesel")]),
    vmM("Gurkha 5-Door", "SUV", "Active", [vmV("Xplorer", "Diesel")]),
    vmM("Trax Cruiser", "Van", "Active", [vmV("Std", "Diesel")]) ] },
  { name: "Mercedes-Benz", country: "Germany", type: "Luxury", status: "Active", models: [
    vmM("A-Class Hatchback", "Hatchback"), vmM("C-Class", "Sedan"), vmM("E-Class", "Sedan"), vmM("S-Class", "Sedan"), vmM("EQA", "SUV"),
    vmM("EQB", "SUV"), vmM("EQE", "Sedan"), vmM("EQS", "Sedan"), vmM("GLA", "SUV"), vmM("GLB", "SUV"), vmM("GLC", "SUV"), vmM("GLE", "SUV"),
    vmM("GLS", "Luxury SUV"), vmM("G-Class", "Luxury SUV"), vmM("GLC Coupé", "Coupe"), vmM("GLE Coupé", "Coupe"), vmM("CLE Coupé", "Coupe"),
    vmM("CLE Cabriolet", "Convertible"), vmM("Mercedes-AMG GT Coupé", "Coupe"), vmM("Mercedes-Maybach GLS", "Luxury SUV"), vmM("Mercedes-Maybach SL", "Convertible") ] },
  { name: "BMW", country: "Germany", type: "Luxury", status: "Active", models: [
    vmM("2 Series Gran Coupé", "Coupe"), vmM("3 Series", "Sedan"), vmM("5 Series", "Sedan"), vmM("7 Series", "Sedan"), vmM("X1", "SUV"),
    vmM("X1 LWB", "SUV"), vmM("X3", "SUV"), vmM("X5", "SUV"), vmM("X6", "SUV"), vmM("X7", "Luxury SUV"), vmM("i4", "Sedan"), vmM("i5", "Sedan"),
    vmM("i7", "Sedan"), vmM("iX", "SUV"), vmM("iX1 LWB", "SUV"), vmM("Z4", "Convertible"), vmM("M2", "Coupe"), vmM("M3", "Sedan"),
    vmM("M4", "Coupe"), vmM("M5", "Sedan"), vmM("XM", "Luxury SUV") ] },
  { name: "Audi", country: "Germany", type: "Luxury", status: "Active", models: [
    vmM("A4", "Sedan"), vmM("A6", "Sedan"), vmM("Q3", "SUV"), vmM("Q3 Sportback", "SUV"), vmM("Q5", "SUV"), vmM("Q7", "SUV"), vmM("Q8", "SUV"),
    vmM("SQ8", "SUV"), vmM("RS Q8", "SUV") ] },
  { name: "Volvo Cars", country: "Sweden", type: "Luxury", status: "Active", models: [
    vmM("EX30", "SUV"), vmM("XC40", "SUV"), vmM("XC40 Recharge", "SUV"), vmM("XC60", "SUV"), vmM("XC90", "Luxury SUV"),
    vmM("C40 Recharge", "SUV"), vmM("EC40", "SUV"), vmM("EX40", "SUV"), vmM("EM90", "Van") ] },
  { name: "Lexus", country: "Japan", type: "Luxury", status: "Active", models: [
    vmM("ES", "Sedan"), vmM("ES 500e", "Sedan"), vmM("NX", "SUV"), vmM("RX", "SUV"), vmM("LX", "Luxury SUV"), vmM("LM", "Van") ] },
  { name: "Jaguar", country: "UK", type: "Luxury", status: "Active", models: [
    vmM("F-PACE", "SUV"), vmM("I-PACE", "SUV") ] },
  { name: "Land Rover", country: "UK", type: "Luxury", status: "Active", models: [
    vmM("Range Rover", "Luxury SUV"), vmM("Range Rover Sport", "Luxury SUV"), vmM("Range Rover Velar", "SUV"), vmM("Range Rover Evoque", "SUV"),
    vmM("Defender 90", "SUV"), vmM("Defender 110", "SUV"), vmM("Defender 130", "SUV"), vmM("Discovery", "SUV"), vmM("Discovery Sport", "SUV") ] },
  { name: "MINI", country: "UK", type: "Premium", status: "Active", models: [
    vmM("Cooper", "Hatchback"), vmM("Countryman", "SUV"), vmM("Aceman", "Crossover"), vmM("Convertible", "Convertible") ] },
  { name: "Porsche", country: "Germany", type: "Performance", status: "Active", models: [
    vmM("911", "Sports Car"), vmM("Taycan", "Sedan"), vmM("Panamera", "Sedan"), vmM("Macan", "SUV"), vmM("Macan Electric", "SUV"),
    vmM("Cayenne", "SUV"), vmM("Cayenne Electric", "SUV") ] },
  { name: "Ferrari", country: "Italy", type: "Performance", status: "Active", models: [
    vmM("296 GTB", "Sports Car"), vmM("296 GTS", "Convertible"), vmM("Roma", "Coupe"), vmM("Roma Spider", "Convertible"),
    vmM("Purosangue", "Luxury SUV"), vmM("SF90 Stradale", "Sports Car"), vmM("SF90 Spider", "Convertible"), vmM("12Cilindri", "Coupe"), vmM("12Cilindri Spider", "Convertible") ] },
  { name: "Lamborghini", country: "Italy", type: "Performance", status: "Active", models: [
    vmM("Revuelto", "Sports Car"), vmM("Temerario", "Sports Car"), vmM("Urus", "Luxury SUV"), vmM("Urus SE", "Luxury SUV") ] },
  { name: "Aston Martin", country: "UK", type: "Performance", status: "Active", models: [
    vmM("Vantage", "Sports Car"), vmM("DB12", "Coupe"), vmM("Vanquish", "Coupe"), vmM("DBX", "Luxury SUV") ] },
  { name: "Bentley", country: "UK", type: "Luxury", status: "Active", models: [
    vmM("Continental GT", "Coupe"), vmM("Continental GTC", "Convertible"), vmM("Flying Spur", "Sedan"), vmM("Bentayga", "Luxury SUV") ] },
  { name: "Rolls-Royce", country: "UK", type: "Luxury", status: "Active", models: [
    vmM("Phantom", "Sedan"), vmM("Ghost", "Sedan"), vmM("Cullinan", "Luxury SUV"), vmM("Spectre", "Coupe"), vmM("Phantom Extended", "Sedan") ] },
  { name: "Maserati", country: "Italy", type: "Luxury", status: "Active", models: [
    vmM("Grecale", "SUV"), vmM("GranTurismo", "Coupe"), vmM("GranCabrio", "Convertible"), vmM("MC20", "Sports Car"), vmM("MC20 Cielo", "Convertible"), vmM("Levante", "SUV") ] },
  { name: "McLaren", country: "UK", type: "Performance", status: "Active", models: [
    vmM("Artura", "Sports Car"), vmM("750S", "Sports Car"), vmM("750S Spider", "Convertible"), vmM("GTS", "Sports Car") ] },
  { name: "Tesla", country: "USA", type: "EV", status: "Active", models: [
    vmM("Model Y", "SUV"), vmM("Model Y L", "SUV") ] },
  { name: "VinFast", country: "Vietnam", type: "EV", status: "Active", models: [
    vmM("VF 6", "SUV"), vmM("VF 7", "SUV") ] },
  { name: "Leapmotor", country: "China", type: "EV", status: "Active", models: [
    vmM("T03", "Hatchback", "Upcoming"), vmM("C10", "SUV", "Upcoming") ] }
];
function vmSlug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""); }
function vmDefaultVariants(mo, brandType) {
  const fuel = brandType === "EV" ? "Electric" : ["SUV", "MUV", "Luxury SUV", "Van", "Pickup"].includes(mo.body) ? "Diesel" : "Petrol";
  return [vmV("Base", fuel), vmV("Top", fuel)];
}
function vmWithIds(list) {
  return list.map(b => ({
    id: vmSlug(b.name), ...b,
    models: b.models.map(mo => ({ id: vmSlug(b.name) + "--" + vmSlug(mo.name), ...mo, variants: (mo.variants && mo.variants.length ? mo.variants : vmDefaultVariants(mo, b.type)).map((v, i) => ({ id: vmSlug(b.name) + "--" + vmSlug(mo.name) + "--" + vmSlug(v.name) + "-" + i, ...v })) }))
  }));
}
function get() { try { const raw = localStorage.getItem(VM_STORAGE_KEY); if (raw) return JSON.parse(raw); } catch (e) {} return vmWithIds(VM_SEED); }
function match(text) {
  const t = (text || "").toLowerCase(); if (!t) return null;
  let best = null;
  get().forEach(b => (b.models || []).forEach(m => { const n = String(m.name ?? "").toLowerCase(); if (t.includes(n) && (!best || n.length > best.model.length)) best = { manufacturer: b.name, model: m.name }; }));
  return best;
}
window.cvVehicleMaster = { get, match };
})();
