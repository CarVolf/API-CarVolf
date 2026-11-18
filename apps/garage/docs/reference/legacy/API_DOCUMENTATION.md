# CarVolf CRM - Complete Backend API Specification

## Total APIs Required: ~130 endpoints across 27 functional modules

---

## 1. AUTHENTICATION (4 APIs)

| Endpoint | Method | Purpose | Request | Response |
|----------|--------|---------|---------|----------|
| `/auth/login` | POST | User login | `{email, password}` | `{token, user_id, role, branch_id}` |
| `/auth/logout` | POST | End session | - | `{status}` |
| `/auth/refresh-token` | POST | Refresh JWT | - | `{token}` |
| `/auth/password-reset` | POST | Reset password | `{email, new_password, token}` | `{status}` |

---

## 2. CUSTOMERS (6 APIs + List/Detail endpoints)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /customers` | GET | List all customers (search, filter, paginate) |
| `POST /customers` | POST | Create new customer |
| `GET /customers/{id}` | GET | Customer profile detail |
| `PUT /customers/{id}` | PUT | Update customer info |
| `DELETE /customers/{id}` | DELETE | Soft delete customer |
| `GET /customers/{id}/vehicles` | GET | List customer's vehicles |
| `GET /customers/{id}/service-history` | GET | Past services for customer |
| `GET /customers/{id}/payments` | GET | Payment history |

**Response Fields:** `id, name, phone, email, address, city, membership_tier, lifetime_spend, created_at, status`

---

## 3. LEADS (5 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /leads` | GET | List all leads (status, assigned_to filters) |
| `POST /leads` | POST | Create lead |
| `GET /leads/{id}` | GET | Lead detail view |
| `PUT /leads/{id}` | PUT | Update lead (status, assignment, notes) |
| `DELETE /leads/{id}` | DELETE | Delete lead |
| `GET /leads/{id}/timeline` | GET | Activity timeline |
| `PUT /leads/{id}/convert-customer` | PUT | Convert lead to customer |

**Response Fields:** `id, name, phone, email, source, status, assigned_to, created_at, last_contact_date`

---

## 4. VEHICLES (6 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /vehicles` | GET | List all vehicles (registration, owner, status) |
| `POST /vehicles` | POST | Register new vehicle |
| `GET /vehicles/{id}` | GET | Vehicle details |
| `PUT /vehicles/{id}` | PUT | Update vehicle info, mileage |
| `DELETE /vehicles/{id}` | DELETE | Remove vehicle |
| `GET /vehicles/{id}/work-orders` | GET | List associated work orders |
| `GET /vehicles/{id}/inspections` | GET | List inspections |
| `GET /vehicles/{id}/service-schedule` | GET | Maintenance schedule |

**Response Fields:** `plate, model, manufacturer, variant, year, fuel, owner_id, owner_name, vin, color, mileage, last_service_date, next_service_due, status`

Manufacturer/Model/Variant are looked up from the Vehicle Master catalog (see 4a); Fuel Type always offers the full option set (Petrol, Diesel, CNG, Electric, Hybrid) regardless of model.

---

## 4a. VEHICLE MASTER (Manufacturers / Models / Variants) (9 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /vehicle-master/manufacturers` | GET | List manufacturers (alphabetical by default; sortable) |
| `POST /vehicle-master/manufacturers` | POST | Add manufacturer |
| `PUT /vehicle-master/manufacturers/{id}` | PUT | Edit manufacturer |
| `DELETE /vehicle-master/manufacturers/{id}` | DELETE | Remove manufacturer |
| `GET /vehicle-master/models?manufacturer_id={id}` | GET | List models for a manufacturer (alphabetical) |
| `POST /vehicle-master/models` | POST | Add model |
| `DELETE /vehicle-master/models/{id}` | DELETE | Remove model |
| `GET /vehicle-master/variants?model_id={id}` | GET | List variants for a model |
| `POST /vehicle-master/variants` | POST | Add variant (supports free-text "add new" from any vehicle-picker screen) |

**Response Fields (Manufacturer):** `id, name, country, type, status, model_count`
**Response Fields (Model):** `id, manufacturer_id, name, body, status`
**Response Fields (Variant):** `id, model_id, name, fuel_type, status`

Manufacturers, Models and Variants are sorted alphabetically by default in every list and dropdown. Each of the three tables in the Vehicle Master screen has its own independent column-sort control (name, country/manufacturer, model/variant count) with ascending/descending toggle.

