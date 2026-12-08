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

export default mongoose.models.AdminResource ||
  mongoose.model("AdminResource", adminResourceSchema);
