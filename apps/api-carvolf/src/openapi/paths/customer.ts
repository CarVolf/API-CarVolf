import { CANCEL_REASONS, CATEGORIES, FUELS, MAX_APPOINTMENTS, MAX_GARAGES, MAX_OPEN_REQUESTS, MAX_VEHICLES } from "@bms-carvolf/core/features/customer-app/schemas";
import type { Operation, Parameter, Paths, Response, Schema } from "../types";
import { authErrors, envelope, jsonBody, pathId, ref, SECURITY } from "../components";

/*
 * The customer website's and app's API (/api/customer/v1, docs/architecture/customer-api-v1.md). Every
 * route goes through customerRoute (a customer's bearer token, CUSTOMER_API_ENABLED, per-account rate
 * limit) except the three sign-in calls. Shapes follow packages/core/src/features/customer-app.
 */

const r = (name: string) => ({ $ref: `#/components/responses/${name}` });
const str: Schema = { type: "string" };
const strOrNull: Schema = { type: ["string", "null"] };
const uuid = ref("Uuid");
const uuidOrNull: Schema = { type: ["string", "null"], format: "uuid" };
const nul: Schema = { type: "null" };
const TIME = "^\\d{4}-\\d{2}-\\d{2}T([01]\\d|2[0-3]):[0-5]\\d$";
const indiaTime: Schema = { type: "string", pattern: TIME, description: "India time without a zone.", example: "2027-01-02T10:00" };
const indiaTimeOrNull: Schema = { type: ["string", "null"], pattern: TIME, description: "India time without a zone." };
const obj = (properties: Record<string, Schema>, required: string[] = Object.keys(properties)): Schema => ({ type: "object", required, properties });
const arr = (items: Schema, extra: Schema = {}): Schema => ({ type: "array", items, ...extra });

const failure = (description: string, example: { code: string; message: string }): Response => ({
  description,
  content: { "application/json": { schema: { ...ref("ErrorEnvelope"), example: { error: example } } } },
});

const detailsRequired = failure("Signed in, but the name, mobile number or consent is missing: send PATCH /api/customer/v1/me first.", { code: "details_required", message: "Finish your details first." });
const errors = { ...authErrors, "403": detailsRequired };
const writes = { ...errors, "400": r("InvalidRequest"), "409": r("Rejected"), "422": r("ValidationFailed") };
/** /me and sign-out also serve someone who hasn't finished their details. */
const { "401": unauthenticated, "404": notFound, "429": rateLimited, "500": internal } = authErrors;
const unfinishedErrors = { "401": unauthenticated, "404": notFound, "429": rateLimited, "500": internal };

const op = (tag: string, o: Omit<Operation, "tags" | "security"> & { security?: Operation["security"] }): Operation => ({ tags: [`Customer · ${tag}`], security: SECURITY.customer, ...o });

const accountFields = {
  state: { type: "string", enum: ["needs_details", "signed_in"], description: "signed_in once a name, a mobile number and consent are all saved. Until then needs_details, with whatever is known." },
  customer: obj({
    email: { type: "string", format: "email", description: "Verified, in small letters. It is who the customer is." },
    mobile: { type: ["string", "null"], description: "Ten digits, without +91. Null until given. Nobody has checked it, and other customers may have given the same one.", example: "9829012345" },
    name: { type: "string", description: "Empty until given. Google's name is filled in for a new customer." },
  }),
};
const session = obj({ token: { type: "string", description: "Send it as a bearer token." }, expiresAt: ref("DateTime"), ...accountFields });
const email: Schema = { type: "string", format: "email", maxLength: 254, description: "Capitals and spaces around it don't matter.", example: "asha@example.com" };

const newVehicle = {
  registration: { type: "string", description: "As on the number plate; spaces and hyphens don't matter.", example: "RJ 14 CB 7781" },
  make: { type: "string", maxLength: 60 },
  model: { type: "string", maxLength: 60 },
  fuel: { type: "string", enum: [...FUELS] },
} satisfies Record<string, Schema>;
const vehicle = obj({ id: uuid, registration: { type: "string", description: "Letters and digits only.", example: "RJ14CB7781" }, make: str, model: str, fuel: { type: ["string", "null"], enum: [...FUELS, null] } });