Vehicle-picker fields throughout the app (Work Orders, Estimates, Inspections, Customers, Vehicle Management) search/select from this catalog; entering a Registration No. with no vehicle selected triggers an inline "Add New Vehicle" prompt that writes a new manufacturer/model pair back into this catalog.

---

## 5. APPOINTMENTS/BOOKINGS (6 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /appointments` | GET | List bookings (date, status, technician, bay filters) |
| `POST /appointments` | POST | Create new booking |
| `GET /appointments/{id}` | GET | Booking detail |
| `PUT /appointments/{id}` | PUT | Reschedule, update status |
| `DELETE /appointments/{id}` | DELETE | Cancel booking |
| `GET /appointments/calendar/{date}` | GET | Calendar view with slots |
| `GET /appointments/available-slots` | GET | Check availability for date/service |
| `POST /appointments/{id}/check-in` | POST | Convert to work order (start service) |

**Response Fields:** `id, customer_id, customer_name, vehicle_id, vehicle_model, vehicle_variant, vehicle_reg, service_type, date, time_slot, technician_id, bay_id, phone, status`

Default list view is List View (not calendar); clients should default the UI to `?view=list` with a tab to switch to `?view=calendar`.

---

## 6. CHECK-IN (3 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `POST /check-in` | POST | Record vehicle check-in |
| `GET /check-in/{id}` | GET | Retrieve check-in record |
| `POST /check-in/{id}/vehicle-condition` | POST | Record vehicle condition photos & notes |

**Request:** `{appointment_id, vehicle_id, technician_id, mileage, fuel_level, exterior_photos[]}`

---

## 7. WORK ORDERS (7 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /work-orders` | GET | List work orders (status, bay, technician, branch) |
| `POST /work-orders` | POST | Create work order |
| `GET /work-orders/{id}` | GET | Work order detail |
| `PUT /work-orders/{id}` | PUT | Update status, assign tasks |
| `GET /work-orders/{id}/tasks` | GET | Task checklist |
| `POST /work-orders/{id}/task/{task_id}/toggle` | POST | Mark task done/incomplete |
| `POST /work-orders/{id}/advance` | POST | Move to next stage (In Progress → QC → Ready) |
| `GET /work-orders/{id}/parts-used` | GET | Parts consumed in this WO |

**Response Fields:** `id, vehicle_model, vehicle_variant, vehicle_reg, customer_name, service_type, technician_id, bay_no, status, created_at, estimated_completion, elapsed_time, progress_pct, source ("manual" | "inspection")`

A work order is auto-created when an inspection with one or more flagged issues is submitted (see 8). Its `source` field is set to `"inspection"` and it links back via `inspection_id`, with `status` defaulting to `Awaiting Parts` and `engineer`/`bay` unassigned until staffed.

---

## 8. INSPECTIONS (7 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /inspections` | GET | List inspections (status, priority, date, inspector) |
| `POST /inspections` | POST | Create inspection |
| `GET /inspections/{id}` | GET | Inspection detail |
| `PUT /inspections/{id}` | PUT | Update checklist, status |
| `POST /inspections/{id}/checklist` | POST | Submit full checklist with findings |
| `GET /inspections/{id}/issues` | GET | Identified issues/defects |
| `POST /inspections/{id}/generate-estimate` | POST | Auto-generate repair estimate from issues |
| `POST /inspections/{id}/photo` | POST | Upload inspection photos |

**Request (Checklist):** `{sections: [{section_name, items: [{item_id, status, condition, notes, images[]}]}]}`

**Response Fields:** `id, vehicle_model, vehicle_variant, vehicle_reg, customer_name, inspector_id, service_type, priority, issues_count, status, date, odometer, subscribe_plan`

Submitting an inspection with `issues_count > 0` automatically creates a linked Work Order (see 7).

---

## 9. ESTIMATES/QUOTES (5 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /estimates` | GET | List estimates (status, vehicle, date range) |
| `POST /estimates` | POST | Create estimate |
| `GET /estimates/{id}` | GET | Estimate detail |
| `PUT /estimates/{id}` | PUT | Edit items, costs |
| `POST /estimates/{id}/approve` | POST | Customer approval → creates work order |
| `POST /estimates/{id}/reject` | POST | Customer rejection |

