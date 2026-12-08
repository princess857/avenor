import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { sendAppointmentNotification } from "../config/email.js";
import AdminResource from "../models/AdminResource.js";
import ContactMessage from "../models/ContactMessage.js";
import NewsletterSubscriber from "../models/NewsletterSubscriber.js";
import WalletAccount from "../models/WalletAccount.js";
import {
  defaultHospitalStatus,
  isHospitalResource,
  validateHospitalResource,
  validateHospitalResourceFields,
} from "../utils/hospitalResourceValidation.js";
import { auditEntry, findRecord } from "../utils/adminResourceHelpers.js";
import { createVideoRoom, getRoomUrl, isConfigured as isDailyConfigured } from "../services/dailyService.js";

const allowedResources = new Set([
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
]);

const publicResourceFields = {
  doctors: ["name", "specialty", "department", "status", "experience", "image_url", "description", "bio"],
  departments: ["name", "description", "image_url", "status"],
  services: ["name", "category", "description", "price", "duration", "image_url", "status"],
  facilities: ["name", "description", "image_url", "status"],
  site_content: ["section", "field", "value"],
};

const toPublicRecord = (record) => {
  const { _id, __v, kind, ...data } = record;
  return {
    ...data,
    id: data.id || String(_id),
    _id: String(_id),
    created_at: data.created_at || data.createdAt,
    updated_at: data.updated_at || data.updatedAt,
  };
};

const cleanRecord = (body) => {
  const {
    _id, __v, kind, createdAt, updatedAt, created_by, updated_by,
    change_history, portal_user_id, ...data
  } = body;
  return data;
};

const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;
const isValidDateOnly = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
};

const linkPatientRecord = async (data, current = null) => {
  const patientId = data.patient_id || current?.patient_id;
  if (!patientId) return null;
  const patient = await findRecord("patients", String(patientId));
  if (!patient) return "A valid patient record is required.";
  data.patient_id = String(patient.id || patient._id);
  data.patient_name = patient.name || patient.patient_name || patient.patient || "";
  data.patient_email = patient.email?.trim().toLowerCase() || "";
  return null;
};

const linkStaffRecord = async (data, current = null) => {
  const staffId = data.staff_id || current?.staff_id;
  if (!staffId) return null;
  const staff = await findRecord("staff", String(staffId));
  if (!staff) return "A valid staff record is required.";
  data.staff_id = String(staff.id || staff._id);
  data.staff_name = staff.name || "";
  return null;
};

const linkInventoryItem = async (data, current = null) => {
  const inventoryItemId = data.inventory_item_id || current?.inventory_item_id;
  if (!inventoryItemId) return null;
  const item = await findRecord("inventory_items", String(inventoryItemId));
  if (!item || item.stock_type !== "Medication" || item.status !== "Active") {
    return "Select an active medication stock item.";
  }
  data.inventory_item_id = String(item.id || item._id);
  data.medication_name = item.name;
  return null;
};

const createStockMovement = async (data, req, res) => {
  const movementType = String(data.movement_type || "");
  if (!["Receipt", "Issue", "Transfer"].includes(movementType)) {
    return res.status(400).json({ message: "Movement type must be Receipt, Issue, or Transfer." });
  }
  const item = await findRecord("inventory_items", String(data.item_id));
  if (!item) return res.status(404).json({ message: "Inventory item was not found." });
  if (item.status === "Inactive") return res.status(409).json({ message: "Inactive inventory items cannot be moved." });

  const itemId = String(item.id || item._id);
  const reference = String(data.reference).trim();
  const quantity = Number(data.quantity);
  const existing = await AdminResource.findOne({ kind: "stock_movements", reference }).lean();
  if (existing) {
    if (existing.item_id !== itemId || existing.movement_type !== movementType || Number(existing.quantity) !== quantity) {
      return res.status(409).json({ message: "This stock movement reference has already been used." });
    }
    return res.status(200).json({ message: "This stock movement was already recorded.", data: toPublicRecord(existing) });
  }

  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const currentItem = await AdminResource.findOne({ kind: "inventory_items", id: itemId }).session(session);
      if (!currentItem) throw Object.assign(new Error("Inventory item was not found."), { statusCode: 404 });
      const stockBefore = Number(currentItem.stock_quantity || 0);
      if (!Number.isFinite(stockBefore) || stockBefore < 0) {
        throw Object.assign(new Error("Inventory stock is invalid; correct the item record before posting a movement."), { statusCode: 409 });
      }
      if (movementType === "Issue" && stockBefore < quantity) {
        throw Object.assign(new Error("There is not enough stock to issue this quantity."), { statusCode: 409 });
      }

      const stockDelta = movementType === "Receipt" ? quantity : movementType === "Issue" ? -quantity : 0;
      currentItem.stock_quantity = stockBefore + stockDelta;
      currentItem.updated_by = String(req.user.id);
      currentItem.change_history = [
        ...(currentItem.change_history || []),
        auditEntry("stock movement", req.user.id, ["stock_quantity"]),
      ];
      await currentItem.save({ session });

      const [movement] = await AdminResource.create([{
        ...data,
        item_id: itemId,
        item_name: currentItem.name,
        movement_type: movementType,
        quantity,
        status: "Recorded",
        stock_before: stockBefore,
        stock_after: currentItem.stock_quantity,
        kind: "stock_movements",
        id: new mongoose.Types.ObjectId().toString(),
        created_by: String(req.user.id),
        updated_by: String(req.user.id),
        change_history: [auditEntry("created", req.user.id, Object.keys(data))],
      }], { session });
      created = toPublicRecord(movement.toObject());
    });
    return res.status(201).json({ message: "Stock movement recorded.", data: created });
  } catch (error) {
    if (/transactions are only allowed on a replica set/i.test(error.message) || error.code === 20) {
      return res.status(503).json({ message: "Stock movements require MongoDB replica-set transaction support." });
    }
    if (error.code === 11000) {
      const duplicate = await AdminResource.findOne({ kind: "stock_movements", reference }).lean();
      if (duplicate && duplicate.item_id === itemId && duplicate.movement_type === movementType && Number(duplicate.quantity) === quantity) {
        return res.status(200).json({ message: "This stock movement was already recorded.", data: toPublicRecord(duplicate) });
      }
      return res.status(409).json({ message: "This stock movement reference has already been used." });
    }
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    throw error;
  } finally {
    await session.endSession();
  }
};

