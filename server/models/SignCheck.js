import mongoose from 'mongoose';
import { OVERTIME_KEYS } from '../../shared/constants/overtime.js';

const signCheckSchema = new mongoose.Schema({
  ethiopianYear: { type: Number, required: true },
  ethiopianMonth: { type: Number, required: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  employeeName: { type: String, required: true },
  signedInputs: { type: Map, of: Number, default: () => Object.fromEntries(OVERTIME_KEYS.map((k) => [k, 0])) },
  checkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  checkedByUsername: { type: String, default: '' },
  result: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

signCheckSchema.index({ department: 1, employee: 1, ethiopianYear: 1, ethiopianMonth: 1 }, { unique: true });
export default mongoose.model('SignCheck', signCheckSchema);
