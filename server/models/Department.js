import mongoose from 'mongoose';

const departmentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, unique: true },
  coverageEmployees: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
  workMode: { type: String, enum: ['ONCALL', 'DUTY'], default: 'ONCALL' },
  visitorType: { type: String, enum: ['STATIC', 'VISITOR'], default: 'STATIC', index: true },
  createdBy: { type: String, default: 'SYSTEM' },
  legacyId: { type: String, default: '', index: true }
}, { timestamps: true });

departmentSchema.index({ status: 1, visitorType: 1 });
export default mongoose.model('Department', departmentSchema);
