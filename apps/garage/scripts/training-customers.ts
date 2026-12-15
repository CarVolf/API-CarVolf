/**
 * Training data: 30 customers, each with one vehicle, for a garage used to train staff.
 * No visits, bills or stock: trainees create those themselves. Every record is tagged
 * "Training" and noted as such, so it can be found (Customers → filter by tag) and removed.
 *
 * Usage (from apps/garage):
 *   tsx --conditions=react-server scripts/training-customers.ts --garage CVG001
 * A DATABASE_URL that isn't localhost also needs --confirm-production.
 *
 * Runs once per garage: the garage_setting row `training_customers_loaded` marks it. All 30
 * customers and vehicles go in one transaction, so a failure leaves nothing behind. Records are
 * attributed to the garage's Garage Admin, take the garage's own customer numbers, and are
 * written to the activity log like any other customer.
 *
 * Phone numbers are made up and emails use example.com (reserved, never delivered). Phones may
 * still belong to real people somewhere, so don't send real WhatsApp or SMS to them in training.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

const MARKER = "training_customers_loaded";
const TAG = "Training";

type Spec = {
  name: string;
  phone: string;
  type: "individual" | "business" | "fleet";
  email?: string;
  address: string;
  area: string;
  pincode: string;
  channel: "whatsapp" | "phone" | "email" | "sms";
  tags?: string[];
  contact?: string;
  vehicle: {
    reg: string;
    make: string;
    model: string;
    variant: string;
    year: number;
    fuel: "petrol" | "diesel" | "cng";
    colour: string;
    insurer?: string;
    insuranceInDays?: number;
    pucInDays?: number;
    nextServiceInDays?: number;
    odometer?: number;
  };
};

const CUSTOMERS: Spec[] = [
  { name: "Ramesh Agarwal", phone: "9829301401", type: "individual", email: "ramesh.agarwal@example.com", address: "A-21, Tilak Marg", area: "C-Scheme", pincode: "302005", channel: "whatsapp", tags: ["Regular"], vehicle: { reg: "RJ-14-CA-1401", make: "Maruti Suzuki", model: "Swift", variant: "VXI", year: 2021, fuel: "petrol", colour: "Pearl Arctic White", insurer: "ICICI Lombard", insuranceInDays: 120, pucInDays: 45, odometer: 38250 } },
  { name: "Priya Sharma", phone: "9414301402", type: "individual", address: "112, Sector 9", area: "Malviya Nagar", pincode: "302017", channel: "whatsapp", vehicle: { reg: "RJ-14-CB-1402", make: "Hyundai", model: "i20", variant: "Asta", year: 2022, fuel: "petrol", colour: "Fiery Red", insurer: "HDFC ERGO", insuranceInDays: 18, pucInDays: 70, odometer: 21400 } },
  { name: "Manoj Kumar Meena", phone: "9783301403", type: "individual", address: "45/7, Patel Marg", area: "Mansarovar", pincode: "302020", channel: "phone", vehicle: { reg: "RJ-14-CC-1403", make: "Tata Motors", model: "Nexon", variant: "Creative", year: 2023, fuel: "petrol", colour: "Foliage Green", insurer: "Tata AIG", insuranceInDays: 210, pucInDays: 150, odometer: 12900 } },
  { name: "Sneha Gupta", phone: "9001301404", type: "individual", email: "sneha.gupta@example.com", address: "D-14, Moti Marg", area: "Raja Park", pincode: "302004", channel: "email", vehicle: { reg: "RJ-14-CD-1404", make: "Honda", model: "City", variant: "VX", year: 2020, fuel: "petrol", colour: "Radiant Red", insurer: "Bajaj Allianz", insuranceInDays: -8, pucInDays: 30, odometer: 56300 } },
  { name: "Rahul Saini", phone: "8890301405", type: "individual", address: "Plot 9, Gokul Vatika", area: "Jagatpura", pincode: "302017", channel: "whatsapp", vehicle: { reg: "RJ-14-CE-1405", make: "Maruti Suzuki", model: "Baleno", variant: "Zeta", year: 2022, fuel: "petrol", colour: "Nexa Blue", insurer: "ICICI Lombard", insuranceInDays: 160, pucInDays: -4, odometer: 27800 } },
  { name: "Anita Khandelwal", phone: "9928301406", type: "individual", address: "F-203, Mahima Elanza", area: "Durgapura", pincode: "302018", channel: "whatsapp", tags: ["Regular"], vehicle: { reg: "RJ-14-CF-1406", make: "Hyundai", model: "Creta", variant: "SX", year: 2023, fuel: "diesel", colour: "Titan Grey", insurer: "HDFC ERGO", insuranceInDays: 250, pucInDays: 180, nextServiceInDays: 25, odometer: 18600 } },
  { name: "Suresh Choudhary", phone: "7597301407", type: "individual", address: "33, Shivaji Nagar", area: "Sodala", pincode: "302006", channel: "phone", vehicle: { reg: "RJ-45-CA-1407", make: "Mahindra", model: "Scorpio N", variant: "Z8", year: 2023, fuel: "diesel", colour: "Napoli Black", insurer: "New India Assurance", insuranceInDays: 95, pucInDays: 60, odometer: 34100 } },
  { name: "Kavita Jain", phone: "9460301408", type: "individual", email: "kavita.jain@example.com", address: "88, Haldighati Marg", area: "Pratap Nagar", pincode: "302033", channel: "sms", vehicle: { reg: "RJ-14-CG-1408", make: "Maruti Suzuki", model: "Brezza", variant: "ZXI", year: 2022, fuel: "petrol", colour: "Sizzling Red", insurer: "ICICI Lombard", insuranceInDays: 40, pucInDays: 12, odometer: 30500 } },
  { name: "Deepak Rathore", phone: "9314301409", type: "individual", address: "B-6, Kanti Chandra Road", area: "Bani Park", pincode: "302016", channel: "whatsapp", tags: ["VIP"], vehicle: { reg: "RJ-14-CH-1409", make: "Toyota", model: "Innova Crysta", variant: "VX", year: 2021, fuel: "diesel", colour: "Silver Metallic", insurer: "Tata AIG", insuranceInDays: 7, pucInDays: 90, nextServiceInDays: 10, odometer: 88200 } },
  { name: "Pooja Verma", phone: "6350301410", type: "individual", address: "17, Krishna Colony", area: "Sanganer", pincode: "302029", channel: "whatsapp", vehicle: { reg: "RJ-14-CJ-1410", make: "Tata Motors", model: "Punch", variant: "Adventure", year: 2024, fuel: "petrol", colour: "Tornado Blue", insurer: "Bajaj Allianz", insuranceInDays: 300, pucInDays: 240, odometer: 6400 } },
  { name: "Ajay Kumawat", phone: "8003301411", type: "individual", address: "62, Gurunanakpura", area: "Jhotwara", pincode: "302012", channel: "phone", vehicle: { reg: "RJ-14-CK-1411", make: "Maruti Suzuki", model: "Swift", variant: "LXI", year: 2019, fuel: "petrol", colour: "Silky Silver", insurer: "New India Assurance", insuranceInDays: 55, pucInDays: 20, odometer: 71900 } },
  { name: "Neelam Mathur", phone: "9829301412", type: "individual", email: "neelam.mathur@example.com", address: "14, Gandhi Path", area: "Vaishali Nagar", pincode: "302021", channel: "email", vehicle: { reg: "RJ-14-CL-1412", make: "Kia", model: "Seltos", variant: "HTX", year: 2022, fuel: "petrol", colour: "Gravity Grey", insurer: "HDFC ERGO", insuranceInDays: 180, pucInDays: 100, odometer: 25300 } },
  { name: "Vinod Purohit", phone: "9413301413", type: "individual", address: "Sector 6, Plot 41", area: "Vidyadhar Nagar", pincode: "302039", channel: "whatsapp", vehicle: { reg: "RJ-14-CM-1413", make: "Hyundai", model: "Venue", variant: "SX", year: 2021, fuel: "petrol", colour: "Typhoon Silver", insurer: "ICICI Lombard", insuranceInDays: 130, pucInDays: 75, odometer: 42700 } },
  { name: "Ritu Bansal", phone: "9887301414", type: "individual", address: "C-41, Sector 3", area: "Nirman Nagar", pincode: "302019", channel: "whatsapp", vehicle: { reg: "RJ-14-CN-1414", make: "Honda", model: "Amaze", variant: "VX", year: 2020, fuel: "petrol", colour: "Golden Brown", insurer: "Bajaj Allianz", insuranceInDays: 25, pucInDays: -10, odometer: 49800 } },
  { name: "Gaurav Singh Shekhawat", phone: "7014301415", type: "individual", address: "9, Civil Lines", area: "Civil Lines", pincode: "302006", channel: "phone", tags: ["VIP"], vehicle: { reg: "RJ-14-CP-1415", make: "Mahindra", model: "XUV700", variant: "AX7", year: 2023, fuel: "diesel", colour: "Midnight Black", insurer: "Tata AIG", insuranceInDays: 270, pucInDays: 200, nextServiceInDays: 40, odometer: 22100 } },
  { name: "Sunita Yadav", phone: "9001301416", type: "individual", address: "21, Shyam Nagar", area: "Shyam Nagar", pincode: "302019", channel: "whatsapp", vehicle: { reg: "RJ-14-CQ-1416", make: "Maruti Suzuki", model: "Wagon R", variant: "VXI", year: 2020, fuel: "cng", colour: "Poolside Blue", insurer: "ICICI Lombard", insuranceInDays: 85, pucInDays: 35, odometer: 64300 } },
  { name: "Harish Joshi", phone: "9829301417", type: "individual", address: "A-112, Lal Kothi", area: "Tonk Road", pincode: "302015", channel: "whatsapp", vehicle: { reg: "RJ-14-CR-1417", make: "Tata Motors", model: "Tiago", variant: "XZ", year: 2021, fuel: "petrol", colour: "Flame Red", insurer: "New India Assurance", insuranceInDays: 150, pucInDays: 50, odometer: 33600 } },
  { name: "Meena Kanwar", phone: "9414301418", type: "individual", address: "7, Amer Road", area: "Amer", pincode: "302028", channel: "sms", vehicle: { reg: "RJ-14-CS-1418", make: "Hyundai", model: "Grand i10 Nios", variant: "Sportz", year: 2022, fuel: "petrol", colour: "Aqua Teal", insurer: "HDFC ERGO", insuranceInDays: 60, pucInDays: 15, odometer: 19800 } },
  { name: "Arun Tiwari", phone: "9783301419", type: "individual", email: "arun.tiwari@example.com", address: "B-302, Royal Residency", area: "Ajmer Road", pincode: "302006", channel: "email", vehicle: { reg: "RJ-14-CT-1419", make: "Toyota", model: "Glanza", variant: "G", year: 2023, fuel: "petrol", colour: "Gaming Grey", insurer: "Tata AIG", insuranceInDays: 230, pucInDays: 140, odometer: 14700 } },
  { name: "Lalit Soni", phone: "8890301420", type: "individual", address: "56, Johari Bazar", area: "Walled City", pincode: "302003", channel: "phone", vehicle: { reg: "RJ-14-CU-1420", make: "Maruti Suzuki", model: "Dzire", variant: "ZXI", year: 2021, fuel: "petrol", colour: "Magma Grey", insurer: "Bajaj Allianz", insuranceInDays: 110, pucInDays: 65, odometer: 47200 } },
  { name: "Shalini Agarwal", phone: "9928301421", type: "individual", address: "D-5, Gopalpura Bypass", area: "Gopalpura", pincode: "302018", channel: "whatsapp", vehicle: { reg: "RJ-14-CV-1421", make: "Kia", model: "Sonet", variant: "HTK Plus", year: 2022, fuel: "diesel", colour: "Intense Red", insurer: "ICICI Lombard", insuranceInDays: 14, pucInDays: 80, odometer: 31200 } },
  { name: "Naresh Gurjar", phone: "7597301422", type: "individual", address: "Village Road, Sector 2", area: "Bagru", pincode: "303007", channel: "phone", vehicle: { reg: "RJ-14-CW-1422", make: "Mahindra", model: "Bolero", variant: "B6", year: 2019, fuel: "diesel", colour: "Diamond White", insurer: "New India Assurance", insuranceInDays: 70, pucInDays: -2, odometer: 112400 } },
  { name: "Divya Bhatt", phone: "9460301423", type: "individual", address: "30, Sindhi Colony", area: "Bani Park", pincode: "302016", channel: "whatsapp", vehicle: { reg: "RJ-14-CX-1423", make: "Honda", model: "City", variant: "V", year: 2022, fuel: "petrol", colour: "Platinum White Pearl", insurer: "HDFC ERGO", insuranceInDays: 190, pucInDays: 110, odometer: 23900 } },
  { name: "Sanjay Bhardwaj", phone: "9314301424", type: "individual", address: "E-8, Shastri Nagar", area: "Shastri Nagar", pincode: "302016", channel: "whatsapp", vehicle: { reg: "RJ-14-CY-1424", make: "Hyundai", model: "Verna", variant: "SX", year: 2023, fuel: "petrol", colour: "Starry Night", insurer: "Tata AIG", insuranceInDays: 280, pucInDays: 210, odometer: 11800 } },
  { name: "Rekha Sharma", phone: "6350301425", type: "individual", address: "12, Adarsh Nagar", area: "Adarsh Nagar", pincode: "302004", channel: "whatsapp", tags: ["Regular"], vehicle: { reg: "RJ-14-CZ-1425", make: "Maruti Suzuki", model: "Ertiga", variant: "VXI", year: 2021, fuel: "cng", colour: "Auburn Red", insurer: "Bajaj Allianz", insuranceInDays: 35, pucInDays: 25, nextServiceInDays: 5, odometer: 59100 } },
  { name: "Mukesh Prajapat", phone: "8003301426", type: "individual", address: "45, Murlipura Scheme", area: "Murlipura", pincode: "302039", channel: "phone", vehicle: { reg: "RJ-14-DA-1426", make: "Tata Motors", model: "Altroz", variant: "XZ", year: 2022, fuel: "petrol", colour: "Downtown Red", insurer: "ICICI Lombard", insuranceInDays: 140, pucInDays: 55, odometer: 26700 } },
  {
    name: "Pink City Tours & Travels",
    phone: "9829301427",
    type: "fleet",
    email: "fleet@pinkcitytours.example.com",
    address: "Shop 4, Station Road",
    area: "Sindhi Camp",
    pincode: "302006",
    channel: "whatsapp",
    contact: "Imran Khan",
    vehicle: { reg: "RJ-14-TA-1427", make: "Toyota", model: "Innova Crysta", variant: "GX", year: 2022, fuel: "diesel", colour: "Super White", insurer: "Tata AIG", insuranceInDays: 90, pucInDays: 40, nextServiceInDays: 15, odometer: 134500 },
  },
  {
    name: "Marudhar Logistics Pvt Ltd",
    phone: "9414301428",
    type: "business",
    email: "accounts@marudhar.example.com",
    address: "Plot G-12, RIICO Industrial Area",
    area: "Sitapura",
    pincode: "302022",
    channel: "email",
    contact: "Prakash Mehta",
    vehicle: { reg: "RJ-14-TB-1428", make: "Mahindra", model: "Scorpio N", variant: "Z4", year: 2023, fuel: "diesel", colour: "Everest White", insurer: "New India Assurance", insuranceInDays: 200, pucInDays: 120, odometer: 41800 },
  },
  {
    name: "Shekhawati Builders",
    phone: "9783301429",
    type: "business",
    email: "office@shekhawatibuilders.example.com",
    address: "2nd Floor, Ganpati Plaza, MI Road",
    area: "MI Road",
    pincode: "302001",
    channel: "phone",
    contact: "Rohit Shekhawat",
    vehicle: { reg: "RJ-14-UC-1429", make: "Kia", model: "Carens", variant: "Prestige", year: 2023, fuel: "diesel", colour: "Imperial Blue", insurer: "HDFC ERGO", insuranceInDays: 160, pucInDays: 95, odometer: 28400 },
  },
  {
    name: "Rajputana Hotels",
    phone: "9001301430",
    type: "business",
    email: "transport@rajputanahotels.example.com",
    address: "Palace Road",
    area: "Bani Park",
    pincode: "302016",
    channel: "whatsapp",
    contact: "Sunil Bhati",
    vehicle: { reg: "RJ-14-UD-1430", make: "Toyota", model: "Fortuner", variant: "4X2 AT", year: 2022, fuel: "diesel", colour: "Attitude Black", insurer: "ICICI Lombard", insuranceInDays: 45, pucInDays: 10, nextServiceInDays: 30, odometer: 52600 },
  },
];

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const garageCode = arg("garage")?.toUpperCase();
  if (!garageCode) throw new Error("Pass --garage <CODE>, e.g. --garage CVG001.");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  if (!local && !process.argv.includes("--confirm-production")) throw new Error(`DATABASE_URL points at ${host}. Add --confirm-production to write there.`);
  if (CUSTOMERS.length !== 30 || new Set(CUSTOMERS.map((c) => c.vehicle.reg)).size !== 30 || new Set(CUSTOMERS.map((c) => c.phone)).size !== 30) throw new Error("The list must hold 30 customers with distinct phones and registrations.");

  const { and, eq, inArray, isNull } = await import("drizzle-orm");
  const { db } = await import("@bms-carvolf/core/server/db");
  const s = await import("@bms-carvolf/database/schema");
  const { allocateNumber } = await import("@bms-carvolf/core/server/db/sequence");
  const { logActivity } = await import("@bms-carvolf/core/server/audit");
  const { registrationKey } = await import("@bms-carvolf/core/lib/numbering");
  const { newQrToken } = await import("@bms-carvolf/core/features/vehicles/qr-token");

  const [g] = await db.select().from(s.garage).where(and(eq(s.garage.code, garageCode), isNull(s.garage.deletedAt)));
  if (!g) throw new Error(`Garage ${garageCode} not found.`);
  const garageId = g.id;
  const [marker] = await db.select({ value: s.garageSetting.value }).from(s.garageSetting).where(and(eq(s.garageSetting.garageId, garageId), eq(s.garageSetting.key, MARKER)));
  if (marker) {
    console.log(`Training customers are already in ${g.name} (${garageCode}). Nothing to do.`);
    return;
  }

  const [admin] = await db
    .select({ staffId: s.staff.id, staffName: s.staff.name, userId: s.user.id, userName: s.user.name, email: s.user.email, roleKey: s.role.key, roleName: s.role.name })
    .from(s.staff)
    .innerJoin(s.user, eq(s.user.id, s.staff.userId))
    .innerJoin(s.role, eq(s.role.id, s.staff.roleId))
    .where(and(eq(s.staff.garageId, garageId), eq(s.role.key, "garage_admin"), eq(s.staff.status, "active"), isNull(s.staff.deletedAt)))
    .limit(1);
  if (!admin) throw new Error(`${g.name} has no active Garage Admin login to record the customers under.`);
  const actor = {
    user: { id: admin.userId, name: admin.userName, email: admin.email },
    garage: { id: garageId, name: g.name, code: g.code, status: g.status },
    staff: { id: admin.staffId, name: admin.staffName, roleKey: admin.roleKey, roleName: admin.roleName },
  };

  const [rj] = await db.select({ id: s.state.id }).from(s.state).where(eq(s.state.code, "RJ"));
  const [jaipur] = rj ? await db.select({ id: s.city.id }).from(s.city).where(and(eq(s.city.stateId, rj.id), eq(s.city.name, "Jaipur"))) : [];
  const variants = await db
    .select({ id: s.vehicleVariant.id, variant: s.vehicleVariant.name, model: s.vehicleModel.name, make: s.vehicleMake.name, transmission: s.vehicleVariant.transmission })
    .from(s.vehicleVariant)
    .innerJoin(s.vehicleModel, eq(s.vehicleModel.id, s.vehicleVariant.modelId))
    .innerJoin(s.vehicleMake, eq(s.vehicleMake.id, s.vehicleModel.makeId));

  const taken = await db
    .select({ key: s.vehicle.registrationKey })
    .from(s.vehicle)
    .where(and(eq(s.vehicle.garageId, garageId), inArray(s.vehicle.registrationKey, CUSTOMERS.map((c) => registrationKey(c.vehicle.reg)))));
  if (taken.length) throw new Error(`${taken.length} of these registrations are already in ${g.name}; nothing was added.`);

  const today = new Date();
  const dateIn = (days: number) => new Date(today.getTime() + days * 864e5).toISOString().slice(0, 10);
  let matched = 0;

  await db.transaction(async (tx) => {
    for (const c of CUSTOMERS) {
      const code = await allocateNumber(tx, { garageId, garageCode: g.code, kind: "customer" });
      const phone = `+91${c.phone}`;
      const [cust] = await tx
        .insert(s.customer)
        .values({
          garageId,
          code,
          createdBy: actor.user.id,
          name: c.name,
          phone,
          whatsapp: phone,
          email: c.email ?? null,
          type: c.type,
          companyName: c.type === "individual" ? null : c.name,
          addressLine1: c.address,
          addressLine2: c.area,
          stateId: rj?.id ?? null,
          cityId: jaipur?.id ?? null,
          pincode: c.pincode,
          preferredChannel: c.channel,
          tags: [TAG, ...(c.tags ?? [])],
          notes: `Training record for staff practice; safe to delete.${c.contact ? ` Contact: ${c.contact}.` : ""}`,
        })
        .returning({ id: s.customer.id });
      await logActivity(tx, actor, { action: "create", entityType: "customer", entityId: cust!.id, summary: `Added customer ${c.name} (${code}) [training data]` });

      const v = c.vehicle;
      const variant = variants.find((x) => x.make === v.make && x.model === v.model && x.variant === v.variant);
      if (variant) matched++;
      const [veh] = await tx
        .insert(s.vehicle)
        .values({
          garageId,
          customerId: cust!.id,
          qrToken: newQrToken(),
          createdBy: actor.user.id,
          registrationNo: v.reg,
          registrationKey: registrationKey(v.reg),
          make: v.make,
          model: v.model,
          variant: v.variant,
          variantId: variant?.id ?? null,
          year: v.year,
          fuel: v.fuel,
          transmission: variant?.transmission ?? "manual",
          colour: v.colour,
          odometerKm: v.odometer ?? null,
          insuranceProvider: v.insurer ?? null,
          insuranceExpiry: v.insuranceInDays === undefined ? null : dateIn(v.insuranceInDays),
          pucExpiry: v.pucInDays === undefined ? null : dateIn(v.pucInDays),
          nextServiceDue: v.nextServiceInDays === undefined ? null : dateIn(v.nextServiceInDays),
        })
        .returning({ id: s.vehicle.id });
      await tx.insert(s.vehicleOwnership).values({ garageId, vehicleId: veh!.id, customerId: cust!.id, changedBy: actor.user.id });
      await logActivity(tx, actor, { action: "create", entityType: "vehicle", entityId: veh!.id, summary: `Added ${v.reg} (${v.make} ${v.model}) for ${c.name} [training data]` });
    }
    await tx.insert(s.garageSetting).values({ garageId, key: MARKER, value: { loadedAt: new Date().toISOString(), customers: CUSTOMERS.length, tag: TAG } });
  });

  console.log(`Added ${CUSTOMERS.length} customers and ${CUSTOMERS.length} vehicles to ${g.name} (${garageCode}), tagged "${TAG}". ${matched} vehicles matched a master variant.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
