import mongoose from "mongoose";

const walletSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "global" },
    appointmentFeeKobo: { type: Number, required: true, min: 0, default: 0 },
    cardFeeKobo: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true, collection: "wallet_settings" }
);

export default mongoose.models.WalletSettings ||
  mongoose.model("WalletSettings", walletSettingsSchema);