const day = obj({ open: { type: "boolean" }, from: { type: "string", example: "09:00" }, to: { type: "string", example: "19:00" } });
const place = {
  area: str,
  city: str,
  pincode: str,
  address: str,
  phone: { type: "string", description: "E.164, or empty." },
  hours: { ...obj({ mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day }), description: "Hours for each day. A visit must start at or after `from` and before `to`." },
} satisfies Record<string, Schema>;
const garage = obj({
  id: uuid,
  name: str,
  ...place,
  holidays: arr(obj({ day: { type: "string", format: "date" }, name: str }), { description: "Coming days the garage is closed." }),
  categories: arr({ type: "string", enum: [...CATEGORIES] }),
  offers: { type: "string", description: "Services Offered from the garage's profile, in one line." },
  services: arr(obj({ id: uuid, name: str, minutes: { type: "integer" }, pricePaise: { type: ["integer", "null"], description: "In paise. The lowest, when it differs by car size. Null unless the garage shows its prices." }, priceFrom: { type: "boolean", description: "True: the price differs by car size, so show it as \"From\". False with a hidden price." }, priceIncludesTax: { type: ["boolean", "null"], description: "False: GST is added to the price. Null with a hidden price." } }), {
    description: "Everything the garage offers at any of its branches; `branches[].serviceIds` says where. Empty: the garage has no list, so the customer describes the problem.",
  }),
  showPrices: { type: "boolean", description: "Whether the garage chose to show its prices." },
  branchId: { ...uuid, description: "The main branch: the one described above, and booked when a request names none." },
  branches: arr(obj({ id: uuid, name: str, ...place, serviceIds: arr(uuid, { description: "The `services` offered at this branch. Empty: the customer describes the problem." }) }), { description: "Every branch that takes bookings, the main one first." }),
});

const appointment = obj({
  id: uuid,
  garage: obj({ id: uuid, name: str, area: str, city: str, address: str, phone: str }),
  vehicle: obj({ id: { ...uuidOrNull, description: "Null once the customer removes the vehicle." }, registration: str, name: { type: "string", description: "Make and model as booked.", example: "Maruti Suzuki Swift VXi" } }),
  services: arr(str, { description: "Names as booked." }),
  problem: strOrNull,
  requestedFor: indiaTime,
  status: { type: "string", enum: ["requested", "confirmed", "declined", "cancelled", "checked_in", "no_show"] },
  requestedAt: indiaTime,
  confirmedFor: { ...indiaTimeOrNull, description: "The time that stands, once the garage has confirmed. It can differ from requestedFor." },
  confirmedAt: indiaTimeOrNull,
  closedAt: indiaTimeOrNull,
  cancelledBy: { type: ["string", "null"], enum: ["customer", "garage", null] },
  cancelReason: { type: ["string", "null"], description: "Only for a cancellation by the customer." },
  declineReason: strOrNull,
});

const idempotencyKey: Parameter = {
  name: "Idempotency-Key",
  in: "header",
  required: true,
  description: "A new UUID each time the customer sends the form; the same one when that request is retried. A repeat within 24 hours gets the first answer, refusals included.",
  schema: { type: "string", pattern: "^[A-Za-z0-9_-]{8,64}$" },
};

/** For the website's server only. */
const visitor: Parameter[] = [
  { name: "X-CarVolf-Client-Ip", in: "header", description: "The visitor's address, for the per-address limit. Counts only with the right X-CarVolf-Web-Key; otherwise ignored.", schema: { type: "string" } },
  { name: "X-CarVolf-Web-Key", in: "header", description: "CUSTOMER_WEB_KEY, known to the website's server. Never send it from a browser or an app.", schema: { type: "string" } },
];