const dispensePrescription = async (prescriptionId, pharmacistName, actorId, res) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const prescription = await findRecord("prescriptions", prescriptionId).session(session);
      if (!prescription || prescription.status !== "Ordered") {
        throw Object.assign(new Error("Only ordered prescriptions can be dispensed."), { statusCode: 409 });
      }
      const quantity = Number(prescription.quantity);
      const itemId = String(prescription.inventory_item_id);
      const item = await findRecord("inventory_items", itemId).session(session);
      if (!item || item.stock_type !== "Medication") {
        throw Object.assign(new Error("The linked medication stock item was not found."), { statusCode: 409 });
      }
      const before = Number(item.stock_quantity || 0);
      if (!Number.isFinite(before) || before < quantity) {
        throw Object.assign(new Error("There is not enough medication stock to dispense this prescription."), { statusCode: 409 });
      }

      item.stock_quantity = before - quantity;
      item.updated_by = String(actorId);
      item.change_history = [
        ...(item.change_history || []),
        auditEntry("prescription dispensed", actorId, ["stock_quantity"]),
      ];
      await item.save({ session });

      const reference = `RX-DISP-${prescription.id}`;
      const [movement] = await AdminResource.create([{
        kind: "stock_movements",
        id: new mongoose.Types.ObjectId().toString(),
        item_id: itemId,
        item_name: item.name,
        movement_type: "Issue",
        quantity,
        reference,
        status: "Recorded",
        stock_before: before,
        stock_after: item.stock_quantity,
        created_by: String(actorId),
        updated_by: String(actorId),
        change_history: [auditEntry("prescription dispensing", actorId, ["stock_quantity"])],
      }], { session });

      prescription.status = "Dispensed";
      prescription.pharmacist_name = pharmacistName.trim();
      prescription.updated_by = String(actorId);
      prescription.change_history = [
        ...(prescription.change_history || []),
        auditEntry("dispensed", actorId, ["status", "pharmacist_name"]),
      ];
      await prescription.save({ session });
      result = {
        prescription: toPublicRecord(prescription.toObject()),
        stockMovement: toPublicRecord(movement.toObject()),
        stockRemaining: item.stock_quantity,
      };
    });
    return res.json({ message: "Prescription dispensed and medication stock updated.", data: result });
  } catch (error) {
    if (/transactions are only allowed on a replica set/i.test(error.message) || error.code === 20) {
      return res.status(503).json({ message: "Prescription dispensing requires MongoDB replica-set transaction support." });
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: "This prescription has already been dispensed." });
    }
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    throw error;
  } finally {
    await session.endSession();
  }
};