**Request (Create):** `{vehicle_id, vehicle_variant, customer_id, work_order_id, items: [{part_id, qty, unit_price, description}], labor_hours, labor_rate, tax_rate, discount}`

**Response Fields:** `id, vehicle_reg, customer_name, total_amount, parts_cost, labor_cost, tax, discount, created_at, valid_until, status`

---

## 10. INVOICES/BILLING (8 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /invoices` | GET | List invoices (status, date, customer, branch) |
| `POST /invoices` | POST | Generate invoice (customer, vehicle or new-vehicle payload, invoice/due date, place of supply, GST toggle, line items, payment status/method, notes) |
| `GET /invoices/{id}` | GET | Invoice detail (full line items + tax breakdown) |
| `PUT /invoices/{id}` | PUT | Update invoice items, amounts |
| `GET /invoices/pending-queue` | GET | Unpaid/overdue invoices for dashboard |
| `POST /invoices/{id}/send-reminder` | POST | Send payment reminder email |
| `GET /invoices/{id}/pdf` | GET | Render/download invoice as PDF |
| `POST /invoices/{id}/print` | POST | Log a print event for the invoice |

**Request (Create):** `{customer_id, vehicle_id | new_vehicle: {model, plate, year, fuel}, invoice_date, due_date, place_of_supply, with_gst, items: [{type ("service"|"parts"), catalog_ref_id, description, hsn_sac, qty, unit_price, discount, gst_pct}], payment_status, payment_method, received_amount, payment_date, notes}`

**Response Fields:** `id, customer_id, customer_name, vehicle_reg, vehicle_model, vehicle_year, vehicle_fuel, invoice_date, due_date, place_of_supply, with_gst, items: [{type, description, hsn_sac, qty, unit_price, taxable_value, discount, gst_pct, cgst, sgst, line_total}], subtotal, total_discount, taxable_amount, cgst, sgst, grand_total, amount_in_words, status, notes`

Line items pick from two catalogs: the garage's Services catalog (see 14a) or the Inventory parts catalog (see 12) — each choice auto-fills unit price. A vehicle not yet in the Vehicle Master can be entered inline (`new_vehicle`) and is written back into the Vehicle Master on save. GST is a single with/without toggle per invoice; when on, CGST/SGST are split 50/50 from the computed GST amount. The invoice detail view is print/PDF-ready (branded header, itemized table, tax summary, amount in words).

---

## 11. PAYMENTS (4 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `POST /payments` | POST | Record payment against an invoice (amount, mode, reference/UTR, date, notes) |
| `GET /payments/{id}` | GET | Payment detail |
| `GET /payments?invoice_id={id}` | GET | Payments for invoice |
| `PUT /payments/{id}` | PUT | Update payment (for corrections) |

**Request:** `{invoice_id, amount, payment_method (upi/cash/card/bank_transfer/cheque), transaction_ref, payment_date, notes}`

---

## 12. INVENTORY/PARTS (7 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /parts` | GET | Parts catalog (search, category, stock status) |
| `POST /parts` | POST | Add new part |
| `GET /parts/{id}` | GET | Part detail |
| `PUT /parts/{id}` | PUT | Update price, reorder level |
| `DELETE /parts/{id}` | DELETE | Archive part |
| `GET /parts/low-stock` | GET | Low stock alerts |
| `POST /stock-movements` | POST | Record stock add/remove/adjustment |
| `GET /stock-movements?part_id={id}` | GET | Stock history for part |

**Response Fields:** `id, part_no, part_name, category, unit_price, quantity_on_hand, reorder_level, supplier_id, last_reorder_date, stock_status`

---

## 13. PURCHASE ORDERS (3 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /purchase-orders` | GET | List POs |
| `POST /purchase-orders` | POST | Create PO |
| `PUT /purchase-orders/{id}` | PUT | Update PO status |

**Request:** `{supplier_id, items: [{part_id, qty, unit_price}], delivery_date, notes}`

---

## 14. STAFF MANAGEMENT (7 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /staff` | GET | List staff (role, branch, status) |
| `POST /staff` | POST | Hire staff member |
| `GET /staff/{id}` | GET | Staff detail |
| `PUT /staff/{id}` | PUT | Update staff info — garage owner can edit any field on an existing employee (contact info, role, department, salary, emergency contact, status, etc.) |
| `DELETE /staff/{id}` | DELETE | Remove staff |
| `PUT /staff/{id}/password` | PUT | Garage owner sets or resets an employee's password (`{new_password}`); invalidates existing sessions for that staff member |
| `GET /staff/{id}/workload` | GET | Current work orders + appointments |
| `GET /staff/{id}/performance` | GET | Jobs completed, avg time, ratings |