export const customerPaths: Paths = {
  "/api/customer/v1/auth/code": {
    post: op("Auth", {
      operationId: "customerRequestCode",
      security: SECURITY.none,
      summary: "Email a one-time code",
      description: "Sends a 6-digit code that works for 5 minutes and replaces any earlier one. The answer is the same whether or not the address has an account. Limits: 3 codes in 10 minutes and 8 a day for an address, 20 in 15 minutes and 40 a day for an IP address, 80 a day in all.",
      parameters: visitor,
      requestBody: jsonBody(obj({ email })),
      responses: {
        "200": envelope(nul, "Sent."),
        "400": r("InvalidRequest"),
        "404": notFound,
        "422": r("ValidationFailed"),
        "429": rateLimited,
        "500": internal,
        "503": failure("The email couldn't be sent.", { code: "email_unavailable", message: "We can't send codes right now. Try again later." }),
      },
    }),
  },
  "/api/customer/v1/auth/verify": {
    post: op("Auth", {
      operationId: "customerVerifyCode",
      security: SECURITY.none,
      summary: "Sign in with an emailed code",
      description: "A right code is used up and starts a session; the first sign-in with an address makes its account. After 5 wrong tries the code stops working. Limits: 10 tries an hour for an address, 40 in 15 minutes for an IP address.",
      parameters: visitor,
      requestBody: jsonBody(obj({ email, code: { type: "string", pattern: "^[0-9]{6}$" } })),
      responses: {
        "200": envelope(session, "Signed in."),
        "400": r("InvalidRequest"),
        "404": notFound,
        "422": failure("The code is wrong, used or expired (invalid_code), or a field is malformed (validation_failed).", { code: "invalid_code", message: "That code is wrong or has expired. Check it, or ask for a new one." }),
        "429": rateLimited,
        "500": internal,
      },
    }),
  },
  "/api/customer/v1/auth/google": {
    post: op("Auth", {
      operationId: "customerGoogleSignIn",
      security: SECURITY.none,
      summary: "Sign in with Google",
      description: "Takes the ID token Google gave the app for CarVolf's Web client ID, and answers like auth/verify. The same verified address reaches the same account by either way. Each token works once: get a new one to try again. Limit: 40 in 15 minutes for an IP address.",
      parameters: visitor,
      requestBody: jsonBody(obj({ idToken: { type: "string", maxLength: 8192 } })),
      responses: {
        "200": envelope(session, "Signed in."),
        "400": r("InvalidRequest"),
        "404": notFound,
        "422": failure("The token is expired, used, made for another app, has an unverified address, or isn't Google's (invalid_google_token), or the field is malformed (validation_failed).", { code: "invalid_google_token", message: "Google sign-in did not work. Try again, or use your email." }),
        "429": rateLimited,
        "500": internal,
        "503": failure("Google sign-in isn't set up on this server, or Google can't be reached. Emailed codes still work.", { code: "google_unavailable", message: "Google sign-in isn't available right now. Use your email instead." }),
      },
    }),
  },
  "/api/customer/v1/auth/sign-out": {
    post: op("Auth", { operationId: "customerSignOut", summary: "Sign out", description: "Ends this token's session.", responses: { "200": envelope(nul), ...unfinishedErrors } }),
  },
  "/api/customer/v1/me": {
    get: op("Account", { operationId: "customerMe", summary: "Who is signed in", responses: { "200": envelope(obj(accountFields)), ...unfinishedErrors } }),
    patch: op("Account", {
      operationId: "customerSaveDetails",
      summary: "Give or change the name and mobile number",
      description: "Finishing registration needs `consentVersion` (422 without it). Changing the details later doesn't. When sent, the version is stored with the time.",
      requestBody: jsonBody(
        obj(
          {
            name: { type: "string", minLength: 2, maxLength: 60 },
            mobile: { type: "string", description: "An Indian mobile number, with or without +91 or spaces.", example: "98290 12345" },
            consentVersion: { type: ["string", "null"], pattern: "^[A-Za-z0-9_.-]{1,40}$", description: "Which wording of the terms the customer agreed to.", example: "draft-2026-12-31-2" },
          },
          ["name", "mobile"],
        ),
      ),
      responses: { "200": envelope(obj(accountFields)), ...unfinishedErrors, "400": r("InvalidRequest"), "422": r("ValidationFailed") },
    }),
    delete: op("Account", {
      operationId: "customerDeleteAccount",
      summary: "Delete the account",
      description: "Cancels requested and confirmed appointments, then removes the sign-in, every session, the vehicles and the garage registrations. Garages keep their own job, invoice and appointment records. Can't be undone.",
      responses: { "200": envelope(nul), ...unfinishedErrors },
    }),
  },
  "/api/customer/v1/vehicles": {
    get: op("Vehicles", { operationId: "customerListVehicles", summary: "The customer's vehicles", description: "The current vehicle first, then by when each was last chosen or added.", responses: { "200": envelope(arr(vehicle)), ...errors } }),
    post: op("Vehicles", {
      operationId: "customerAddVehicle",
      summary: "Add a vehicle",
      description: `It becomes the current vehicle. At most ${MAX_VEHICLES}. A registration already in the account is refused (409), so a retry never adds two.`,
      requestBody: jsonBody(obj(newVehicle)),
      responses: { "201": envelope(vehicle, "Added."), ...writes },
    }),
  },
  "/api/customer/v1/vehicles/{id}": {
    delete: op("Vehicles", {
      operationId: "customerRemoveVehicle",
      summary: "Remove a vehicle",
      description: "Refused (409) while the vehicle has a requested or confirmed appointment.",
      parameters: [pathId()],
      responses: { "200": envelope(nul), ...errors, "409": r("Rejected") },
    }),
  },
  "/api/customer/v1/vehicles/{id}/current": {
    post: op("Vehicles", {
      operationId: "customerMakeVehicleCurrent",
      summary: "Make a vehicle the current one",
      description: "Answers with the whole list, this vehicle first.",
      parameters: [pathId()],
      responses: { "200": envelope(arr(vehicle)), ...errors },
    }),
  },
  "/api/customer/v1/garages/search": {
    post: op("Garages", {
      operationId: "customerSearchGarages",
      summary: "Find garages",
      description: `Garages that take bookings: trial or active, Online Bookings on, Appointments turned on by CarVolf, and an active branch. \`query\` matches a city, area, PIN code or garage name at any branch; blank means all. At most ${MAX_GARAGES}, by name.`,
      requestBody: jsonBody(obj({ query: { type: "string", maxLength: 80 }, category: { type: ["string", "null"], enum: [...CATEGORIES, null] } }, [])),
      responses: { "200": envelope(arr(garage)), ...errors, "400": r("InvalidRequest"), "422": r("ValidationFailed") },
    }),
  },
  "/api/customer/v1/garages/recent": {
    get: op("Garages", {
      operationId: "customerRecentGarage",
      summary: "The garage the customer asked last",
      description: "Null when they have asked none, or it no longer takes bookings.",
      responses: { "200": envelope({ anyOf: [garage, nul] }), ...errors },
    }),
  },
  "/api/customer/v1/garages/{id}": {
    get: op("Garages", { operationId: "customerGetGarage", summary: "Garage details", description: "404 for a garage that doesn't take bookings.", parameters: [pathId()], responses: { "200": envelope(garage), ...errors } }),
  },
  "/api/customer/v1/garages/{id}/registration": {
    post: op("Garages", {
      operationId: "customerRegisterWithGarage",
      summary: "Register with a garage",
      description: "Asks the garage to accept the customer, and tells its staff. `linked` once staff have accepted. Registering again changes nothing. Refused (409) if the garage declined or removed them. Requesting an appointment registers too, so this is only for registering without one.",
      parameters: [pathId()],
      requestBody: jsonBody(obj({ vehicleId: { ...uuidOrNull, description: "The vehicle to add at the garage when it accepts." } }, [])),
      responses: { "200": envelope(obj({ garageId: uuid, status: { type: "string", enum: ["requested", "linked"] } }), "Already registered."), "201": envelope(obj({ garageId: uuid, status: { type: "string", enum: ["requested"] } }), "Registered."), ...writes },
    }),
  },
  "/api/customer/v1/appointments": {
    get: op("Appointments", { operationId: "customerListAppointments", summary: "The customer's appointments", description: `Newest request first, at most ${MAX_APPOINTMENTS}. Only those made in the app, never the garage's earlier records.`, responses: { "200": envelope(arr(appointment)), ...errors } }),
    post: op("Appointments", {
      operationId: "customerRequestAppointment",
      summary: "Request an appointment",
      description: `Always \`requested\`: only the garage confirms. Registers the customer with the garage if they aren't, and tells its staff. Refused (409) for a past time, closed hours or a holiday, a service no longer offered, more than ${MAX_OPEN_REQUESTS} requests waiting, or a garage that declined or removed them. Limits (429): 10 requests a day for a customer, 50 for a garage.`,
      parameters: [idempotencyKey],
      requestBody: jsonBody(
        obj(
          {
            garageId: uuid,
            branchId: { ...uuidOrNull, description: "Left out: the main branch." },
            vehicleId: uuid,
            serviceIds: arr(uuid, { maxItems: 20, description: "At least one when the chosen branch has services." }),
            problem: { type: ["string", "null"], maxLength: 500, description: "Needed, 10 characters or more, when the chosen branch has no services." },
            preferredTime: indiaTime,
          },
          ["garageId", "vehicleId", "preferredTime"],
        ),
      ),
      responses: {
        "201": envelope(appointment, "Requested."),
        ...writes,
        "409": failure("Refused by a rule (rejected), or the first try is still running (request_in_progress).", { code: "rejected", message: "Closed on Sundays. Choose another time." }),
        "422": failure("A field is wrong (validation_failed), or the key was used for a different request (idempotency_key_reused).", { code: "validation_failed", message: "Choose a time." }),
      },
    }),
  },
  "/api/customer/v1/appointments/{id}": {
    get: op("Appointments", { operationId: "customerGetAppointment", summary: "One appointment", parameters: [pathId()], responses: { "200": envelope(appointment), ...errors } }),
  },
  "/api/customer/v1/appointments/{id}/cancel": {
    post: op("Appointments", {
      operationId: "customerCancelAppointment",
      summary: "Cancel an appointment",
      description: "While it is requested or confirmed. Refused (409) once it is closed.",
      parameters: [pathId()],
      requestBody: jsonBody(obj({ reason: { type: "string", enum: [...CANCEL_REASONS] } })),
      responses: { "200": envelope(appointment, "Cancelled."), ...writes },
    }),
  },
};
