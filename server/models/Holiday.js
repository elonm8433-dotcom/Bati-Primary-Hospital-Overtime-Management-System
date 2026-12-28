import mongoose from 'mongoose';

const holidaySchema = new mongoose.Schema({
  ethiopianYear: { type: Number, required: true, index: true },
  ethiopianMonth: { type: Number, required: true, min: 1, max: 13 },
  ethiopianDay: { type: Number, required: true },
  name: { type: String, required: true, trim: true },
  type: { type: String, default: 'PUBLIC' },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

holidaySchema.index({ ethiopianYear: 1, ethiopianMonth: 1, ethiopianDay: 1 }, { unique: true });
holidaySchema.index({ name: 1 });
export default mongoose.model('Holiday', holidaySchema);
