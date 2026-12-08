import mongoose from "mongoose";
import AdminResource from "../models/AdminResource.js";
import ContactMessage from "../models/ContactMessage.js";
import NewsletterSubscriber from "../models/NewsletterSubscriber.js";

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
      name, email, phone, dob, gender, dept, doctor, service, date, time, type,
      reason, message, consent,
    } = req.body;

    if (![name, email, phone, dept, date].every(isNonEmptyString) || consent !== true) {
      return res.status(400).json({ message: "Complete all required fields and provide contact consent." });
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

    const record = await AdminResource.create({
      kind: "appointments",
      id: `APT-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
      patient_name: name.trim(),
      patient: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      date_of_birth: dob || "",
      gender: gender || "",
      department: dept.trim(),
      specialty: dept.trim(),
      doctor_name: doctor?.trim() || "",
      service_name: service?.trim() || "",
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
