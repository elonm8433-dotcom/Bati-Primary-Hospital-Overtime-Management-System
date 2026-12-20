import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, trim: true, lowercase: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['ADMIN', 'REVIEWER', 'DEPARTMENT'], required: true, index: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null, index: true },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
  mustChangePassword: { type: Boolean, default: true },
  canAddVisitor: { type: Boolean, default: false },
  isPrimaryAdmin: { type: Boolean, default: false },
  legacyId: { type: String, default: '', index: true },
  lastLoginAt: { type: Date, default: null }
}, { timestamps: true });

userSchema.index({ role: 1, department: 1, status: 1 });
export default mongoose.model('User', userSchema);
