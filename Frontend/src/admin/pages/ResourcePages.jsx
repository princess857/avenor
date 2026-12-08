import ResourceManager from './ResourceManager'
import { resourceDefinitions } from './resourceDefinitions'

export function Patients() {
  return <ResourceManager resource="patients" {...resourceDefinitions.patients} />
}

export function Appointments() {
  return <ResourceManager resource="appointments" {...resourceDefinitions.appointments} />
}

export function AdminDoctors() {
  return <ResourceManager resource="doctors" {...resourceDefinitions.doctors} />
}

export function AdminDepartments() {
  return <ResourceManager resource="departments" {...resourceDefinitions.departments} />
}

export function Staff() {
  return <ResourceManager resource="staff" {...resourceDefinitions.staff} />
}

export function AdminServices() {
  return <ResourceManager resource="services" {...resourceDefinitions.services} />
}

export function Facilities() {
  return <ResourceManager resource="facilities" {...resourceDefinitions.facilities} />
}

export function WebsiteContent() {
  return <ResourceManager resource="site_content" {...resourceDefinitions.site_content} />
}

export function Billing() {
  return <ResourceManager resource="invoices" {...resourceDefinitions.invoices} />
}

export function Encounters() {
  return <ResourceManager resource="encounters" {...resourceDefinitions.encounters} />
}

export function Prescriptions() {
  return <ResourceManager resource="prescriptions" {...resourceDefinitions.prescriptions} />
}

export function LabOrders() {
  return <ResourceManager resource="lab_orders" {...resourceDefinitions.lab_orders} />
}

export function RadiologyOrders() {
  return <ResourceManager resource="radiology_orders" {...resourceDefinitions.radiology_orders} />
}

export function Wards() {
  return <ResourceManager resource="wards" {...resourceDefinitions.wards} />
}

export function Beds() {
  return <ResourceManager resource="beds" {...resourceDefinitions.beds} />
}

export function Admissions() {
  return <ResourceManager resource="admissions" {...resourceDefinitions.admissions} />
}

export function InventoryItems() {
  return <ResourceManager resource="inventory_items" {...resourceDefinitions.inventory_items} />
}

export function StockMovements() {
  return <ResourceManager resource="stock_movements" {...resourceDefinitions.stock_movements} />
}

export function PayrollEntries() {
  return <ResourceManager resource="payroll_entries" {...resourceDefinitions.payroll_entries} />
}

export function InsuranceClaims() {
  return <ResourceManager resource="insurance_claims" {...resourceDefinitions.insurance_claims} />
}

export function TelemedicineSessions() {
  return <ResourceManager resource="telemedicine_sessions" {...resourceDefinitions.telemedicine_sessions} />
}

export function StaffShifts() {
  return <ResourceManager resource="staff_shifts" {...resourceDefinitions.staff_shifts} />
}

export function LeaveRequests() {
  return <ResourceManager resource="leave_requests" {...resourceDefinitions.leave_requests} />
}

export function SurgeryCases() {
  return <ResourceManager resource="surgery_cases" {...resourceDefinitions.surgery_cases} />
}

export function BloodBankUnits() {
  return <ResourceManager resource="blood_bank_units" {...resourceDefinitions.blood_bank_units} />
}

export function MedicalEquipment() {
  return <ResourceManager resource="medical_equipment" {...resourceDefinitions.medical_equipment} />
}
