import mongoose from 'mongoose';

const historySchema = new mongoose.Schema({
  record: { type: mongoose.Schema.Types.ObjectId, ref: 'OvertimeRecord', required: true, index: true },
  version: { type: Number, required: true },
  action: { type: String, required: true },
  previousData: { type: mongoose.Schema.Types.Mixed, default: null },
  newData: { type: mongoose.Schema.Types.Mixed, default: null },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  changedByUsername: { type: String, default: '' }
}, { timestamps: true });

historySchema.index({ record: 1, version: -1 });
export default mongoose.model('OvertimeHistory', historySchema);
