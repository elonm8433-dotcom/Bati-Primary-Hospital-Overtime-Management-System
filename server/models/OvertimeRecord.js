import mongoose from 'mongoose';
import { OVERTIME_KEYS, STATUSES } from '../../shared/constants/overtime.js';

const overtimeRecordSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
  employeeNameSnapshot: { type: String, required: true },
  salarySnapshot: { type: Number, required: true, min: 0 },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  homeDepartment: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdByUsername: { type: String, default: '' },
  ethiopianYear: { type: Number, required: true, min: 1900, index: true },
  ethiopianMonth: { type: Number, required: true, min: 1, max: 13, index: true },
  inputs: { type: Map, of: Number, default: () => Object.fromEntries(OVERTIME_KEYS.map((k) => [k, 0])) },
  calendarAssignments: { type: [{ day: { type: Number, min: 1, max: 31 }, slot: { type: String, enum: ['NORMAL', 'DAY', 'NIGHT'] } }], default: [] },
  calendarNormalDays: { type: [Number], default: [] },
  calendarNormalDaySlots: { type: [{ day: { type: Number, min: 1, max: 31 }, slot: { type: String, enum: ['DAY', 'NIGHT'] } }], default: [] },
  actualHours: { type: Number, default: 0 },
  weightedHours: { type: Number, default: 0 },
  onCallWeightedHours: { type: Number, default: 0 },
  hourlyRate: { type: Number, default: 0 },
  totalPayment: { type: Number, default: 0 },
  submissionCount: { type: Number, default: 1, min: 0, max: 3 },
  status: { type: String, enum: Object.values(STATUSES), default: 'SUBMITTED', index: true },
  isVisitor: { type: Boolean, default: false, index: true },
  rejectionReason: { type: String, default: '' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  approvedByUsername: { type: String, default: '' },
  approvedAt: { type: Date, default: null },
  adminNotification: { type: String, default: '' },
  notificationAt: { type: Date, default: null },
  notificationBy: { type: String, default: '' },
  notificationResolved: { type: Boolean, default: false },
  legacyId: { type: String, default: '', index: true }
}, { timestamps: true, minimize: false });

// One active monthly record per employee, entry department and visitor source.
overtimeRecordSchema.index(
  { employee: 1, department: 1, ethiopianYear: 1, ethiopianMonth: 1, isVisitor: 1 },
  { unique: true }
);
overtimeRecordSchema.index({ ethiopianYear: 1, ethiopianMonth: 1, status: 1, department: 1 });
overtimeRecordSchema.index({ homeDepartment: 1, ethiopianYear: 1, ethiopianMonth: 1, status: 1 });
overtimeRecordSchema.index({ employeeNameSnapshot: 1, updatedAt: -1 });
overtimeRecordSchema.index({ createdByUsername: 1, updatedAt: -1 });

overtimeRecordSchema.methods.inputValue = function inputValue(key) {
  return Number(this.inputs?.get?.(key) ?? this.inputs?.[key] ?? 0);
};

export default mongoose.model('OvertimeRecord', overtimeRecordSchema);
