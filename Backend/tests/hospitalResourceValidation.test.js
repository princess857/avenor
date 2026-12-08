import test from "node:test";
import assert from "node:assert/strict";
import {
  validateHospitalResource,
  validateHospitalResourceFields,
} from "../utils/hospitalResourceValidation.js";

test("validates clinical record requirements and controlled workflow transitions", () => {
  const labOrder = {
    patient_id: "patient-1",
    test_name: "Complete blood count",
    ordered_by: "Dr Example",
    status: "Ordered",
  };
  assert.equal(validateHospitalResource("lab_orders", labOrder), null);
  assert.match(
    validateHospitalResource("lab_orders", { ...labOrder, patient_id: "" }),
    /patient id is required/i,
  );
  assert.match(
    validateHospitalResource("lab_orders", { ...labOrder, status: "Verified" }, labOrder),
    /cannot change status/i,
  );
  assert.match(
    validateHospitalResource("lab_orders", { result: "Normal" }, { ...labOrder, status: "Verified" }),
    /locked/i,
  );
});

test("prevents changes to signed encounters and validates clinical values", () => {
  const signedEncounter = {
    patient_id: "patient-1",
    visit_date: "2026-12-08",
    provider_name: "Dr Example",
    visit_type: "Outpatient",
    status: "Signed",
  };
  assert.match(
    validateHospitalResource("encounters", { assessment: "Changed after signing" }, signedEncounter),
    /signed encounter content is locked/i,
  );
  assert.match(
    validateHospitalResource("encounters", {
      patient_id: "patient-1",
      visit_date: "2026-02-31",
      provider_name: "Dr Example",
      visit_type: "Outpatient",
    }),
    /valid yyyy-mm-dd/i,
  );
  assert.match(
    validateHospitalResource("encounters", {
      patient_id: "patient-1",
      visit_date: "2026-12-08",
      provider_name: "Dr Example",
      visit_type: "Outpatient",
      oxygen_saturation: -1,
    }),
    /non-negative number/i,
  );
});

test("validates payroll arithmetic, stock movements, and secure meeting URLs", () => {
  assert.match(
    validateHospitalResource("payroll_entries", {
      staff_id: "staff-1",
      pay_period: "2026-12",
      gross_amount: 100,
      deductions: 101,
    }),
    /deductions cannot exceed gross pay/i,
  );
  assert.match(
    validateHospitalResource("stock_movements", {
      item_id: "item-1",
      movement_type: "Receipt",
      quantity: 0,
      reference: "PO-1",
    }),
    /greater than zero/i,
  );
  assert.match(
    validateHospitalResource("telemedicine_sessions", {
      patient_id: "patient-1",
      provider_name: "Dr Example",
      scheduled_at: "2026-12-08T12:00",
      appointment_id: "appointment-1",
      meeting_url: "http://example.test/meeting",
    }),
    /must use https/i,
  );
});

test("requires bed assignment and rejects unsupported clinical record fields", () => {
  assert.match(
    validateHospitalResource("admissions", {
      patient_id: "patient-1",
      admission_date: "2026-12-08",
      attending_clinician: "Dr Example",
      status: "Admitted",
    }),
    /bed id is required/i,
  );
  assert.match(
    validateHospitalResourceFields("encounters", {
      patient_id: "patient-1",
      diagnosis: "Example",
      portal_user_id: "user-1",
    }),
    /not a supported field/i,
  );
  assert.equal(
    validateHospitalResourceFields("encounters", {
      patient_id: "patient-1",
      diagnosis: "Example",
      status: "Draft",
    }),
    null,
  );
});

test("validates appointment decisions, visit format, and the admin scheduling fields", () => {
  const pendingAppointment = {
    patient_name: "Patient Example",
    email: "patient@example.test",
    phone: "555-0100",
    department: "Cardiology",
    appointment_date: "2099-12-08",
    type: "Virtual",
    status: "Pending",
  };
  assert.match(
    validateHospitalResource("appointments", { status: "Approved" }, pendingAppointment),
    /set the appointment date and time/i,
  );
  assert.equal(
    validateHospitalResource("appointments", {
      status: "Approved",
      appointment_time: "09:30",
    }, pendingAppointment),
    null,
  );
  assert.match(
    validateHospitalResource("appointments", { type: "Online" }, pendingAppointment),
    /in-person or virtual/i,
  );
  assert.match(
    validateHospitalResource("appointments", { status: "Completed" }, pendingAppointment),
    /cannot change status/i,
  );
  assert.equal(
    validateHospitalResourceFields("appointments", {
      type: "Virtual",
      status: "Approved",
      appointment_date: "2099-12-08",
      appointment_time: "09:30",
    }),
    null,
  );
  assert.equal(
    validateHospitalResource("telemedicine_sessions", {
      patient_email: "patient@example.test",
      appointment_id: "appointment-1",
      provider_name: "Hospital clinical team",
      scheduled_at: "2099-12-08T09:30",
      status: "Scheduled",
    }),
    null,
  );
});
