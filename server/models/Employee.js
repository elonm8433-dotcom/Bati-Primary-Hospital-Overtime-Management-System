import mongoose from 'mongoose';

const employeeSchema = new mongoose.Schema({
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  fullName: { type: String, required: true, trim: true },
  monthlySalary: { type: Number, required: true, min: 0.01 },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
  legacyId: { type: String, default: '', index: true }
}, { timestamps: true });

employeeSchema.index({ department: 1, status: 1, fullName: 1 });
employeeSchema.index({ legacyId: 1, status: 1 });
export default mongoose.model('Employee', employeeSchema);
