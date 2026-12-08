import mongoose from "mongoose";
import AdminResource from "../models/AdminResource.js";

export const findRecord = (resource, id) => {
  const query = { kind: resource };
  if (mongoose.isValidObjectId(id)) query.$or = [{ _id: id }, { id }];
  else query.id = id;
  return AdminResource.findOne(query);
};

export const auditEntry = (action, actorId, fields = []) => ({
  action,
  actor_id: String(actorId || ""),
  fields,
  timestamp: new Date().toISOString(),
});