**Response Fields:** `id, name, email, phone, role, branch_id, specializations[], status, hire_date`

---

## 15. BRANCHES/LOCATIONS (4 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /branches` | GET | List branches |
| `POST /branches` | POST | Add branch |
| `GET /branches/{id}` | GET | Branch detail |
| `PUT /branches/{id}` | PUT | Update branch |
| `GET /branches/{id}/bay-status` | GET | Real-time bay availability |

**Response Fields:** `id, name, address, city, phone, email, manager_id, bays_count, status`

---

## 15a. GARAGE SERVICES CATALOG (6 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /services` | GET | List garage services (search, category, sub-category, status) |
| `POST /services` | POST | Create a service (Add New Service form) |
| `GET /services/{id}` | GET | Service detail |
| `PUT /services/{id}` | PUT | Edit service |
| `POST /services/{id}/duplicate` | POST | Duplicate a service |
| `DELETE /services/{id}` | DELETE | Delete/deactivate a service |

**Request (Create):** `{name, category, sub_category, short_description, detailed_description, service_type ("labour"|"parts"|"labour_parts"), estimated_time, estimated_time_unit, skill_level, labour_charge, parts_charge, linked_part_id, with_gst, gst_pct, price_may_vary, status, show_to_customers, featured, applicable_vehicle_types[], applicable_tier ("all"|"silver"|"gold"|"platinum"), hsn_sac, warranty, tags, notes}`

**Response Fields:** `id, name, category, sub_category, short_description, duration, skill_level, labour_charge, parts_charge, total_price, with_gst, gst_pct, status, show_to_customers, featured, applicable_vehicle_types[], applicable_tier, hsn_sac, warranty, tags[]`

Managed from Branch Management → Manage Services. Services created here populate the Type/Description pickers on the Create Invoice line-item table (alongside the Inventory parts catalog) and can be scoped to a membership tier.

---

## 16. BAYS/WORK STATIONS (2 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /bays?branch_id={id}` | GET | List bays for branch |
| `GET /bays/{id}/status` | GET | Bay occupancy & current WO |

---

## 17. REPORTS/ANALYTICS (7 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /reports/revenue` | GET | Revenue metrics (total, by month, by service type) |
| `GET /reports/workshop-status` | GET | Workshop KPIs (active jobs, completed, pending QC, avg time) |
| `GET /reports/customer-metrics` | GET | Customer analytics (total, new, repeat, LTV) |
| `GET /reports/technician-performance` | GET | Staff productivity (jobs, avg time, ratings) |
| `GET /reports/inventory-health` | GET | Stock metrics (value, low stock, fast/slow moving) |
| `GET /reports/payment-status` | GET | Billing metrics (pending, overdue, revenue) |
| `GET /reports/export` | GET | Export reports (PDF/Excel/CSV) |

**Query Params:** `?date_from=, date_to=, branch_id=, format=`

---

## 18. NOTIFICATIONS (3 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /notifications` | GET | List notifications (unread, type, date) |
| `POST /notifications/{id}/mark-read` | POST | Mark as read |
| `GET /notifications/unread-count` | GET | Badge count |

**Response Fields:** `id, type, title, message, created_at, read_at, action_url`

---

## 19. AUDIT LOGS (1 API)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /audit-logs` | GET | Compliance logs (user, action, module, timestamp) |

---

## 20. SETTINGS/CONFIGURATION (2 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /settings` | GET | System settings (tax rate, service types, email config) |
| `PUT /settings` | PUT | Update settings |

---

## 21. FEEDBACK (2 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /feedback` | GET | List feedback (status, rating, date) |
| `POST /feedback` | POST | Submit customer feedback/review |

**Request:** `{customer_id, work_order_id, rating (1-5), message, photos[]}`

---

## 22. MEMBERSHIP PLANS & SUBSCRIPTIONS (8 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /memberships` | GET | List customer memberships |
| `POST /memberships` | POST | Enroll customer in a plan |
| `PUT /memberships/{id}` | PUT | Renew, upgrade tier |
| `GET /membership-plans` | GET | List membership tiers (platform-wide, shared by all garages unless overridden) |
| `POST /membership-plans` | POST | Create a tier (Super Admin only, or a garage granted custom-plan access) |
| `PUT /membership-plans/{id}` | PUT | Edit tier (name, price, benefits, featured flag) |
| `DELETE /membership-plans/{id}` | DELETE | Remove tier |
| `PUT /membership-plans/access/{tenant_id}` | PUT | Super Admin: toggle whether a specific garage may create/customize its own plans instead of using platform defaults |