export const createAppointment = async (req, res, next) => {
  try {
    const {
      name, email, phone, dob, gender, dept, doctor, service, date, time, type,
      reason, message, consent,
    } = req.body;
    const appointmentType = type || "In-person";

    if (![name, email, phone, dept, date].every(isNonEmptyString) || consent !== true) {
      return res.status(400).json({ message: "Complete all required fields and provide contact consent." });
    }
    if (!["In-person", "Virtual"].includes(appointmentType)) {
      return res.status(400).json({ message: "Appointment format must be In-person or Virtual." });
    }
    if (time !== undefined && time !== "" &&
        (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) {
      return res.status(400).json({ message: "Appointment time must use the 24-hour HH:mm format." });
    }
    if ([doctor, service].some((value) => value != null && (typeof value !== "string" || value.length > 120))) {
      return res.status(400).json({ message: "Doctor and service selections must be valid and no longer than 120 characters." });
    }
    const appointmentDate = new Date(`${date}T00:00:00Z`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (!/^\S+@\S+\.\S+$/.test(email) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        Number.isNaN(appointmentDate.getTime()) || appointmentDate.toISOString().slice(0, 10) !== date ||
        appointmentDate < today) {
      return res.status(400).json({ message: "Enter a valid email address and a date that is not in the past." });
    }
    if (name.length > 120 || email.length > 254 || phone.length > 40 ||
        reason?.length > 5000 || message?.length > 5000) {
      return res.status(400).json({ message: "One or more fields exceed the allowed length." });
    }

    const patientMatches = await AdminResource.find({
      kind: "patients",
      email: email.trim().toLowerCase(),
    }).limit(2).lean();
    const linkedPatient = patientMatches.length === 1 ? patientMatches[0] : null;
    const record = await AdminResource.create({
      kind: "appointments",
      id: `APT-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
      patient_name: name.trim(),
      patient: name.trim(),
      email: email.trim().toLowerCase(),
      ...(linkedPatient ? { patient_id: String(linkedPatient.id || linkedPatient._id) } : {}),
      phone: phone.trim(),
      date_of_birth: dob || "",
      gender: gender || "",
      department: dept.trim(),
      specialty: dept.trim(),
      doctor_name: doctor?.trim() || "",
      service_name: service?.trim() || "",
      appointment_date: date,
      appointment_time: time || "",
      type: appointmentType,
      reason: reason || "",
      message: message || "",
      consent: true,
      status: "Pending",
    });

    return res.status(201).json({
      message: "Appointment request received. The hospital will contact you to confirm.",
      data: toPublicRecord(record.toObject()),
    });
  } catch (error) {
    return next(error);
  }
};

export const createContactMessage = async (req, res, next) => {
  try {
    const { name, email, phone, subject, message } = req.body;
    if (![name, email, message].every(isNonEmptyString)) {
      return res.status(400).json({ message: "Name, email, and message are required." });
    }
    if (name.length > 120 || email.length > 254 || message.length > 5000) {
      return res.status(400).json({ message: "One or more fields exceed the allowed length." });
    }

    const contact = await ContactMessage.create({ name, email, phone, subject, message });
    return res.status(201).json({
      message: "Message received. We will respond shortly.",
      data: { id: contact.id },
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
};

export const createNewsletterSubscription = async (req, res, next) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Enter a valid email address." });
    }

    try {
      await NewsletterSubscriber.create({ email });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(200).json({ message: "This email is already subscribed." });
      }
      if (error.name === "ValidationError") {
        return res.status(400).json({ message: error.message });
      }
      throw error;
    }

    return res.status(201).json({ message: "You are subscribed to hospital updates." });
  } catch (error) {
    return next(error);
  }
};

export const getPublicResource = async (req, res, next) => {
  try {
    const { resource } = req.params;
    const fields = publicResourceFields[resource];
    if (!fields) return res.status(404).json({ message: "Public resource not found." });

    const query = { kind: resource };
    if (resource !== "site_content") {
      query.$or = [
        { status: { $exists: false } },
        { status: { $in: ["Active", "Available", "active", "available"] } },
      ];
    }
    const records = await AdminResource.find(query)
      .sort({ name: 1, section: 1, field: 1 })
      .limit(250)
      .lean();

    return res.json({
      data: records.map((record) => Object.fromEntries([
        ["id", String(record._id)],
        ...fields.filter((field) => record[field] !== undefined).map((field) => [field, record[field]]),
      ])),
    });
  } catch (error) {
    return next(error);
  }
};

export const getPatientPortalData = async (req, res, next) => {
  try {
    if (req.user.role !== "user" || !req.user.isVerified) {
      return res.status(403).json({ message: "A verified patient portal account is required." });
    }

    const email = req.user.email.trim().toLowerCase();
    const patient = await AdminResource.findOne({
      kind: "patients",
      portal_user_id: String(req.user.id),
      email,
    }).lean();
    const patientId = patient ? String(patient.id || patient._id) : null;
    if (!patient) {
      return res.json({
        data: {
          profile: { name: req.user.userName, email },
          needsLink: true,
          walletCard: null,
          appointments: [],
          encounters: [],
          prescriptions: [],
          labOrders: [],
          radiologyOrders: [],
          invoices: [],
          telemedicineSessions: [],
        },
      });
    }
    const patientFilter = { patient_id: patientId };

    const loadRecords = async (kind, fields) => {
      const records = await AdminResource.find({ kind, ...patientFilter })
        .select(fields)
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      return records.map(toPublicRecord);
    };

    const [appointments, encounters, prescriptions, labOrders, radiologyOrders, invoices, telemedicineSessions, walletAccount] = await Promise.all([
      loadRecords("appointments", "id patient_name doctor_name department service_name appointment_date appointment_time status type"),
      loadRecords("encounters", "id encounter_number visit_date provider_name chief_complaint assessment plan status"),
      loadRecords("prescriptions", "id medication_name dose route frequency duration status createdAt"),
      loadRecords("lab_orders", "id test_name specimen priority status result result_unit reference_range createdAt"),
      loadRecords("radiology_orders", "id exam_name modality body_site status report createdAt"),
      loadRecords("invoices", "id service_name amount amountKobo invoice_date due_date status"),
      loadRecords("telemedicine_sessions", "id appointment_id provider_name scheduled_at meeting_url status"),
      WalletAccount.findOne({ patientRecordId: patientId })
        .select("cardNumber balanceKobo currency status createdAt")
        .lean(),
    ]);

    return res.json({
      data: {
        profile: patient ? {
          id: patientId,
          name: patient.name || patient.patient_name || req.user.userName,
          email,
          phone: patient.phone || "",
        } : {
          name: req.user.userName,
          email,
        },
        needsLink: false,
        walletCard: walletAccount ? {
          cardNumber: walletAccount.cardNumber,
          balanceKobo: walletAccount.balanceKobo,
          currency: walletAccount.currency,
          status: walletAccount.status,
          issuedAt: walletAccount.createdAt,
        } : null,
        appointments,
        encounters,
        prescriptions,
        labOrders,
        radiologyOrders,
        invoices,
        telemedicineSessions,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const linkPatientPortalAccount = async (req, res, next) => {
  try {
    if (req.user.role !== "user" || !req.user.isVerified) {
      return res.status(403).json({ message: "A verified patient portal account is required." });
    }
    const medicalRecordNumber = String(req.body.medicalRecordNumber || "").trim().toUpperCase();
    const dateOfBirth = String(req.body.dateOfBirth || "").trim();
    if (!medicalRecordNumber || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
      return res.status(400).json({ message: "Enter your medical record number and date of birth." });
    }

    const matches = await AdminResource.find({
      kind: "patients",
      medical_record_number: medicalRecordNumber,
      date_of_birth: dateOfBirth,
      email: req.user.email.trim().toLowerCase(),
    }).limit(2);
    if (matches.length !== 1) {
      return res.status(404).json({ message: "Patient details could not be verified. Contact the hospital registration desk." });
    }
    const patient = matches[0];
    if (patient.portal_user_id && patient.portal_user_id !== String(req.user.id)) {
      return res.status(409).json({ message: "This patient record is already linked to another portal account." });
    }
    const existingLink = await AdminResource.exists({
      kind: "patients",
      portal_user_id: String(req.user.id),
      _id: { $ne: patient._id },
    });
    if (existingLink) {
      return res.status(409).json({ message: "This portal account is already linked to another patient record." });
    }

    patient.portal_user_id = String(req.user.id);
    patient.change_history = [
      ...(patient.change_history || []),
      auditEntry("portal linked", req.user.id, ["portal_user_id"]),
    ];
    await patient.save();
    return res.json({ message: "Patient record linked securely." });
  } catch (error) {
    return next(error);
  }
};

export const getAdminResources = async (req, res, next) => {
  try {
    const { resource } = req.params;
    if (!allowedResources.has(resource)) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const sortField = req.query.orderBy === "created_at"
      ? "createdAt"
      : req.query.orderBy || "createdAt";
    const records = await AdminResource.find({ kind: resource })
      .sort({ [sortField]: req.query.ascending === "false" ? -1 : 1 })
      .limit(Math.min(Math.max(Number(req.query.limit) || 500, 1), 500))
      .lean();
    return res.json({ data: records.map(toPublicRecord) });
  } catch (error) {
    return next(error);
  }
};

const createAdmission = async (data, actorId, res) => {
  const session = await mongoose.startSession();
  const admissionId = data.id || new mongoose.Types.ObjectId().toString();
  let created;
  try {
    await session.withTransaction(async () => {
      const bed = await findRecord("beds", String(data.bed_id)).session(session);
      if (!bed || bed.status !== "Available") {
        throw Object.assign(new Error("Select an available bed for this admission."), { statusCode: 409 });
      }

      bed.status = "Occupied";
      bed.patient_id = data.patient_id;
      bed.patient_name = data.patient_name;
      bed.admission_id = admissionId;
      bed.change_history = [
        ...(bed.change_history || []),
        auditEntry("admission assigned", actorId, ["status", "patient_id"]),
      ];
      await bed.save({ session });

      const [admission] = await AdminResource.create([{
        ...data,
        id: admissionId,
        ward: bed.ward,
        bed_number: bed.bed_number,
        bed_id: String(bed.id || bed._id),
        kind: "admissions",
        created_by: String(actorId),
        updated_by: String(actorId),
        change_history: [auditEntry("admitted", actorId, Object.keys(data))],
      }], { session });
      created = toPublicRecord(admission.toObject());
    });
    return res.status(201).json({ message: "Patient admitted and bed assigned.", data: created });
  } catch (error) {
    if (/transactions are only allowed on a replica set/i.test(error.message) || error.code === 20) {
      return res.status(503).json({ message: "Admissions and bed assignment require MongoDB replica-set transaction support." });
    }
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    throw error;
  } finally {
    await session.endSession();
  }
};

const updateAdmission = async (admissionId, updates, actorId, res) => {
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      const admission = await findRecord("admissions", admissionId).session(session);
      if (!admission) throw Object.assign(new Error("Admission was not found."), { statusCode: 404 });

      const validationError = validateHospitalResource("admissions", updates, admission);
      if (validationError) throw Object.assign(new Error(validationError), { statusCode: 409 });
      if (updates.patient_id && String(updates.patient_id) !== String(admission.patient_id)) {
        throw Object.assign(new Error("An admission cannot be reassigned to another patient."), { statusCode: 409 });
      }
      if (updates.bed_id && String(updates.bed_id) !== String(admission.bed_id)) {
        throw Object.assign(new Error("Use the transfer bed field to change an occupied bed."), { statusCode: 409 });
      }

      const targetStatus = updates.status || admission.status;
      const transferBedId = String(updates.transfer_bed_id || "").trim();
      const isTransfer = targetStatus === "Transferred" && transferBedId.length > 0;
      if (targetStatus === "Transferred" && admission.status !== "Transferred" && !isTransfer) {
        throw Object.assign(new Error("Select an available transfer bed."), { statusCode: 400 });
      }

      if (isTransfer) {
        const oldBed = await findRecord("beds", String(admission.bed_id)).session(session);
        const newBed = await findRecord("beds", transferBedId).session(session);
        if (!newBed || newBed.status !== "Available" || String(newBed.id || newBed._id) === String(admission.bed_id)) {
          throw Object.assign(new Error("Select a different available bed for this transfer."), { statusCode: 409 });
        }
        if (!oldBed || oldBed.admission_id !== String(admission.id)) {
          throw Object.assign(new Error("The current bed assignment is inconsistent; contact an administrator."), { statusCode: 409 });
        }

        oldBed.status = "Available";
        oldBed.patient_id = undefined;
        oldBed.patient_name = undefined;
        oldBed.admission_id = undefined;
        oldBed.change_history = [...(oldBed.change_history || []), auditEntry("patient transferred", actorId, ["status", "patient_id"])];
        await oldBed.save({ session });

        newBed.status = "Occupied";
        newBed.patient_id = admission.patient_id;
        newBed.patient_name = admission.patient_name;
        newBed.admission_id = String(admission.id);
        newBed.change_history = [...(newBed.change_history || []), auditEntry("patient transferred in", actorId, ["status", "patient_id"])];
        await newBed.save({ session });

        admission.bed_id = String(newBed.id || newBed._id);
        admission.ward = newBed.ward;
        admission.bed_number = newBed.bed_number;
      }

      if (["Discharged", "Cancelled"].includes(targetStatus) && admission.status !== targetStatus) {
        const bed = await findRecord("beds", String(admission.bed_id)).session(session);
        if (!bed || bed.admission_id !== String(admission.id)) {
          throw Object.assign(new Error("The current bed assignment is inconsistent; contact an administrator."), { statusCode: 409 });
        }
        bed.status = "Available";
        bed.patient_id = undefined;
        bed.patient_name = undefined;
        bed.admission_id = undefined;
        bed.change_history = [...(bed.change_history || []), auditEntry("bed released", actorId, ["status", "patient_id"])];
        await bed.save({ session });
      }

      const changedFields = Object.keys(updates);
      if (isTransfer) changedFields.push("bed_id", "ward", "bed_number");
      delete updates.bed_id;
      delete updates.transfer_bed_id;
      Object.assign(admission, updates, { id: admission.id });
      admission.updated_by = String(actorId);
      admission.change_history = [
        ...(admission.change_history || []),
        auditEntry("updated", actorId, changedFields),
      ];
      await admission.save({ session });
      updated = toPublicRecord(admission.toObject());
    });
    return res.json({ message: "Admission updated.", data: updated });
  } catch (error) {
    if (/transactions are only allowed on a replica set/i.test(error.message) || error.code === 20) {
      return res.status(503).json({ message: "Admissions and bed assignment require MongoDB replica-set transaction support." });
    }
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    throw error;
  } finally {
    await session.endSession();
  }
};

const synchronizeAppointmentTelemedicine = async (appointment, actorId) => {
  const appointmentId = String(appointment.id || appointment._id);
  const existing = await AdminResource.findOne({
    kind: "telemedicine_sessions",
    appointment_id: appointmentId,
  });
  const shouldSchedule = appointment.type === "Virtual" &&
    ["Approved", "Scheduled"].includes(appointment.status);

  if (!shouldSchedule) {
    const shouldCancel = ["Rejected", "Cancelled"].includes(appointment.status) ||
      (appointment.type !== "Virtual" && ["Approved", "Scheduled"].includes(appointment.status));
    if (existing && shouldCancel &&
        !["Completed", "Cancelled"].includes(existing.status)) {
      existing.status = "Cancelled";
      existing.updated_by = String(actorId);
      existing.change_history = [
        ...(existing.change_history || []),
        auditEntry("appointment cancelled", actorId, ["status"]),
      ];
      await existing.save();
    }
    return;
  }

  const sessionData = {
    patient_id: appointment.patient_id,
    patient_email: appointment.email?.trim().toLowerCase(),
    patient_name: appointment.patient_name,
    appointment_id: appointmentId,
    provider_name: appointment.doctor_name || "Hospital clinical team",
    scheduled_at: `${appointment.appointment_date}T${appointment.appointment_time}`,
  };
  const validationError = validateHospitalResource(
    "telemedicine_sessions",
    { ...sessionData, status: existing?.status || "Scheduled" },
    existing
  );
  if (validationError) throw Object.assign(new Error(validationError), { statusCode: 409 });
  if (existing && ["Completed", "Cancelled"].includes(existing.status)) {
    throw Object.assign(new Error("This telemedicine session is already closed and cannot be rescheduled."), { statusCode: 409 });
  }
  if (existing && existing.status !== "Scheduled" &&
      existing.scheduled_at !== sessionData.scheduled_at) {
    throw Object.assign(new Error("A telemedicine session cannot be rescheduled after it has started."), { statusCode: 409 });
  }

  let roomName = existing?.room_name;
  let meetingUrl = existing?.meeting_url;

  if (!roomName && isDailyConfigured()) {
    roomName = `avenor-${appointmentId}-${Date.now()}`;
    try {
      await createVideoRoom(roomName, {
        properties: {
          enable_prejoin_ui: true,
          enable_knocking: true,
          start_video_off: true,
          start_audio_off: false,
          lang: "en",
        },
      });
      meetingUrl = getRoomUrl(roomName);
    } catch (error) {
      console.error("Failed to create Daily.co room:", error);
    }
  }

  if (existing) {
    Object.assign(existing, sessionData, { id: existing.id });
    if (roomName) existing.room_name = roomName;
    if (meetingUrl) existing.meeting_url = meetingUrl;
    existing.updated_by = String(actorId);
    existing.change_history = [
      ...(existing.change_history || []),
      auditEntry("appointment details synchronized", actorId, Object.keys(sessionData)),
    ];
    await existing.save();
    return;
  }

  const sessionId = `TM-${appointmentId}`;
  try {
    await AdminResource.create({
      ...sessionData,
      kind: "telemedicine_sessions",
      id: sessionId,
      room_name: roomName,
      meeting_url: meetingUrl,
      status: "Scheduled",
      created_by: String(actorId),
      updated_by: String(actorId),
      change_history: [auditEntry("created from virtual appointment", actorId, Object.keys(sessionData))],
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const concurrentSession = await findRecord("telemedicine_sessions", sessionId);
    if (!concurrentSession) throw error;
    Object.assign(concurrentSession, sessionData, { id: concurrentSession.id });
    if (roomName) concurrentSession.room_name = roomName;
    if (meetingUrl) concurrentSession.meeting_url = meetingUrl;
    concurrentSession.updated_by = String(actorId);
    await concurrentSession.save();
  }
};

const updateAppointment = async (appointmentId, updates, actorId, res) => {
  const appointment = await findRecord("appointments", appointmentId);
  if (!appointment) return res.status(404).json({ message: "Appointment was not found." });

  const validationError = validateHospitalResource("appointments", updates, appointment);
  if (validationError) {
    const statusCode = /locked|cannot change status/i.test(validationError) ? 409 : 400;
    return res.status(statusCode).json({ message: validationError });
  }

  const previousStatus = appointment.status || "Pending";
  const previousNotificationFields = {
    appointment_date: appointment.appointment_date,
    appointment_time: appointment.appointment_time,
    type: appointment.type || "In-person",
    email: appointment.email,
    doctor_name: appointment.doctor_name,
    service_name: appointment.service_name,
    department: appointment.department,
  };
  Object.assign(appointment, updates, { id: appointment.id });
  appointment.type = appointment.type || "In-person";
  appointment.updated_by = String(actorId);
  appointment.change_history = [
    ...(appointment.change_history || []),
    auditEntry("updated", actorId, Object.keys(updates)),
  ];
  await appointment.save();

  try {
    await synchronizeAppointmentTelemedicine(appointment, actorId);
  } catch (error) {
    console.error("Appointment telemedicine session update failed:", error.message);
    return res.status(error.statusCode || 503).json({
      message: `Appointment was saved, but its telemedicine session could not be updated. ${error.message}`,
    });
  }

  const notificationStatuses = ["Approved", "Scheduled", "Rejected", "Cancelled"];
  const changedNotificationField = Object.entries(previousNotificationFields).some(([field, value]) =>
    updates[field] !== undefined && String(updates[field]) !== String(value ?? "")
  );
  const shouldNotify = notificationStatuses.includes(appointment.status) &&
    (!appointment.email_notification_sent_at ||
      appointment.status !== previousStatus ||
      changedNotificationField);

  if (shouldNotify) {
    try {
      await sendAppointmentNotification(appointment);
      appointment.email_notification_sent_at = new Date().toISOString();
      await appointment.save();
    } catch (error) {
      console.error("Appointment notification email failed:", error.message);
      return res.status(502).json({
        message: "Appointment was saved, but the patient email could not be sent. Check SMTP configuration and save again to retry.",
      });
    }
  }

  return res.json({
    message: "Appointment updated.",
    data: toPublicRecord(appointment.toObject()),
  });
};

export const createAdminResource = async (req, res, next) => {
  try {
    const { resource } = req.params;
    if (!allowedResources.has(resource)) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const data = cleanRecord(req.body);
    if (resource === "patients") {
      data.email = String(data.email || "").trim().toLowerCase();
      if (!data.name?.trim() || !data.email || !data.phone?.trim() || !data.date_of_birth) {
        return res.status(400).json({ message: "Patient name, email, phone, and date of birth are required." });
      }
      if (!isValidDateOnly(data.date_of_birth) || data.date_of_birth > new Date().toISOString().slice(0, 10)) {
        return res.status(400).json({ message: "Enter a valid date of birth that is not in the future." });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
        return res.status(400).json({ message: "Enter a valid patient email address." });
      }
      if (!data.medical_record_number) {
        data.medical_record_number = `AVH-MRN-${randomBytes(6).toString("hex").toUpperCase()}`;
      } else {
        data.medical_record_number = String(data.medical_record_number).trim().toUpperCase();
      }
    }
    if (isHospitalResource(resource) || (resource === "invoices" && data.patient_id)) {
      const fieldError = validateHospitalResourceFields(resource, data);
      if (fieldError) return res.status(400).json({ message: fieldError });
      if (isHospitalResource(resource) && !data.status) {
        data.status = defaultHospitalStatus(resource);
      }
      if (resource === "inventory_items") data.stock_quantity = 0;
      const patientLinkError = await linkPatientRecord(data);
      if (patientLinkError) return res.status(400).json({ message: patientLinkError });
      if (resource === "prescriptions") {
        const itemLinkError = await linkInventoryItem(data);
        if (itemLinkError) return res.status(400).json({ message: itemLinkError });
      }
      if (["payroll_entries", "staff_shifts", "leave_requests"].includes(resource)) {
        const staffLinkError = await linkStaffRecord(data);
        if (staffLinkError) return res.status(400).json({ message: staffLinkError });
      }
      const validationError = validateHospitalResource(resource, data);
      if (validationError) return res.status(400).json({ message: validationError });
    }
    if (resource === "stock_movements") return await createStockMovement(data, req, res);
    if (resource === "admissions") {
      delete data.transfer_bed_id;
      return await createAdmission(data, req.user.id, res);
    }
    if (resource === "payroll_entries") {
      const gross = Number(data.gross_amount);
      const deductions = Number(data.deductions);
      const allowances = Number(data.allowances || 0);
      if (deductions > gross) return res.status(400).json({ message: "Deductions cannot exceed gross pay." });
      data.net_amount = Number((gross + allowances - deductions).toFixed(2));
    }
    if (
      resource === "invoices" &&
      (data.payment_method === "hospital_wallet" || data.wallet_account_id || data.payment_reference)
    ) {
      return res.status(400).json({ message: "Wallet payment invoices can only be created by the wallet payment workflow." });
    }
    if (resource === "invoices" && ["paid", "partial", "refunded"].includes(String(data.status || "").toLowerCase())) {
      return res.status(400).json({ message: "Invoice payment status can only be updated by a verified payment workflow." });
    }
    const record = await AdminResource.create({
      ...data,
      kind: resource,
      id: data.id || new mongoose.Types.ObjectId().toString(),
      ...(isHospitalResource(resource) ? {
        created_by: String(req.user.id),
        updated_by: String(req.user.id),
        change_history: [auditEntry("created", req.user.id, Object.keys(data))],
      } : {}),
    });
    return res.status(201).json({ data: toPublicRecord(record.toObject()) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "A record with that ID or medical record number already exists." });
    }
    return next(error);
  }
};

export const updateAdminResource = async (req, res, next) => {
  try {
    const { resource, id } = req.params;
    if (!allowedResources.has(resource)) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const record = await findRecord(resource, id);
    if (!record) return res.status(404).json({ message: "Record not found." });
    if (
      resource === "invoices" &&
      (record.payment_method === "hospital_wallet" || ["paid", "partial", "refunded"].includes(String(record.status || "").toLowerCase()))
    ) {
      return res.status(409).json({ message: "Invoices with recorded payments cannot be edited." });
    }
    const updates = cleanRecord(req.body);
    if (resource === "patients" && updates.email !== undefined) {
      updates.email = String(updates.email).trim().toLowerCase();
    }
    if (resource === "patients" && updates.medical_record_number !== undefined) {
      updates.medical_record_number = String(updates.medical_record_number).trim().toUpperCase();
    }
    if (resource === "appointments" && updates.email !== undefined) {
      updates.email = String(updates.email).trim().toLowerCase();
    }
    if (
      resource === "patients" &&
      updates.date_of_birth !== undefined &&
      (!isValidDateOnly(updates.date_of_birth) || updates.date_of_birth > new Date().toISOString().slice(0, 10))
    ) {
      return res.status(400).json({ message: "Enter a valid date of birth that is not in the future." });
    }
    if (isHospitalResource(resource) || (resource === "invoices" && (updates.patient_id || record.patient_id))) {
      const fieldError = validateHospitalResourceFields(resource, updates);
      if (fieldError) return res.status(400).json({ message: fieldError });
      const patientLinkError = await linkPatientRecord(updates, record);
      if (patientLinkError) return res.status(400).json({ message: patientLinkError });
      if (resource === "prescriptions") {
        const itemLinkError = await linkInventoryItem(updates, record);
        if (itemLinkError) return res.status(400).json({ message: itemLinkError });
      }
      if (["payroll_entries", "staff_shifts", "leave_requests"].includes(resource)) {
        const staffLinkError = await linkStaffRecord(updates, record);
        if (staffLinkError) return res.status(400).json({ message: staffLinkError });
      }
      const validationError = validateHospitalResource(resource, updates, record);
      if (validationError) {
        const statusCode = /locked|cannot change status/i.test(validationError) ? 409 : 400;
        return res.status(statusCode).json({ message: validationError });
      }
    }
    if (resource === "appointments") {
      return await updateAppointment(String(record.id || record._id), updates, req.user.id, res);
    }
    if (resource === "admissions") {
      return await updateAdmission(String(record.id || record._id), updates, req.user.id, res);
    }
    if (resource === "beds") {
      if (
        (updates.status && updates.status !== record.status &&
          (updates.status === "Occupied" || record.status === "Occupied")) ||
        (record.status === "Occupied" &&
          ["ward", "bed_number", "patient_id", "patient_name", "admission_id"].some((field) =>
            updates[field] !== undefined && String(updates[field]) !== String(record[field] ?? "")
          ))
      ) {
        return res.status(409).json({ message: "Bed occupancy and release can only be changed through the admission workflow." });
      }
    }
    if (resource === "prescriptions" && updates.status === "Dispensed") {
      const immutableFields = [
        "patient_id", "inventory_item_id", "medication_name", "dose", "route",
        "frequency", "duration", "quantity", "refills", "prescriber_name",
        "instructions", "encounter_id",
      ];
      const changedClinicalField = immutableFields.some((field) =>
        updates[field] !== undefined && String(updates[field]) !== String(record[field] ?? "")
      );
      if (changedClinicalField) {
        return res.status(409).json({ message: "Prescription details cannot be changed while dispensing. Create a corrected order instead." });
      }
      if (!String(updates.pharmacist_name || "").trim()) {
        return res.status(400).json({ message: "The dispensing pharmacist is required." });
      }
      return await dispensePrescription(
        String(record.id || record._id),
        String(updates.pharmacist_name),
        req.user.id,
        res
      );
    }
    if (
      resource === "inventory_items" &&
      updates.stock_quantity !== undefined &&
      Number(updates.stock_quantity) !== Number(record.stock_quantity || 0)
    ) {
      return res.status(409).json({ message: "On-hand stock can only be changed through a recorded stock movement." });
    }
    if (resource === "payroll_entries") {
      const gross = Number(updates.gross_amount ?? record.gross_amount);
      const deductions = Number(updates.deductions ?? record.deductions);
      const allowances = Number(updates.allowances ?? record.allowances ?? 0);
      if (deductions > gross) return res.status(400).json({ message: "Deductions cannot exceed gross pay." });
      updates.net_amount = Number((gross + allowances - deductions).toFixed(2));
    }
    if (
      resource === "invoices" &&
      ["paid", "partial", "refunded"].includes(String(updates.status || "").toLowerCase())
    ) {
      return res.status(400).json({ message: "Invoice payment status can only be updated by a verified payment workflow." });
    }

    Object.assign(record, updates, { id: record.id });
    if (isHospitalResource(resource)) {
      record.updated_by = String(req.user.id);
      record.change_history = [
        ...(record.change_history || []),
        auditEntry("updated", req.user.id, Object.keys(updates)),
      ];
    }
    await record.save();
    return res.json({ data: toPublicRecord(record.toObject()) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "A record with that ID or medical record number already exists." });
    }
    return next(error);
  }
};

export const deleteAdminResource = async (req, res, next) => {
  try {
    const { resource, id } = req.params;
    if (!allowedResources.has(resource)) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const record = await findRecord(resource, id);
    if (!record) return res.status(404).json({ message: "Record not found." });
    if (isHospitalResource(resource)) {
      return res.status(409).json({ message: "Hospital workflow records are retained for audit. Cancel or close the record instead." });
    }
    if (
      resource === "invoices" &&
      (record.payment_method === "hospital_wallet" || ["paid", "partial", "refunded"].includes(String(record.status || "").toLowerCase()))
    ) {
      return res.status(409).json({ message: "Invoices with recorded payments cannot be deleted." });
    }
    if (resource === "patients" && await WalletAccount.exists({ patientRecordId: String(record.id || record._id) })) {
      return res.status(409).json({ message: "Patients with hospital wallet cards cannot be deleted. Suspend the card instead." });
    }
    await record.deleteOne();
    return res.json({ message: "Record deleted." });
  } catch (error) {
    return next(error);
  }
};

export const getAdminStats = async (req, res, next) => {
  try {
    const rangeDays = req.query.rangeDays === undefined ? null : Number(req.query.rangeDays);
    if (rangeDays !== null && ![7, 30, 90, 365].includes(rangeDays)) {
      return res.status(400).json({ message: "Analytics range must be 7, 30, 90, or 365 days." });
    }

    const rangeStart = new Date();
    rangeStart.setUTCHours(0, 0, 0, 0);
    if (rangeDays !== null) rangeStart.setUTCDate(rangeStart.getUTCDate() - rangeDays + 1);

    const trendStart = new Date();
    trendStart.setUTCDate(1);
    trendStart.setUTCHours(0, 0, 0, 0);
    if (rangeDays !== null) {
      trendStart.setTime(rangeStart.getTime());
      if (rangeDays > 30) trendStart.setUTCDate(1);
    } else {
      trendStart.setUTCMonth(trendStart.getUTCMonth() - 5);
    }
    const createdAtFilter = rangeDays === null ? {} : { createdAt: { $gte: rangeStart } };
    const bucketFormat = rangeDays !== null && rangeDays <= 30 ? "%Y-%m-%d" : "%Y-%m";

    const [groups, statusGroups, revenueResult, appointmentToday, monthlyGroups] = await Promise.all([
      AdminResource.aggregate([
        ...(rangeDays === null ? [] : [{ $match: createdAtFilter }]),
        { $group: { _id: "$kind", count: { $sum: 1 } } },
      ]),
      AdminResource.aggregate([
        ...(rangeDays === null ? [] : [{ $match: createdAtFilter }]),
        { $match: { status: { $exists: true } } },
        { $group: { _id: { kind: "$kind", status: { $toLower: { $toString: "$status" } } }, count: { $sum: 1 } } },
      ]),
      AdminResource.aggregate([
        { $match: { kind: "invoices", status: { $regex: /^paid$/i }, ...createdAtFilter } },
        { $group: { _id: null, total: { $sum: { $ifNull: ["$amount", 0] } } } },
      ]),
      AdminResource.countDocuments({
        kind: "appointments",
        appointment_date: new Date().toISOString().slice(0, 10),
      }),
      AdminResource.aggregate([
        { $match: { kind: { $in: ["patients", "appointments", "invoices"] }, createdAt: { $gte: rangeDays === null ? trendStart : rangeStart } } },
        {
          $group: {
            _id: {
              kind: "$kind",
              bucket: { $dateToString: { format: bucketFormat, date: "$createdAt" } },
            },
            count: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$kind", "invoices"] },
                      { $eq: [{ $toLower: { $ifNull: [{ $toString: "$status" }, ""] } }, "paid"] },
                    ],
                  },
                  { $ifNull: ["$amount", 0] },
                  0,
                ],
              },
            },
          },
        },
        { $sort: { "_id.bucket": 1 } },
      ]),
    ]);

    const statuses = {};
    for (const { _id, count } of statusGroups) {
      statuses[_id.kind] ||= {};
      statuses[_id.kind][_id.status] = count;
    }

    const monthRows = new Map();
    if (rangeDays !== null && rangeDays <= 30) {
      for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
        const day = new Date();
        day.setUTCHours(0, 0, 0, 0);
        day.setUTCDate(day.getUTCDate() - offset);
        const key = day.toISOString().slice(0, 10);
        monthRows.set(key, {
          month: day.toLocaleString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
          patients: 0,
          appointments: 0,
          revenue: 0,
        });
      }
    } else {
      const firstMonth = new Date(trendStart);
      firstMonth.setUTCDate(1);
      firstMonth.setUTCHours(0, 0, 0, 0);
      const currentMonth = new Date();
      currentMonth.setUTCDate(1);
      currentMonth.setUTCHours(0, 0, 0, 0);
      for (const month = new Date(firstMonth); month <= currentMonth; month.setUTCMonth(month.getUTCMonth() + 1)) {
        const key = month.toISOString().slice(0, 7);
        monthRows.set(key, {
          month: month.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
          patients: 0,
          appointments: 0,
          revenue: 0,
        });
      }
    }

    for (const { _id, count, revenue: monthRevenue } of monthlyGroups) {
      const row = monthRows.get(_id.bucket);
      if (!row) continue;
      if (_id.kind === "patients") row.patients = count;
      if (_id.kind === "appointments") row.appointments = count;
      if (_id.kind === "invoices") row.revenue = monthRevenue;
    }

    return res.json({
      counts: Object.fromEntries(groups.map(({ _id, count }) => [_id, count])),
      statuses,
      todayAppointments: appointmentToday,
      revenue: revenueResult[0]?.total || 0,
      monthly: Array.from(monthRows.values()),
      contactMessages: await ContactMessage.countDocuments(),
    });
  } catch (error) {
    return next(error);
  }
};
