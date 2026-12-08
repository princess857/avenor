const modulePolicies = {
  appointments: {
    required: ["patient_name", "email", "phone", "department", "appointment_date", "type"],
    statuses: ["Pending", "Approved", "Rejected", "Scheduled", "Completed", "Cancelled"],
    transitions: {
      Pending: ["Approved", "Rejected", "Scheduled", "Cancelled"],
      Approved: ["Scheduled", "Completed", "Cancelled"],
      Scheduled: ["Completed", "Cancelled"],
      Rejected: [],
      Completed: [],
      Cancelled: [],
    },
    terminal: ["Rejected", "Completed", "Cancelled"],
  },
  encounters: {
    required: ["patient_id", "visit_date", "provider_name", "visit_type"],
    statuses: ["Draft", "In Progress", "Signed", "Cancelled"],
    transitions: {
      Draft: ["In Progress", "Cancelled"],
      "In Progress": ["Signed", "Cancelled"],
      Signed: [],
      Cancelled: [],
    },
    terminal: ["Signed", "Cancelled"],
  },
  prescriptions: {
    required: ["patient_id", "inventory_item_id", "medication_name", "dose", "route", "frequency", "quantity", "prescriber_name"],
    statuses: ["Draft", "Ordered", "Dispensed", "Cancelled"],
    transitions: {
      Draft: ["Ordered", "Cancelled"],
      Ordered: ["Dispensed", "Cancelled"],
      Dispensed: [],
      Cancelled: [],
    },
    terminal: ["Dispensed", "Cancelled"],
  },
  lab_orders: {
    required: ["patient_id", "test_name", "ordered_by"],
    statuses: ["Ordered", "Collected", "Processing", "Resulted", "Verified", "Cancelled"],
    transitions: {
      Ordered: ["Collected", "Cancelled"],
      Collected: ["Processing", "Cancelled"],
      Processing: ["Resulted", "Cancelled"],
      Resulted: ["Verified", "Cancelled"],
      Verified: [],
      Cancelled: [],
    },
    terminal: ["Verified", "Cancelled"],
  },
  radiology_orders: {
    required: ["patient_id", "exam_name", "modality", "ordered_by"],
    statuses: ["Ordered", "Scheduled", "In Progress", "Reported", "Verified", "Cancelled"],
    transitions: {
      Ordered: ["Scheduled", "Cancelled"],
      Scheduled: ["In Progress", "Cancelled"],
      "In Progress": ["Reported", "Cancelled"],
      Reported: ["Verified", "Cancelled"],
      Verified: [],
      Cancelled: [],
    },
    terminal: ["Verified", "Cancelled"],
  },
  admissions: {
    required: ["patient_id", "bed_id", "admission_date", "attending_clinician"],
    statuses: ["Admitted", "Transferred", "Discharged", "Cancelled"],
    transitions: {
      Admitted: ["Transferred", "Discharged", "Cancelled"],
      Transferred: ["Transferred", "Discharged"],
      Discharged: [],
      Cancelled: [],
    },
    terminal: ["Discharged", "Cancelled"],
  },
  wards: {
    required: ["name", "department", "bed_capacity"],
    statuses: ["Open", "Closed", "Maintenance"],
  },
  beds: {
    required: ["ward", "bed_number"],
    statuses: ["Available", "Occupied", "Cleaning", "Maintenance"],
  },
  inventory_items: {
    required: ["sku", "name", "category", "stock_type", "unit"],
    statuses: ["Active", "Inactive"],
  },
  stock_movements: {
    required: ["item_id", "movement_type", "quantity", "reference"],
    statuses: ["Recorded"],
    terminal: ["Recorded"],
  },
  payroll_entries: {
    required: ["staff_id", "pay_period", "gross_amount", "deductions"],
    statuses: ["Draft", "Approved", "Exported", "Cancelled"],
    transitions: {
      Draft: ["Approved", "Cancelled"],
      Approved: ["Exported", "Cancelled"],
      Exported: [],
      Cancelled: [],
    },
    terminal: ["Exported", "Cancelled"],
  },
  insurance_claims: {
    required: ["patient_id", "payer", "policy_number", "invoice_id", "amount"],
    statuses: ["Draft", "Submitted", "Approved", "Rejected", "Paid", "Cancelled"],
    transitions: {
      Draft: ["Submitted", "Cancelled"],
      Submitted: ["Approved", "Rejected", "Cancelled"],
      Approved: ["Paid", "Rejected"],
      Rejected: ["Submitted"],
      Paid: [],
      Cancelled: [],
    },
    terminal: ["Paid", "Cancelled"],
  },
  telemedicine_sessions: {
    required: ["provider_name", "scheduled_at", "appointment_id"],
    statuses: ["Scheduled", "Waiting", "In Progress", "Completed", "Cancelled"],
    transitions: {
      Scheduled: ["Waiting", "Cancelled"],
      Waiting: ["In Progress", "Cancelled"],
      "In Progress": ["Completed", "Cancelled"],
      Completed: [],
      Cancelled: [],
    },
    terminal: ["Completed", "Cancelled"],
  },
  staff_shifts: {
    required: ["staff_id", "shift_date", "start_time", "end_time"],
    statuses: ["Scheduled", "Completed", "Cancelled"],
    transitions: {
      Scheduled: ["Completed", "Cancelled"],
      Completed: [],
      Cancelled: [],
    },
    terminal: ["Completed", "Cancelled"],
  },
  leave_requests: {
    required: ["staff_id", "leave_type", "start_date", "end_date"],
    statuses: ["Pending", "Approved", "Denied", "Cancelled"],
    transitions: {
      Pending: ["Approved", "Denied", "Cancelled"],
      Approved: ["Cancelled"],
      Denied: [],
      Cancelled: [],
    },
    terminal: ["Denied", "Cancelled"],
  },
  surgery_cases: {
    required: ["patient_id", "procedure_name", "scheduled_at", "lead_surgeon"],
    statuses: ["Requested", "Scheduled", "Pre-op", "In Progress", "Recovery", "Completed", "Cancelled"],
    transitions: {
      Requested: ["Scheduled", "Cancelled"],
      Scheduled: ["Pre-op", "Cancelled"],
      "Pre-op": ["In Progress", "Cancelled"],
      "In Progress": ["Recovery"],
      Recovery: ["Completed"],
      Completed: [],
      Cancelled: [],
    },
    terminal: ["Completed", "Cancelled"],
  },
  blood_bank_units: {
    required: ["unit_number", "blood_group", "component", "expiry_date"],
    statuses: ["Available", "Reserved", "Issued", "Quarantined", "Expired", "Discarded"],
    transitions: {
      Available: ["Reserved", "Quarantined", "Expired", "Discarded"],
      Reserved: ["Available", "Issued", "Quarantined", "Expired"],
      Issued: [],
      Quarantined: ["Available", "Discarded"],
      Expired: ["Discarded"],
      Discarded: [],
    },
    terminal: ["Issued", "Discarded"],
  },
  medical_equipment: {
    required: ["asset_tag", "name", "department"],
    statuses: ["Available", "In Use", "Maintenance", "Retired"],
    transitions: {
      Available: ["In Use", "Maintenance", "Retired"],
      "In Use": ["Available", "Maintenance", "Retired"],
      Maintenance: ["Available", "Retired"],
      Retired: [],
    },
    terminal: ["Retired"],
  },
};

