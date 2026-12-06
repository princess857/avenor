import mongoose from "mongoose";
import AdminResource from "../models/AdminResource.js";
import ContactMessage from "../models/ContactMessage.js";

const allowedResources = new Set([
  "appointments",
  "patients",
  "doctors",
  "departments",
  "staff",
  "services",
  "invoices",
  "notifications",
  "site_content",
  "activity_logs",
  "settings",
]);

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
  const { _id, __v, kind, createdAt, updatedAt, ...data } = body;
  return data;
};

const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;

const findRecord = (resource, id) => {
  const query = { kind: resource };
  if (mongoose.isValidObjectId(id)) query.$or = [{ _id: id }, { id }];
  else query.id = id;
  return AdminResource.findOne(query);
};

export const createAppointment = async (req, res, next) => {
  try {
    const {
      name, email, phone, dob, gender, dept, doctor, date, time, type,
      reason, message, consent,
    } = req.body;

    if (![name, email, phone, dept, date].every(isNonEmptyString) || consent !== true) {
      return res.status(400).json({ message: "Complete all required fields and provide contact consent." });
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

    const record = await AdminResource.create({
      kind: "appointments",
      id: `APT-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
      patient_name: name.trim(),
      patient: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      date_of_birth: dob || "",
      gender: gender || "",
      department: dept,
      specialty: dept,
      doctor_name: doctor || "",
      appointment_date: date,
      appointment_time: time || "",
      type: type || "In-person",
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

export const createAdminResource = async (req, res, next) => {
  try {
    const { resource } = req.params;
    if (!allowedResources.has(resource)) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const data = cleanRecord(req.body);
    const record = await AdminResource.create({
      ...data,
      kind: resource,
      id: data.id || new mongoose.Types.ObjectId().toString(),
    });
    return res.status(201).json({ data: toPublicRecord(record.toObject()) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "A record with that id already exists." });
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

    Object.assign(record, cleanRecord(req.body), { id: record.id });
    await record.save();
    return res.json({ data: toPublicRecord(record.toObject()) });
  } catch (error) {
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
    await record.deleteOne();
    return res.json({ message: "Record deleted." });
  } catch (error) {
    return next(error);
  }
};

export const getAdminStats = async (_req, res, next) => {
  try {
    const trendStart = new Date();
    trendStart.setUTCDate(1);
    trendStart.setUTCHours(0, 0, 0, 0);
    trendStart.setUTCMonth(trendStart.getUTCMonth() - 5);

    const [groups, statusGroups, revenueResult, appointmentToday, monthlyGroups] = await Promise.all([
      AdminResource.aggregate([{ $group: { _id: "$kind", count: { $sum: 1 } } }]),
      AdminResource.aggregate([
        { $match: { status: { $exists: true } } },
        { $group: { _id: { kind: "$kind", status: { $toLower: { $toString: "$status" } } }, count: { $sum: 1 } } },
      ]),
      AdminResource.aggregate([
        { $match: { kind: "invoices", status: { $regex: /^paid$/i } } },
        { $group: { _id: null, total: { $sum: { $ifNull: ["$amount", 0] } } } },
      ]),
      AdminResource.countDocuments({
        kind: "appointments",
        appointment_date: new Date().toISOString().slice(0, 10),
      }),
      AdminResource.aggregate([
        { $match: { kind: { $in: ["patients", "appointments", "invoices"] }, createdAt: { $gte: trendStart } } },
        {
          $group: {
            _id: {
              kind: "$kind",
              month: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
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
        { $sort: { "_id.month": 1 } },
      ]),
    ]);

    const statuses = {};
    for (const { _id, count } of statusGroups) {
      statuses[_id.kind] ||= {};
      statuses[_id.kind][_id.status] = count;
    }

    const monthRows = new Map();
    for (let offset = 5; offset >= 0; offset -= 1) {
      const month = new Date();
      month.setUTCDate(1);
      month.setUTCHours(0, 0, 0, 0);
      month.setUTCMonth(month.getUTCMonth() - offset);
      monthRows.set(month.toISOString().slice(0, 7), {
        month: month.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
        patients: 0,
        appointments: 0,
        revenue: 0,
      });
    }

    for (const { _id, count, revenue: monthRevenue } of monthlyGroups) {
      const row = monthRows.get(_id.month);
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