**Response Fields (Membership):** `id, customer_id, tier, start_date, expiry_date, benefits[], status`
**Response Fields (Plan):** `id, tier, price, benefits[], featured, active_members`

Garage owners can sell plans and manage members but cannot create/edit/delete tiers unless granted custom-plan access by Super Admin. Super Admin has full CRUD over the shared tiers plus the per-garage access toggle.

---

## 22a. COUPONS & CAMPAIGNS (4 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /coupons` | GET | List coupons/campaigns for the garage |
| `POST /coupons` | POST | Create coupon (code, description, discount, valid-until, applicable plan) |
| `PUT /coupons/{id}` | PUT | Edit coupon |
| `DELETE /coupons/{id}` | DELETE | Deactivate coupon |

**Response Fields:** `id, code, description, discount, valid_until, usage_count, usage_limit, applicable_plan, status`

Garage owners create and manage their own coupons/campaigns independently of the shared membership tiers.

---

## 23. CRM PIPELINE (2 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /crm/pipeline` | GET | Sales pipeline (stages with lead counts) |
| `POST /crm/pipeline/{id}/move-lead` | POST | Move lead between stages |

---

## 24. AI/AUTOMATION (2 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `POST /ai/generate-estimate` | POST | Auto-generate estimate from inspection |
| `POST /ai/recommend-service` | POST | Recommend next service based on vehicle history |

---

## 25. SUPER ADMIN (4 APIs)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /admin/users` | GET | List all users (role, branch, status) |
| `POST /admin/users` | POST | Create user with role & permissions |
| `PUT /admin/users/{id}` | PUT | Update user role/permissions |
| `DELETE /admin/users/{id}` | DELETE | Deactivate user |
| `POST /admin/backup` | POST | Trigger system backup |
| `GET /admin/system-health` | GET | Server status, database health |

Super Admin also owns the Membership Plans tab (see 22) and its per-garage custom-plan-access toggle.

---

## API RESPONSE STANDARD

```json
{
  "success": true,
  "data": { ... },
  "message": "Optional error/info message",
  "timestamp": "2026-09-08T12:34:56Z",
  "errors": { "field": ["error message"] }
}
```

**HTTP Status Codes:**
- `200` OK
- `201` Created
- `400` Bad Request
- `401` Unauthorized
- `403` Forbidden
- `404` Not Found
- `409` Conflict (duplicate)
- `500` Server Error

**Authentication:** `Authorization: Bearer {token}`

**Pagination:** `?page=1&limit=20&sort=created_at&order=desc`

---

## DATABASE ENTITIES (Core Schema)

**Master Data:** Users, Customers, Leads, Vehicles, VehicleManufacturers, VehicleModels, VehicleVariants, Staff, Branches, ServiceTypes, GarageServices

**Operational:** Appointments, CheckIns, WorkOrders, Tasks, Inspections, ChecklistItems

**Financial:** Estimates, Invoices, Payments, PurchaseOrders

**Inventory:** Parts, StockMovements, Suppliers

**Support:** Notifications, AuditLogs, Feedback, Settings, Memberships, MembershipPlans, MembershipPlanAccess, Coupons

**Analytics:** Reports, Metrics (cached)

---

## IMPLEMENTATION PRIORITIES

**Phase 1 (MVP):** Auth, Customers, Vehicles, Appointments, Check-in, Work Orders, Invoices, Payments

**Phase 2:** Inspections, Estimates, Inventory, Staff, Branches

**Phase 3:** Reports, Notifications, CRM, Feedback, Membership

**Phase 4:** AI, Audit, Advanced Analytics, Super Admin

---

## KEY INTEGRATIONS NEEDED

- **SMS/Email:** Appointment reminders, payment reminders, notifications
- **Payment Gateway:** Online payment processing
- **File Storage:** Inspection photos, documents (S3/CloudStorage)
- **Reporting Engine:** PDF generation, chart libraries
- **Queue System:** Async jobs (reports, emails, backups)
- **Real-time:** WebSocket for live bay status, work order updates
