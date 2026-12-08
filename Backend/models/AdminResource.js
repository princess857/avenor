import mongoose from "mongoose";

const adminResourceSchema = new mongoose.Schema(
  {
    kind: {
      type: String,
      required: true,
      enum: [
        "appointments",
        "patients",
        "doctors",
        "departments",
        "staff",
        "services",
        "facilities",
        "invoices",
        "notifications",
        "site_content",
        "activity_logs",
        "settings",
        "encounters",
        "prescriptions",
        "lab_orders",
        "radiology_orders",
        "wards",
        "beds",
        "admissions",
        "inventory_items",
        "stock_movements",
        "payroll_entries",
        "insurance_claims",
        "telemedicine_sessions",
        "staff_shifts",
        "leave_requests",
        "surgery_cases",
        "blood_bank_units",
        "medical_equipment",
      ],
    },
    id: { type: String, required: true },
  },
  {
    strict: false,
    timestamps: true,
    collection: "admin_resources",
  }
);

adminResourceSchema.index({ kind: 1, id: 1 }, { unique: true });
adminResourceSchema.index(
  { kind: 1, reference: 1 },
  { unique: true, partialFilterExpression: { kind: "stock_movements", reference: { $type: "string" } } }
);
adminResourceSchema.index(
  { kind: 1, medical_record_number: 1 },
  { unique: true, partialFilterExpression: { kind: "patients", medical_record_number: { $type: "string" } } }
);

export default mongoose.models.AdminResource ||
  mongoose.model("AdminResource", adminResourceSchema);
