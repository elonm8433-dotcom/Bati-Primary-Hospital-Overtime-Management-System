import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  record: { type: mongoose.Schema.Types.ObjectId, ref: 'OvertimeRecord', required: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  ethiopianYear: { type: Number, required: true },
  ethiopianMonth: { type: Number, required: true },
  message: { type: String, required: true },
  sentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sentByUsername: { type: String, default: '' },
  resolved: { type: Boolean, default: false, index: true }
}, { timestamps: true });

notificationSchema.index({ record: 1 }, { unique: true });
notificationSchema.index({ department: 1, resolved: 1, createdAt: -1 });
export default mongoose.model('Notification', notificationSchema);
