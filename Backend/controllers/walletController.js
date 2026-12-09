import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import AdminResource from "../models/AdminResource.js";
import WalletAccount from "../models/WalletAccount.js";
import WalletSettings from "../models/WalletSettings.js";
import WalletTransaction from "../models/WalletTransaction.js";

const PAYSTACK_URL = "https://api.paystack.co";

const apiError = (statusCode, message) => Object.assign(new Error(message), { statusCode });

const getPaymentLimit = (name, fallback) => {
  const configured = process.env[name];
  const limit = configured === undefined ? fallback : Number(configured);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw apiError(503, `${name} must be a positive integer number of kobo.`);
  }
  return limit;
};

export const parseAmountToKobo = (value) => {
  const match = /^(0|[1-9]\d{0,8})(?:\.(\d{1,2}))?$/.exec(String(value ?? "").trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const fractional = Number((match[2] || "").padEnd(2, "0"));
  const amountKobo = whole * 100 + fractional;
  return Number.isSafeInteger(amountKobo) && amountKobo > 0 ? amountKobo : null;
};

const getConfiguredFees = async () => {
  const settings = await WalletSettings.findOne({ key: "global" }).lean();
  return {
    appointmentFeeKobo: settings?.appointmentFeeKobo || 0,
    cardFeeKobo: settings?.cardFeeKobo || 0,
  };
};

const isValidDateOnly = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const getPublicWalletFees = async (req, res, next) => {
  try {
    return res.json({ data: await getConfiguredFees() });
  } catch (error) {
    return next(error);
  }
};

export const getAdminWalletSettings = async (req, res, next) => {
  try {
    return res.json({ data: await getConfiguredFees() });
  } catch (error) {
    return next(error);
  }
};

export const updateAdminWalletSettings = async (req, res, next) => {
  try {
    const appointmentFeeKobo = parseAmountToKobo(req.body.appointmentFee);
    const cardFeeKobo = parseAmountToKobo(req.body.cardFee);
    if (!appointmentFeeKobo || !cardFeeKobo) {
      return res.status(400).json({ message: "Set both fees to a valid amount greater than NGN 0.00." });
    }
    const maxPaystackAmountKobo = getPaymentLimit("PAYSTACK_MAX_TOPUP_KOBO", 1_000_000_000);
    if (appointmentFeeKobo > maxPaystackAmountKobo) {
      return res.status(400).json({ message: "The appointment fee exceeds the configured Paystack transaction limit." });
    }
    if (cardFeeKobo > maxPaystackAmountKobo) {
      return res.status(400).json({ message: "The payment card fee exceeds the configured Paystack transaction limit." });
    }

    const settings = await WalletSettings.findOneAndUpdate(
      { key: "global" },
      { $set: { appointmentFeeKobo, cardFeeKobo } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    return res.json({
      message: "Patient payment fees saved.",
      data: {
        appointmentFeeKobo: settings.appointmentFeeKobo,
        cardFeeKobo: settings.cardFeeKobo,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const verifyPaystackWebhookSignature = (rawBody, signature, secret) => {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== "string" || !secret) return false;
  if (!/^[a-f\d]{128}$/i.test(signature)) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
};

const paystackSecret = () => {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  const environment = process.env.PAYSTACK_ENVIRONMENT || "test";
  if (!secret) {
    throw apiError(503, "Online payments are not configured.");
  }
  if (!["test", "live"].includes(environment)) {
    throw apiError(503, "PAYSTACK_ENVIRONMENT must be set to test or live.");
  }
  const expectedPrefix = environment === "test" ? "sk_test_" : "sk_live_";
  if (!secret.startsWith(expectedPrefix)) {
    throw apiError(503, `The Paystack secret key does not match the configured ${environment} environment.`);
  }
  return secret;
};

const paystackRequest = async (endpoint, body) => {
  const secret = paystackSecret();
  let response;
  try {
    response = await fetch(`${PAYSTACK_URL}${endpoint}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${secret}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    console.error("Paystack request failed:", error.message);
    throw apiError(502, "The payment provider could not be reached.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw apiError(502, "The payment provider returned an invalid response.");
  }
  if (!response.ok || !result || result.status !== true) {
    console.error("Paystack returned an unsuccessful response:", response.status);
    throw apiError(502, "The payment provider could not process the request.");
  }
  return result.data;
};

const withWalletTransaction = async (callback) => {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => callback(session));
  } catch (error) {
    if (error.code === 20 || /transactions are only allowed on a replica set/i.test(error.message)) {
      throw apiError(503, "Wallet operations require MongoDB replica-set transaction support.");
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

const verifyPaystackReference = async (reference, transaction) => {
  const providerTransaction = await paystackRequest(
    `/transaction/verify/${encodeURIComponent(reference)}`
  );
  if (
    providerTransaction.reference !== reference ||
    providerTransaction.amount !== transaction.amountKobo ||
    providerTransaction.currency !== "NGN"
  ) {
    throw apiError(409, "The payment details do not match this wallet transaction.");
  }
  return providerTransaction;
};

const settleTopup = async (reference, providerTransaction) => withWalletTransaction(async (session) => {
  const transaction = await WalletTransaction.findOne({ reference }).session(session);
  if (!transaction || transaction.type !== "topup") {
    throw apiError(404, "Wallet top-up was not found.");
  }
  if (transaction.status === "succeeded") {
    return { transaction: transaction.toObject(), alreadyProcessed: true };
  }
  if (transaction.status !== "pending") {
    throw apiError(409, "This wallet top-up is no longer pending.");
  }
  if (
    providerTransaction.status !== "success" ||
    providerTransaction.reference !== transaction.reference ||
    providerTransaction.amount !== transaction.amountKobo ||
    providerTransaction.currency !== "NGN"
  ) {
    throw apiError(409, "The payment has not been verified as successful.");
  }

  transaction.status = "succeeded";
  transaction.providerTransactionId = String(providerTransaction.id);
  await transaction.save({ session });

  const account = await WalletAccount.findByIdAndUpdate(
    transaction.account,
    { $inc: { balanceKobo: transaction.amountKobo } },
    { new: true, session }
  );
  if (!account) throw apiError(404, "The wallet account for this top-up no longer exists.");

  return {
    transaction: transaction.toObject(),
    balanceKobo: account.balanceKobo,
    alreadyProcessed: false,
  };
});

const findPatientRecord = async (patientRecordId) => {
  const query = { kind: "patients" };
  if (mongoose.isValidObjectId(patientRecordId)) {
    query.$or = [{ _id: patientRecordId }, { id: patientRecordId }];
  } else {
    query.id = patientRecordId;
  }
  return AdminResource.findOne(query).lean();
};

const settleCardPurchase = async (reference, providerTransaction) => withWalletTransaction(async (session) => {
  const transaction = await WalletTransaction.findOne({ reference, type: "card_purchase" }).session(session);
  if (!transaction) throw apiError(404, "Patient card purchase was not found.");
  if (transaction.status === "succeeded") {
    const account = await WalletAccount.findById(transaction.account).session(session).lean();
    return { transaction: transaction.toObject(), account, alreadyProcessed: true };
  }
  if (transaction.status !== "pending") {
    throw apiError(409, "This patient card purchase is no longer pending.");
  }
  if (
    providerTransaction.status !== "success" ||
    providerTransaction.reference !== transaction.reference ||
    providerTransaction.amount !== transaction.amountKobo ||
    providerTransaction.currency !== "NGN"
  ) {
    throw apiError(409, "The card purchase has not been verified as successful.");
  }
  let account = await WalletAccount.findOne({ patientRecordId: transaction.patientRecordId }).session(session);
  if (!account) {
    [account] = await WalletAccount.create([{
      patientRecordId: transaction.patientRecordId,
      cardNumber: `AVH-${randomBytes(12).toString("hex").toUpperCase()}`,
    }], { session });
  }
  transaction.account = account._id;
  transaction.status = "succeeded";
  transaction.providerTransactionId = String(providerTransaction.id);
  transaction.checkoutUrl = undefined;
  await transaction.save({ session });

  return {
    transaction: transaction.toObject(),
    account: account.toObject(),
    alreadyProcessed: false,
  };
});

const settleAppointmentPayment = async (reference, providerTransaction) => withWalletTransaction(async (session) => {
  const transaction = await WalletTransaction.findOne({
    reference,
    type: "appointment_payment",
    provider: "paystack",
  }).session(session);
  if (!transaction) throw apiError(404, "Appointment payment was not found.");
  if (transaction.status === "succeeded") {
    const [appointment, patient] = await Promise.all([
      AdminResource.findOne({ kind: "appointments", id: transaction.appointmentId }).session(session).lean(),
      findPatientRecord(transaction.patientRecordId),
    ]);
    if (!appointment || !patient) {
      throw apiError(500, "The completed appointment payment record could not be loaded.");
    }
    return {
      transaction: transaction.toObject(),
      appointment,
      patient,
      alreadyProcessed: true,
    };
  }
  if (transaction.status !== "pending") {
    throw apiError(409, "This appointment payment is no longer pending.");
  }
  if (
    providerTransaction.status !== "success" ||
    providerTransaction.reference !== transaction.reference ||
    providerTransaction.amount !== transaction.amountKobo ||
    providerTransaction.currency !== "NGN"
  ) {
    throw apiError(409, "The appointment payment has not been verified as successful.");
  }

  const details = transaction.appointmentData;
  const portalUserId = transaction.portalUserId;
  if (!details || !portalUserId) {
    throw apiError(500, "The appointment payment is missing its patient details.");
  }

  let patient = await AdminResource.findOne({
    kind: "patients",
    portal_user_id: portalUserId,
    email: details.email,
  }).session(session);
  if (!patient) {
    const possibleMatches = await AdminResource.find({
      kind: "patients",
      email: details.email,
      date_of_birth: details.dob,
    }).limit(2).session(session);
    if (possibleMatches.length > 1) {
      throw apiError(409, "Patient records need hospital review before this appointment can be completed.");
    }
    if (possibleMatches.length === 1) {
      patient = possibleMatches[0];
      if (patient.portal_user_id && patient.portal_user_id !== portalUserId) {
        throw apiError(409, "This patient record is linked to another portal account.");
      }
      patient.portal_user_id = portalUserId;
      if (!patient.medical_record_number) {
        patient.medical_record_number = `AVH-MRN-${randomBytes(6).toString("hex").toUpperCase()}`;
      }
      await patient.save({ session });
    } else {
      const patientId = new mongoose.Types.ObjectId().toString();
      const [createdPatient] = await AdminResource.create([{
        kind: "patients",
        id: patientId,
        name: details.name,
        email: details.email,
        phone: details.phone,
        date_of_birth: details.dob,
        gender: details.gender,
        medical_record_number: `AVH-MRN-${randomBytes(6).toString("hex").toUpperCase()}`,
        portal_user_id: portalUserId,
        created_by: "patient-portal-payment",
      }], { session });
      patient = createdPatient;
    }
  }
  if (!patient.medical_record_number) {
    patient.medical_record_number = `AVH-MRN-${randomBytes(6).toString("hex").toUpperCase()}`;
    await patient.save({ session });
  }

  const patientRecordId = String(patient.id || patient._id);
  const appointmentId = `APT-${randomBytes(12).toString("hex").toUpperCase()}`;
  const invoiceId = `INV-${randomBytes(8).toString("hex").toUpperCase()}`;
  const description = `Appointment fee - ${details.dept}`.slice(0, 250);
  const [appointment] = await AdminResource.create([{
    kind: "appointments",
    id: appointmentId,
    patient_name: details.name,
    patient: details.name,
    email: details.email,
    patient_id: patientRecordId,
    portal_user_id: portalUserId,
    phone: details.phone,
    date_of_birth: details.dob,
    gender: details.gender,
    department: details.dept,
    specialty: details.dept,
    doctor_name: details.doctor,
    service_name: details.service,
    appointment_date: details.date,
    appointment_time: details.time,
    type: details.type,
    reason: details.reason,
    message: details.message,
    appointment_fee_kobo: transaction.amountKobo,
    consent: true,
    status: "Pending",
  }], { session });
  await AdminResource.create([{
    kind: "invoices",
    id: invoiceId,
    patient_name: details.name,
    patient_id: patientRecordId,
    patient_email: details.email,
    service_name: description,
    amount: transaction.amountKobo / 100,
    amountKobo: transaction.amountKobo,
    invoice_date: new Date().toISOString().slice(0, 10),
    status: "Paid",
    payment_method: "paystack",
    payment_reference: transaction.reference,
    paid_at: new Date().toISOString(),
  }], { session });

  transaction.patientRecordId = patientRecordId;
  transaction.status = "succeeded";
  transaction.appointmentId = appointmentId;
  transaction.invoiceId = invoiceId;
  transaction.providerTransactionId = String(providerTransaction.id);
  transaction.appointmentData = undefined;
  transaction.checkoutUrl = undefined;
  await transaction.save({ session });

  return {
    transaction: transaction.toObject(),
    appointment: appointment.toObject(),
    patient: patient.toObject(),
    alreadyProcessed: false,
  };
});

const settlePaystackTransaction = (reference, providerTransaction, type) => {
  if (type === "topup") return settleTopup(reference, providerTransaction);
  if (type === "card_purchase") return settleCardPurchase(reference, providerTransaction);
  if (type === "appointment_payment") return settleAppointmentPayment(reference, providerTransaction);
  throw apiError(400, "Unsupported payment transaction type.");
};

const getPaymentReceipt = async (transaction, account) => {
  const patient = await findPatientRecord(transaction.patientRecordId);
  return {
    transaction: {
      reference: transaction.reference,
      type: transaction.type,
      status: transaction.status,
      description: transaction.description,
      amountKobo: transaction.amountKobo,
      currency: transaction.currency,
      createdAt: transaction.createdAt,
    },
    patientName: patient?.name || patient?.patient_name || patient?.patient ||
      transaction.appointmentData?.name || "Patient",
    cardLastFour: account?.cardNumber?.slice(-4),
    balanceKobo: account?.balanceKobo,
  };
};

export const issueWalletCard = async (req, res, next) => {
  try {
    const patientRecordId = String(req.body.patientRecordId || "").trim();
    if (!patientRecordId) return res.status(400).json({ message: "Select a patient record." });

    const patient = await findPatientRecord(patientRecordId);
    if (!patient) return res.status(404).json({ message: "Patient record was not found." });

    const storedPatientId = String(patient.id || patient._id);
    const pendingPurchase = await WalletTransaction.findOne({
      patientRecordId: storedPatientId,
      type: "card_purchase",
      status: "pending",
    }).lean();
    if (pendingPurchase) {
      return res.status(409).json({ message: "A patient card purchase is already pending for this record." });
    }
    const existing = await WalletAccount.findOne({ patientRecordId: storedPatientId }).lean();
    if (existing) {
      return res.status(200).json({ message: "This patient already has a hospital wallet card.", data: existing });
    }

    const paidPurchase = await WalletTransaction.findOne({
      patientRecordId: storedPatientId,
      type: "card_purchase",
      status: "succeeded",
    }).lean();
    if (!paidPurchase) {
      return res.status(409).json({ message: "A patient payment card can only be issued after its fee has been paid." });
    }
    return res.status(409).json({ message: "The paid card purchase is being finalized. Refresh the card list shortly." });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "A wallet card already exists for this patient." });
    }
    return next(error);
  }
};

export const initializeCardPurchase = async (req, res, next) => {
  try {
    if (req.user?.role !== "user" || !req.user.isVerified) {
      return res.status(403).json({ message: "A verified patient portal account is required." });
    }

    const email = req.user.email.trim().toLowerCase();
    const patient = await AdminResource.findOne({
      kind: "patients",
      portal_user_id: String(req.user.id),
      email,
    }).lean();
    if (!patient) {
      return res.status(409).json({ message: "Link your verified hospital patient record before requesting a payment card." });
    }
    const patientRecordId = String(patient.id || patient._id);
    const existingAccount = await WalletAccount.findOne({ patientRecordId }).lean();
    if (existingAccount) {
      return res.status(409).json({ message: "A payment card has already been issued for this patient record." });
    }

    const settings = await WalletSettings.findOne({ key: "global" }).lean();
    const amountKobo = settings?.cardFeeKobo || 0;
    if (!amountKobo) {
      return res.status(503).json({ message: "The hospital has not configured the payment card fee yet." });
    }

    const pending = await WalletTransaction.findOne({
      patientRecordId,
      type: "card_purchase",
      status: "pending",
    });
    if (pending) {
      if (!pending.checkoutUrl) {
        return res.status(409).json({ message: "A card payment is already being prepared. Please try again shortly." });
      }
      return res.json({
        message: "Continue your pending payment to receive the patient card.",
        authorizationUrl: pending.checkoutUrl,
        reference: pending.reference,
      });
    }
    if (Number(req.body.expectedFeeKobo) !== amountKobo) {
      return res.status(409).json({ message: "The patient card fee has changed. Refresh your dashboard to review the current fee before paying." });
    }

    paystackSecret();
    const reference = `AVN-CARD-${randomUUID()}`;
    const transaction = await WalletTransaction.create({
      patientRecordId,
      type: "card_purchase",
      status: "pending",
      amountKobo,
      reference,
      provider: "paystack",
      description: "Patient payment card purchase",
    });
    const frontendOrigin = (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();
    const callbackUrl = new URL("/wallet/payment-callback", frontendOrigin).toString();

    try {
      const checkout = await paystackRequest("/transaction/initialize", {
        email,
        amount: amountKobo,
        currency: "NGN",
        reference,
        callback_url: callbackUrl,
        metadata: {
          walletTransactionId: String(transaction._id),
          patientRecordId,
          transactionType: "card_purchase",
        },
      });
      let checkoutUrl;
      try {
        checkoutUrl = new URL(checkout.authorization_url);
      } catch {
        throw apiError(502, "The payment provider did not return a valid checkout URL.");
      }
      if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.paystack.com") {
        throw apiError(502, "The payment provider did not return a checkout URL.");
      }
      transaction.checkoutUrl = checkoutUrl.toString();
      await transaction.save();
      return res.status(201).json({
        message: "Continue to secure checkout to purchase your payment card.",
        authorizationUrl: checkoutUrl.toString(),
        reference,
      });
    } catch (error) {
      await WalletTransaction.updateOne(
        { _id: transaction._id, status: "pending" },
        { $set: { status: "failed" } }
      );
      throw error;
    }
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "A card purchase is already pending. Refresh your dashboard to continue it." });
    }
    return next(error);
  }
};

export const getWalletAccounts = async (req, res, next) => {
  try {
    const requestedPage = Number.parseInt(req.query.page, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 50;
    const [accounts, total, issuedPatientRecordIds] = await Promise.all([
      WalletAccount.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      WalletAccount.countDocuments(),
      WalletAccount.distinct("patientRecordId"),
    ]);
    const patientIds = [...new Set(accounts.map((account) => account.patientRecordId).filter(Boolean))];
    const objectIds = patientIds.filter((patientId) => mongoose.isValidObjectId(patientId));
    const patients = patientIds.length
      ? await AdminResource.find({
        kind: "patients",
        $or: [
          { id: { $in: patientIds } },
          { _id: { $in: objectIds } },
        ],
      }).select("id name patient_name patient email phone medical_record_number").lean()
      : [];
    const patientsById = new Map();
    patients.forEach((patient) => {
      const details = {
        name: patient.name || patient.patient_name || patient.patient || "",
        email: patient.email || "",
        phone: patient.phone || "",
        medicalRecordNumber: patient.medical_record_number || "",
      };
      patientsById.set(String(patient._id), details);
      if (patient.id) patientsById.set(String(patient.id), details);
    });

    return res.json({
      data: accounts.map((account) => {
        const patient = patientsById.get(String(account.patientRecordId)) || {};
        return {
          ...account,
          id: String(account._id),
          patientName: patient.name || "",
          patientEmail: patient.email || "",
          patientPhone: patient.phone || "",
          patientMedicalRecordNumber: patient.medicalRecordNumber || "",
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      issuedPatientRecordIds,
    });
  } catch (error) {
    return next(error);
  }
};

export const getWalletTransactions = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.accountId)) return res.status(400).json({ message: "Invalid wallet account." });
    const account = await WalletAccount.findById(req.params.accountId).lean();
    if (!account) return res.status(404).json({ message: "Wallet account was not found." });
    const requestedLimit = Number(req.query.limit) || 100;
    const limit = Math.min(Math.max(requestedLimit, 1), 200);
    const transactions = await WalletTransaction.find({ account: account._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return res.json({ data: transactions });
  } catch (error) {
    return next(error);
  }
};

export const updateWalletCardStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({ message: "Card status must be active or suspended." });
    }
    if (!mongoose.isValidObjectId(req.params.accountId)) return res.status(400).json({ message: "Invalid wallet account." });
    const account = await WalletAccount.findByIdAndUpdate(
      req.params.accountId,
      { status },
      { new: true, runValidators: true }
    ).lean();
    if (!account) return res.status(404).json({ message: "Wallet account was not found." });
    return res.json({ message: `Hospital card ${status}.`, data: account });
  } catch (error) {
    return next(error);
  }
};

export const initializeAppointmentPayment = async (req, res, next) => {
  try {
    if (req.user?.role !== "user" || !req.user.isVerified) {
      return res.status(403).json({ message: "A verified patient portal account is required." });
    }

    const portalUserId = String(req.user.id);
    const email = String(req.user.email || "").trim().toLowerCase();
    const name = String(req.user.userName || "").trim();
    const idempotencyKey = String(req.get("idempotency-key") || "").trim();
    const body = req.body || {};
    const value = (field) => typeof body[field] === "string" ? body[field].trim() : "";
    const appointmentData = {
      name,
      email,
      phone: value("phone"),
      dob: value("dob"),
      gender: value("gender"),
      dept: value("dept"),
      doctor: value("doctor"),
      service: value("service"),
      date: value("date"),
      time: value("time"),
      type: value("type") || "In-person",
      reason: value("reason"),
      message: value("message"),
    };

    if (!/^[A-Za-z0-9._:-]{12,100}$/.test(idempotencyKey)) {
      return res.status(400).json({ message: "A valid appointment payment request key is required." });
    }
    if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !appointmentData.phone || appointmentData.phone.length > 40 ||
        !appointmentData.dept || appointmentData.dept.length > 120 ||
        !isValidDateOnly(appointmentData.dob) ||
        appointmentData.dob > new Date().toISOString().slice(0, 10)) {
      return res.status(400).json({ message: "Enter your contact details, department, and a valid date of birth." });
    }
    if (!isValidDateOnly(appointmentData.date) ||
        appointmentData.date < new Date().toISOString().slice(0, 10)) {
      return res.status(400).json({ message: "Choose a valid appointment date that is not in the past." });
    }
    if (appointmentData.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(appointmentData.time)) {
      return res.status(400).json({ message: "Appointment time must use the 24-hour HH:mm format." });
    }
    if (!["In-person", "Virtual"].includes(appointmentData.type) ||
        [appointmentData.doctor, appointmentData.service].some((entry) => entry.length > 120) ||
        [appointmentData.reason, appointmentData.message].some((entry) => entry.length > 5000)) {
      return res.status(400).json({ message: "Review your appointment details and try again." });
    }
    if (body.consent !== true) {
      return res.status(400).json({ message: "Consent to be contacted is required." });
    }

    const linkedPatient = await AdminResource.findOne({
      kind: "patients",
      portal_user_id: portalUserId,
      email,
    }).select("id _id").lean();
    if (linkedPatient) {
      return res.status(409).json({ message: "Your medical record is already linked. Request or use your hospital payment card to book." });
    }

    const possibleMatches = await AdminResource.find({
      kind: "patients",
      email,
      date_of_birth: appointmentData.dob,
    }).limit(2).lean();
    if (possibleMatches.length > 1 ||
        (possibleMatches[0]?.portal_user_id && possibleMatches[0].portal_user_id !== portalUserId)) {
      return res.status(409).json({ message: "Patient records need hospital review. Contact the registration desk before paying." });
    }
    if (possibleMatches.length === 1) {
      const existingPatientId = String(possibleMatches[0].id || possibleMatches[0]._id);
      if (await WalletAccount.exists({ patientRecordId: existingPatientId })) {
        return res.status(409).json({ message: "A wallet card already exists for this patient record. Contact the registration desk to link it to your portal." });
      }
    }

    const existingRequest = await WalletTransaction.findOne({ idempotencyKey }).lean();
    if (existingRequest) {
      if (existingRequest.type !== "appointment_payment" || existingRequest.portalUserId !== portalUserId) {
        return res.status(409).json({ message: "This payment request key has already been used." });
      }
      if (existingRequest.status === "pending" && existingRequest.checkoutUrl) {
        return res.json({
          message: "Continue your pending appointment payment.",
          authorizationUrl: existingRequest.checkoutUrl,
          reference: existingRequest.reference,
        });
      }
      return res.status(409).json({ message: "This appointment payment request has already been processed. Refresh your portal to continue." });
    }

    const pending = await WalletTransaction.findOne({
      portalUserId,
      type: "appointment_payment",
      provider: "paystack",
      status: "pending",
    }).lean();
    if (pending) {
      const sameAppointment = pending.appointmentData &&
        Object.keys(appointmentData).every((field) => pending.appointmentData[field] === appointmentData[field]);
      if (sameAppointment && pending.checkoutUrl) {
        return res.json({
          message: "Continue your pending appointment payment.",
          authorizationUrl: pending.checkoutUrl,
          reference: pending.reference,
        });
      }
      return res.status(409).json({ message: "An appointment payment is already in progress. Complete it or check its status before starting another." });
    }

    const amountKobo = (await WalletSettings.findOne({ key: "global" }).select("appointmentFeeKobo").lean())?.appointmentFeeKobo || 0;
    if (!amountKobo) {
      return res.status(503).json({ message: "The hospital has not configured the appointment fee yet." });
    }
    if (Number(body.appointmentFeeKobo) !== amountKobo) {
      return res.status(409).json({ message: "The appointment fee has changed. Refresh the page to review the current fee before paying." });
    }

    paystackSecret();
    const reference = `AVN-APT-${randomUUID()}`;
    const transaction = await WalletTransaction.create({
      patientRecordId: `PORTAL-${portalUserId}`,
      portalUserId,
      appointmentData,
      type: "appointment_payment",
      status: "pending",
      amountKobo,
      reference,
      provider: "paystack",
      idempotencyKey,
      description: `Appointment fee - ${appointmentData.dept}`.slice(0, 250),
    });
    const frontendOrigin = (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();
    const callbackUrl = new URL("/wallet/payment-callback", frontendOrigin).toString();

    try {
      const checkout = await paystackRequest("/transaction/initialize", {
        email,
        amount: amountKobo,
        currency: "NGN",
        reference,
        callback_url: callbackUrl,
        metadata: {
          walletTransactionId: String(transaction._id),
          portalUserId,
          transactionType: "appointment_payment",
        },
      });
      let checkoutUrl;
      try {
        checkoutUrl = new URL(checkout.authorization_url);
      } catch {
        throw apiError(502, "The payment provider did not return a valid checkout URL.");
      }
      if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.paystack.com") {
        throw apiError(502, "The payment provider did not return a valid checkout URL.");
      }
      await WalletTransaction.updateOne(
        { _id: transaction._id, status: "pending" },
        { $set: { checkoutUrl: checkoutUrl.toString() } }
      );
      return res.status(201).json({
        message: "Continue to secure checkout to pay your appointment fee and receive your medical record number.",
        authorizationUrl: checkoutUrl.toString(),
        reference,
      });
    } catch (error) {
      await WalletTransaction.updateOne(
        { _id: transaction._id, status: "pending" },
        { $set: { status: "failed" }, $unset: { appointmentData: 1, idempotencyKey: 1 } }
      );
      throw error;
    }
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "An appointment payment is already in progress. Continue that payment or check its status." });
    }
    return next(error);
  }
};

export const initializeWalletTopup = async (req, res, next) => {
  try {
    const cardNumber = String(req.body.cardNumber || "").trim().toUpperCase();
    const email = String(req.body.email || "").trim().toLowerCase();
    const amountKobo = parseAmountToKobo(req.body.amount);
    if (!/^AVH-[A-F0-9]{24}$/.test(cardNumber)) {
      return res.status(400).json({ message: "Enter a valid hospital wallet card number." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Enter a valid email address for the payment receipt." });
    }
    if (!amountKobo || amountKobo > getPaymentLimit("PAYSTACK_MAX_TOPUP_KOBO", 1_000_000_000)) {
      return res.status(400).json({ message: "Enter a valid amount within the allowed top-up limit." });
    }
    paystackSecret();

    const account = await WalletAccount.findOne({ cardNumber });
    if (!account || account.status !== "active") {
      return res.status(404).json({ message: "An active hospital wallet card was not found." });
    }

    const reference = `AVN-WAL-${randomUUID()}`;
    const transaction = await WalletTransaction.create({
      account: account._id,
      patientRecordId: account.patientRecordId,
      type: "topup",
      status: "pending",
      amountKobo,
      reference,
      provider: "paystack",
      description: "Patient wallet top-up",
    });
    const frontendOrigin = (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();
    const callbackUrl = new URL("/wallet/payment-callback", frontendOrigin).toString();

    try {
      const checkout = await paystackRequest("/transaction/initialize", {
        email,
        amount: amountKobo,
        currency: "NGN",
        reference,
        callback_url: callbackUrl,
        metadata: {
          walletTransactionId: String(transaction._id),
          walletAccountId: String(account._id),
        },
      });
      let checkoutUrl;
      try {
        checkoutUrl = new URL(checkout.authorization_url);
      } catch {
        throw apiError(502, "The payment provider did not return a valid checkout URL.");
      }
      if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.paystack.com") {
        throw apiError(502, "The payment provider did not return a checkout URL.");
      }
      return res.status(201).json({
        message: "Continue to the secure payment provider to complete your top-up.",
        authorizationUrl: checkoutUrl.toString(),
        reference,
      });
    } catch (error) {
      await WalletTransaction.updateOne(
        { _id: transaction._id, status: "pending" },
        { $set: { status: "failed" } }
      );
      throw error;
    }
  } catch (error) {
    return next(error);
  }
};

const verifyPaystackWalletTransaction = async (reference, type) => {
  let transaction = await WalletTransaction.findOne({ reference, type }).lean();
  if (!transaction) throw apiError(404, "Wallet payment was not found.");

  if (transaction.status === "pending") {
    const providerTransaction = await verifyPaystackReference(reference, transaction);
    if (providerTransaction.status === "success") {
      const settled = await settlePaystackTransaction(reference, providerTransaction, type);
      transaction = settled.transaction;
    } else if (["failed", "abandoned"].includes(providerTransaction.status)) {
      transaction = await WalletTransaction.findOneAndUpdate(
        { _id: transaction._id, status: "pending" },
        {
          $set: { status: "failed", checkoutUrl: undefined },
          ...(type === "appointment_payment" ? { $unset: { appointmentData: 1 } } : {}),
        },
        { new: true }
      ).lean() || await WalletTransaction.findById(transaction._id).lean();
    }
  }

  if (!transaction) throw apiError(404, "Wallet payment was not found.");
  const account = transaction.account
    ? await WalletAccount.findById(transaction.account).select("cardNumber balanceKobo").lean()
    : null;
  const receipt = await getPaymentReceipt(transaction, account);
  const patient = type === "appointment_payment"
    ? await findPatientRecord(transaction.patientRecordId)
    : null;
  return {
    status: transaction.status,
    amountKobo: transaction.amountKobo,
    currency: transaction.currency,
    type: transaction.type,
    receipt,
    ...(type === "appointment_payment" && transaction.status === "succeeded" ? {
      appointmentId: transaction.appointmentId,
      medicalRecordNumber: patient?.medical_record_number || "",
    } : {}),
  };
};

export const verifyWalletTopup = async (req, res, next) => {
  try {
    const data = await verifyPaystackWalletTransaction(String(req.params.reference || ""), "topup");
    return res.json({ data });
  } catch (error) {
    if (error.statusCode === 404) return res.status(404).json({ message: error.message });
    return next(error);
  }
};

export const verifyWalletPayment = async (req, res, next) => {
  try {
    const reference = String(req.params.reference || "");
    const transaction = await WalletTransaction.findOne({ reference }).select("type").lean();
    if (!transaction || !["topup", "card_purchase", "appointment_payment"].includes(transaction.type)) {
      return res.status(404).json({ message: "Wallet payment was not found." });
    }
    const data = await verifyPaystackWalletTransaction(reference, transaction.type);
    return res.json({ data });
  } catch (error) {
    if (error.statusCode === 404) return res.status(404).json({ message: error.message });
    return next(error);
  }
};

export const receivePaystackWebhook = async (req, res, next) => {
  try {
    const signature = req.get("x-paystack-signature");
    const secret = paystackSecret();
    if (!signature || !Buffer.isBuffer(req.rawBody)) {
      return res.status(400).json({ message: "Invalid payment webhook request." });
    }
    if (!verifyPaystackWebhookSignature(req.rawBody, signature, secret)) {
      return res.status(401).json({ message: "Invalid payment webhook signature." });
    }
    if (req.body?.event === "refund.processed") {
      const refundData = req.body.data;
      const providerRefundId = String(refundData?.id || "");
      const providerTransactionId = String(
        typeof refundData?.transaction === "object"
          ? refundData.transaction?.id || ""
          : refundData?.transaction || ""
      );
      if (!providerRefundId || !providerTransactionId) return res.sendStatus(200);
      const original = await WalletTransaction.findOne({
        type: "appointment_payment",
        provider: "paystack",
        providerTransactionId,
        providerRefundId,
      }).lean();
      if (!original) return res.sendStatus(200);
      const failed = ["failed", "cancelled"].includes(String(refundData.status || "").toLowerCase());
      const succeeded = ["processed", "succeeded"].includes(String(refundData.status || "").toLowerCase());
      const refundStatus = failed ? "failed" : succeeded ? "succeeded" : "processing";
      await withWalletTransaction(async (session) => {
        const current = await WalletTransaction.findById(original._id).session(session);
        if (!current) return;
        current.refundStatus = refundStatus;
        current.refundedKobo = failed ? 0 : current.amountKobo;
        await current.save({ session });
        const refund = await WalletTransaction.findOne({ refundFor: current._id }).session(session);
        if (refund) {
          refund.status = failed ? "failed" : succeeded ? "succeeded" : "pending";
          await refund.save({ session });
        }
        if (current.invoiceId) {
          await AdminResource.updateOne(
            { kind: "invoices", id: current.invoiceId },
            { $set: { status: failed ? "Paid" : succeeded ? "Refunded" : "Refund pending" } },
            { session }
          );
        }
      });
      return res.sendStatus(200);
    }

    if (!["charge.success", "charge.failed"].includes(req.body?.event) || !req.body?.data?.reference) {
      return res.sendStatus(200);
    }

    const reference = String(req.body.data.reference);
    const transaction = await WalletTransaction.findOne({
      reference,
      type: { $in: ["topup", "card_purchase", "appointment_payment"] },
    }).lean();
    if (!transaction || transaction.status === "succeeded") return res.sendStatus(200);
    const providerTransaction = await verifyPaystackReference(reference, transaction);
    if (providerTransaction.status === "success") {
      await settlePaystackTransaction(reference, providerTransaction, transaction.type);
    } else if (["failed", "abandoned"].includes(providerTransaction.status)) {
      await WalletTransaction.updateOne(
        { reference, type: transaction.type, status: "pending" },
        {
          $set: { status: "failed", checkoutUrl: undefined },
          ...(transaction.type === "appointment_payment" ? { $unset: { appointmentData: 1 } } : {}),
        }
      );
    }
    return res.sendStatus(200);
  } catch (error) {
    return next(error);
  }
};

export const refundPaystackAppointmentPayment = async (payment, reason, actorId) => {
  const claimed = await WalletTransaction.findOneAndUpdate(
    {
      _id: payment._id,
      type: "appointment_payment",
      provider: "paystack",
      status: "succeeded",
      refundedKobo: 0,
      $or: [{ refundStatus: { $exists: false } }, { refundStatus: "failed" }],
    },
    { $set: { refundStatus: "processing" }, $unset: { providerRefundId: 1 } },
    { new: true }
  ).lean();

  if (!claimed) {
    const current = await WalletTransaction.findById(payment._id).lean();
    const refund = await WalletTransaction.findOne({ refundFor: payment._id }).lean();
    if (current?.refundStatus === "succeeded" && refund) {
      return { transaction: refund, account: null, balanceKobo: null };
    }
    if (current?.refundStatus === "processing" && refund && current.providerRefundId) {
      return { transaction: refund, account: null, balanceKobo: null };
    }
    if (current?.refundStatus === "processing") {
      throw apiError(409, "The original payment refund is still processing.");
    }
    throw apiError(409, "The original payment cannot be refunded in its current state.");
  }

  const providerTransactionId = Number(claimed.providerTransactionId);
  if (!Number.isSafeInteger(providerTransactionId) || providerTransactionId < 1) {
    await WalletTransaction.updateOne(
      { _id: claimed._id, refundStatus: "processing" },
      { $set: { refundStatus: "failed" } }
    );
    throw apiError(409, "The original payment provider reference is unavailable for refund.");
  }

  let providerRefund;
  try {
    providerRefund = await paystackRequest("/refund", {
      transaction: providerTransactionId,
      amount: claimed.amountKobo,
      customer_note: `Appointment ${claimed.appointmentId}: ${reason}`,
    });
  } catch (error) {
    console.error("Paystack appointment refund request could not be confirmed:", error.message);
    throw apiError(502, "Paystack could not confirm the refund. The hospital must reconcile the payment before retrying.");
  }

  const providerStatus = String(providerRefund?.status || "").toLowerCase();
  if (!providerRefund?.id || !providerStatus) {
    console.error("Paystack appointment refund response was incomplete:", claimed.reference);
    throw apiError(502, "The payment provider did not confirm the refund status. The hospital must reconcile the payment before retrying.");
  }
  const refundStatus = ["processed", "succeeded"].includes(providerStatus)
    ? "succeeded"
    : ["failed", "cancelled"].includes(providerStatus) ? "failed" : "processing";
  const refundReference = `AVN-REF-${randomUUID()}`;

  const result = await withWalletTransaction(async (session) => {
    const current = await WalletTransaction.findOne({
      _id: claimed._id,
      refundStatus: "processing",
      refundedKobo: 0,
    }).session(session);
    if (!current) throw apiError(409, "The appointment payment refund changed while processing.");

    let refund = await WalletTransaction.findOne({ refundFor: current._id }).session(session);
    if (refund) {
      refund.reference = refundReference;
      refund.status = refundStatus === "succeeded" ? "succeeded" : refundStatus === "failed" ? "failed" : "pending";
      refund.amountKobo = current.amountKobo;
      refund.providerRefundId = String(providerRefund.id);
      refund.refundReason = reason;
      await refund.save({ session });
    } else {
      [refund] = await WalletTransaction.create([{
        patientRecordId: current.patientRecordId,
        type: "refund",
        status: refundStatus === "succeeded" ? "succeeded" : refundStatus === "failed" ? "failed" : "pending",
        amountKobo: current.amountKobo,
        reference: refundReference,
        provider: "paystack",
        description: `Appointment fee refund: ${current.appointmentId}`,
        refundFor: current._id,
        refundReason: reason,
        providerRefundId: String(providerRefund.id),
        createdBy: String(actorId),
      }], { session });
    }
    current.refundStatus = refundStatus;
    current.providerRefundId = String(providerRefund.id);
    current.refundedKobo = refundStatus === "failed" ? 0 : current.amountKobo;
    await current.save({ session });
    if (current.invoiceId) {
      await AdminResource.updateOne(
        { kind: "invoices", id: current.invoiceId },
        { $set: { status: refundStatus === "succeeded" ? "Refunded" : refundStatus === "failed" ? "Paid" : "Refund pending" } },
        { session }
      );
    }
    return refund.toObject();
  });

  if (refundStatus === "failed") {
    throw apiError(502, "The payment provider could not process the appointment refund.");
  }
  return { transaction: result, account: null, balanceKobo: null };
};

const getOfficePaymentResult = async (transaction) => {
  const [account, invoice] = await Promise.all([
    WalletAccount.findById(transaction.account).lean(),
    AdminResource.findOne({ kind: "invoices", id: transaction.invoiceId }).lean(),
  ]);
  if (!account || !invoice) {
    throw apiError(500, "The completed office payment receipt could not be loaded.");
  }
  return {
    transaction,
    invoice,
    cardLastFour: account.cardNumber.slice(-4),
    balanceKobo: account.balanceKobo,
  };
};

export const chargeWalletAtOffice = async (req, res, next) => {
  try {
    const accountId = req.params.accountId;
    const amountKobo = parseAmountToKobo(req.body.amount);
    const description = String(req.body.description || "").trim();
    const cardNumber = String(req.body.cardNumber || "").trim().toUpperCase();
    const idempotencyKey = String(req.get("idempotency-key") || "").trim();
    if (!amountKobo || amountKobo > getPaymentLimit("MAX_OFFICE_CHARGE_KOBO", 1_000_000_000)) {
      return res.status(400).json({ message: "Enter a valid amount within the office payment limit." });
    }
    if (!description || description.length > 120) {
      return res.status(400).json({ message: "Enter a payment description of no more than 120 characters." });
    }
    if (!/^[A-Za-z0-9._:-]{12,100}$/.test(idempotencyKey)) {
      return res.status(400).json({ message: "A valid idempotency key is required." });
    }
    if (!mongoose.isValidObjectId(accountId)) return res.status(400).json({ message: "Invalid wallet account." });

    const existing = await WalletTransaction.findOne({ idempotencyKey }).lean();
    if (existing) {
      const existingAccount = await WalletAccount.findById(existing.account).select("cardNumber").lean();
      if (
        String(existing.account) !== accountId ||
        existingAccount?.cardNumber !== cardNumber ||
        existing.amountKobo !== amountKobo ||
        existing.description !== description ||
        existing.type !== "office_payment"
      ) {
        return res.status(409).json({ message: "This payment request key has already been used." });
      }
      return res.json({ message: "This office payment was already processed.", data: await getOfficePaymentResult(existing) });
    }

    const account = await WalletAccount.findById(accountId).lean();
    if (!account) return res.status(404).json({ message: "Wallet account was not found." });
    if (!cardNumber || cardNumber !== account.cardNumber) {
      return res.status(400).json({ message: "Enter the patient's payment card number to authorize this POS charge." });
    }
    const patient = await findPatientRecord(account.patientRecordId);
    if (!patient) return res.status(404).json({ message: "Patient record for this wallet was not found." });
    const patientName = patient.name || patient.patient_name || patient.patient || "";
    const reference = `AVN-POS-${randomUUID()}`;
    const invoiceId = `INV-${randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase()}`;

    const result = await withWalletTransaction(async (session) => {
      const currentAccount = await WalletAccount.findOneAndUpdate(
        { _id: account._id, status: "active", balanceKobo: { $gte: amountKobo } },
        { $inc: { balanceKobo: -amountKobo } },
        { new: true, session }
      );
      if (!currentAccount) {
        const latest = await WalletAccount.findById(account._id).session(session).lean();
        if (!latest) throw apiError(404, "Wallet account was not found.");
        if (latest.status !== "active") throw apiError(409, "This hospital card is suspended.");
        throw apiError(409, "The wallet balance is insufficient for this payment.");
      }

      const [transaction] = await WalletTransaction.create([{
        account: account._id,
        patientRecordId: account.patientRecordId,
        type: "office_payment",
        status: "succeeded",
        amountKobo,
        reference,
        provider: "wallet",
        idempotencyKey,
        description,
        invoiceId,
        createdBy: String(req.user.id),
      }], { session });

      const [invoice] = await AdminResource.create([{
        kind: "invoices",
        id: invoiceId,
        patient_name: patientName,
        patient_id: String(account.patientRecordId),
        patient_email: patient.email?.trim().toLowerCase() || "",
        service_name: description,
        amount: amountKobo / 100,
        amountKobo,
        invoice_date: new Date().toISOString().slice(0, 10),
        status: "Paid",
        payment_method: "hospital_wallet",
        payment_reference: reference,
        wallet_account_id: String(account._id),
        paid_at: new Date().toISOString(),
      }], { session });

      return {
        transaction: transaction.toObject(),
        invoice: invoice.toObject(),
        balanceKobo: currentAccount.balanceKobo,
      };
    });
    return res.status(201).json({ message: "Office payment completed from the hospital wallet.", data: result });
  } catch (error) {
    if (error.code === 11000 && req.get("idempotency-key")) {
      try {
        const existing = await WalletTransaction.findOne({
          idempotencyKey: req.get("idempotency-key"),
        }).lean();
        if (existing && existing.type === "office_payment") {
          const existingAccount = await WalletAccount.findById(existing.account).select("cardNumber").lean();
          if (
            String(existing.account) !== req.params.accountId ||
            existingAccount?.cardNumber !== String(req.body.cardNumber || "").trim().toUpperCase() ||
            existing.amountKobo !== parseAmountToKobo(req.body.amount) ||
            existing.description !== String(req.body.description || "").trim()
          ) {
            return res.status(409).json({ message: "This payment request key has already been used." });
          }
          return res.json({ message: "This office payment was already processed.", data: await getOfficePaymentResult(existing) });
        }
      } catch (lookupError) {
        return next(lookupError);
      }
    }
    return next(error);
  }
};

export const refundOfficePayment = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.transactionId)) return res.status(400).json({ message: "Invalid wallet transaction." });
    const reason = String(req.body.reason || "").trim();
    if (!reason || reason.length > 250) {
      return res.status(400).json({ message: "Enter a refund reason of no more than 250 characters." });
    }
    const original = await WalletTransaction.findOne({
      _id: req.params.transactionId,
      type: "office_payment",
      status: "succeeded",
    }).lean();
    if (!original) return res.status(404).json({ message: "Completed office payment was not found." });
    if (original.refundedKobo > 0) {
      return res.status(409).json({ message: "This office payment has already been refunded." });
    }

    const refundReference = `AVN-REF-${randomUUID()}`;
    const refund = await withWalletTransaction(async (session) => {
      const current = await WalletTransaction.findOne({
        _id: original._id,
        type: "office_payment",
        status: "succeeded",
        refundedKobo: 0,
      }).session(session);
      if (!current) throw apiError(409, "This office payment has already been refunded.");

      const account = await WalletAccount.findByIdAndUpdate(
        current.account,
        { $inc: { balanceKobo: current.amountKobo } },
        { new: true, session }
      );
      if (!account) throw apiError(404, "Wallet account was not found.");

      const [refundTransaction] = await WalletTransaction.create([{
        account: current.account,
        patientRecordId: current.patientRecordId,
        type: "refund",
        status: "succeeded",
        amountKobo: current.amountKobo,
        reference: refundReference,
        provider: "wallet",
        description: `Refund: ${current.description}`.slice(0, 250),
        refundFor: current._id,
        refundReason: reason,
        createdBy: String(req.user.id),
      }], { session });

      current.refundedKobo = current.amountKobo;
      await current.save({ session });
      if (current.invoiceId) {
        await AdminResource.updateOne(
          { kind: "invoices", id: current.invoiceId },
          { $set: { status: "Refunded", refunded_at: new Date().toISOString(), refund_reference: refundReference } },
          { session }
        );
      }
      return { transaction: refundTransaction.toObject(), balanceKobo: account.balanceKobo };
    });
    return res.status(201).json({ message: "Office payment refunded to the hospital wallet.", data: refund });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "This office payment has already been refunded." });
    }
    return next(error);
  }
};