const moduleFields = {
  appointments: [
    "patient_id", "patient_name", "patient_email", "email", "phone", "date_of_birth", "gender",
    "department", "specialty", "doctor_name", "service_name", "appointment_date", "appointment_time",
    "type", "reason", "message", "consent", "status",
  ],
  encounters: [
    "patient_id", "visit_date", "provider_name", "visit_type", "chief_complaint", "history",
    "examination", "diagnosis", "diagnosis_code", "plan", "temperature_c", "systolic_bp",
    "diastolic_bp", "pulse", "respiratory_rate", "oxygen_saturation", "weight_kg",
    "height_cm", "pain_score", "status",
  ],
  prescriptions: [
    "patient_id", "encounter_id", "inventory_item_id", "dose", "route", "frequency",
    "duration", "quantity", "refills", "prescriber_name", "pharmacist_name", "instructions", "status",
  ],
  lab_orders: [
    "patient_id", "encounter_id", "test_name", "specimen", "priority", "ordered_by", "result",
    "result_unit", "reference_range", "verified_by", "status",
  ],
  radiology_orders: [
    "patient_id", "encounter_id", "exam_name", "modality", "body_site", "clinical_indication",
    "priority", "ordered_by", "report", "verified_by", "status",
  ],
  admissions: [
    "patient_id", "bed_id", "transfer_bed_id", "admission_date", "attending_clinician",
    "admission_diagnosis", "discharge_summary", "status",
  ],
  wards: ["name", "department", "bed_capacity", "ward_type", "status"],
  beds: ["ward", "bed_number", "bed_type", "status"],
  inventory_items: [
    "sku", "name", "category", "stock_type", "unit", "stock_quantity", "reorder_level",
    "batch_number", "expiry_date", "supplier", "location", "status",
  ],
  stock_movements: [
    "item_id", "item_name", "movement_type", "quantity", "reference", "source_location",
    "destination_location", "notes", "status",
  ],
  payroll_entries: [
    "staff_id", "pay_period", "gross_amount", "deductions", "allowances", "net_amount", "notes", "status",
  ],
  insurance_claims: [
    "patient_id", "payer", "policy_number", "invoice_id", "amount", "submitted_at",
    "response_reference", "notes", "status",
  ],
  telemedicine_sessions: ["patient_id", "patient_email", "patient_name", "appointment_id", "provider_name", "scheduled_at", "meeting_url", "status"],
  staff_shifts: ["staff_id", "shift_date", "start_time", "end_time", "department", "status"],
  leave_requests: ["staff_id", "leave_type", "start_date", "end_date", "reason", "status"],
  surgery_cases: [
    "patient_id", "procedure_name", "scheduled_at", "lead_surgeon", "anaesthesia_plan", "theatre", "status",
  ],
  blood_bank_units: ["unit_number", "blood_group", "component", "expiry_date", "donor_reference", "status"],
  medical_equipment: [
    "asset_tag", "name", "department", "serial_number", "last_maintenance", "next_maintenance", "status",
  ],
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const defaultStatuses = {
  appointments: "Pending",
  encounters: "Draft",
  prescriptions: "Draft",
  lab_orders: "Ordered",
  radiology_orders: "Ordered",
  admissions: "Admitted",
  wards: "Open",
  beds: "Available",
  inventory_items: "Active",
  stock_movements: "Recorded",
  payroll_entries: "Draft",
  insurance_claims: "Draft",
  telemedicine_sessions: "Scheduled",
  staff_shifts: "Scheduled",
  leave_requests: "Pending",
  surgery_cases: "Requested",
  blood_bank_units: "Available",
  medical_equipment: "Available",
};
const initialStatuses = {
  appointments: ["Pending"],
  encounters: ["Draft"],
  prescriptions: ["Draft"],
  lab_orders: ["Ordered"],
  radiology_orders: ["Ordered"],
  admissions: ["Admitted"],
  wards: ["Open"],
  beds: ["Available"],
  inventory_items: ["Active"],
  stock_movements: ["Recorded"],
  payroll_entries: ["Draft"],
  insurance_claims: ["Draft"],
  telemedicine_sessions: ["Scheduled"],
  staff_shifts: ["Scheduled"],
  leave_requests: ["Pending"],
  surgery_cases: ["Requested"],
  blood_bank_units: ["Available"],
  medical_equipment: ["Available"],
};
const positiveNumberFields = new Set([
  "amount", "bed_capacity", "quantity", "gross_amount", "deductions",
  "stock_quantity", "reorder_level", "refills", "allowances",
]);
const numericFields = new Set(["temperature_c", "systolic_bp", "diastolic_bp", "pulse", "respiratory_rate", "oxygen_saturation", "weight_kg", "height_cm", "pain_score"]);

export const isHospitalResource = (resource) => Object.hasOwn(modulePolicies, resource);
export const defaultHospitalStatus = (resource) => defaultStatuses[resource];
export const validateHospitalResourceFields = (resource, data) => {
  const allowedFields = moduleFields[resource];
  if (!allowedFields) return null;
  const unsupportedField = Object.keys(data).find((field) => field !== "id" && !allowedFields.includes(field));
  return unsupportedField
    ? `${unsupportedField.replaceAll("_", " ")} is not a supported field for ${resource.replaceAll("_", " ")}.`
    : null;
};

export const validateHospitalResource = (resource, data, current = null) => {
  const policy = modulePolicies[resource];
  if (!policy) return null;

  for (const field of policy.required) {
    const value = data[field] ?? current?.[field];
    if (typeof value !== "string" && typeof value !== "number") {
      return `${field.replaceAll("_", " ")} is required.`;
    }
    if (String(value).trim() === "") return `${field.replaceAll("_", " ")} is required.`;
  }

  for (const [field, value] of Object.entries(data)) {
    if (typeof value === "string" && value.length > 10000) {
      return `${field.replaceAll("_", " ")} exceeds the maximum length.`;
    }
    if (positiveNumberFields.has(field) && value !== undefined &&
      (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      return `${field.replaceAll("_", " ")} must be a non-negative number.`;
    }
    if (numericFields.has(field) && value !== undefined &&
      value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      return `${field.replaceAll("_", " ")} must be a non-negative number.`;
    }
    if (["visit_date", "admission_date", "shift_date", "start_date", "end_date", "expiry_date", "date_of_birth", "appointment_date"].includes(field) && value) {
      const parsedDate = new Date(`${value}T00:00:00Z`);
      if (!datePattern.test(String(value)) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== value) {
        return `${field.replaceAll("_", " ")} must be a valid YYYY-MM-DD date.`;
      }
    }
    if (field === "pay_period" && value && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(value))) {
      return "Pay period must use the YYYY-MM format.";
    }
    if (field === "appointment_time" && value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value))) {
      return "Appointment time must use the 24-hour HH:mm format.";
    }
    if (field === "scheduled_at" && value && Number.isNaN(Date.parse(String(value)))) {
      return `${field.replaceAll("_", " ")} must be a valid date and time.`;
    }
    if (field === "meeting_url" && value) {
      try {
        const url = new URL(value);
        if (url.protocol !== "https:") return "Meeting URL must use HTTPS.";
      } catch {
        return "Meeting URL must be a valid HTTPS URL.";
      }
    }
  }

  if (data.status !== undefined && !policy.statuses.includes(data.status)) {
    return `Status must be one of: ${policy.statuses.join(", ")}.`;
  }
  if (!current && data.status && !initialStatuses[resource].includes(data.status)) {
    return `${resource.replaceAll("_", " ")} must start in ${initialStatuses[resource].join(" or ")} status.`;
  }

  if (current && policy.transitions && data.status && data.status !== current.status) {
    if (!policy.transitions[current.status]?.includes(data.status)) {
      return `Cannot change status from ${current.status} to ${data.status}.`;
    }
  }

  if (current?.status === "Signed" && Object.keys(data).some((field) => field !== "status")) {
    return "Signed encounter content is locked; document a new encounter for follow-up care.";
  }
  if (current && policy.terminal?.includes(current.status)) {
    return `${resource.replaceAll("_", " ")} records in ${current.status} status are locked.`;
  }

  if (resource === "payroll_entries") {
    const gross = Number(data.gross_amount ?? current?.gross_amount);
    const deductions = Number(data.deductions ?? current?.deductions);
    if (Number.isFinite(gross) && Number.isFinite(deductions) && deductions > gross) {
      return "Deductions cannot exceed gross pay.";
    }
  }

  if (resource === "appointments") {
    const email = data.email ?? current?.email;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
      return "Enter a valid patient email address.";
    }
    const type = data.type ?? current?.type ?? "In-person";
    if (!["In-person", "Virtual"].includes(type)) {
      return "Appointment type must be In-person or Virtual.";
    }
    const status = data.status ?? current?.status ?? "Pending";
    if (["Approved", "Scheduled"].includes(status)) {
      const appointmentDate = data.appointment_date ?? current?.appointment_date;
      const appointmentTime = data.appointment_time ?? current?.appointment_time;
      if (!appointmentDate || !appointmentTime) {
        return "Set the appointment date and time before approving or scheduling the request.";
      }
      if (appointmentDate < new Date().toISOString().slice(0, 10)) {
        return "Approved appointment dates cannot be in the past.";
      }
    }
  }

  if (resource === "telemedicine_sessions" && !(data.patient_id ?? current?.patient_id) &&
      !(data.patient_email ?? current?.patient_email)) {
    return "A patient record or patient email is required.";
  }

  if (resource === "inventory_items") {
    const stock = Number(data.stock_quantity ?? current?.stock_quantity ?? 0);
    const reorder = Number(data.reorder_level ?? current?.reorder_level ?? 0);
    if (stock < 0 || reorder < 0) return "Stock and reorder levels cannot be negative.";
  }

  if (resource === "stock_movements" && Number(data.quantity ?? current?.quantity) <= 0) {
    return "Stock movement quantity must be greater than zero.";
  }
  if (resource === "wards" && !Number.isInteger(Number(data.bed_capacity ?? current?.bed_capacity))) {
    return "Bed capacity must be a whole number.";
  }
  if (resource === "leave_requests") {
    const startDate = data.start_date ?? current?.start_date;
    const endDate = data.end_date ?? current?.end_date;
    if (startDate && endDate && startDate > endDate) return "Leave end date cannot be before its start date.";
  }
  if (resource === "encounters") {
    const oxygenSaturation = Number(data.oxygen_saturation ?? current?.oxygen_saturation);
    const painScore = Number(data.pain_score ?? current?.pain_score);
    if (data.oxygen_saturation !== undefined && oxygenSaturation > 100) return "Oxygen saturation cannot exceed 100%.";
    if (data.pain_score !== undefined && painScore > 10) return "Pain score must be between 0 and 10.";
  }

  return null;
};
