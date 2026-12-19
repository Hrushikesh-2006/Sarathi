import mongoose, { Schema, type Model } from 'mongoose';

export type BedStatus = 'available' | 'occupied' | 'reserved' | 'cleaning' | 'out_of_service';
export interface IBed {
  hospitalId: mongoose.Types.ObjectId;
  ward: string;
  bedNumber: string;
  type: 'general' | 'icu' | 'hdu' | 'pediatric' | 'isolation';
  status: BedStatus;
  updatedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
const BedSchema = new Schema<IBed>({
  hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
  ward: { type: String, required: true, trim: true },
  bedNumber: { type: String, required: true, trim: true },
  type: { type: String, enum: ['general', 'icu', 'hdu', 'pediatric', 'isolation'], required: true },
  status: { type: String, enum: ['available', 'occupied', 'reserved', 'cleaning', 'out_of_service'], default: 'available', index: true },
  updatedBy: { type: Schema.Types.ObjectId },
  verifiedAt: Date,
}, { timestamps: true });
BedSchema.index({ hospitalId: 1, ward: 1, bedNumber: 1 }, { unique: true });
const Bed: Model<IBed> = (mongoose.models.Bed as Model<IBed>) || mongoose.model<IBed>('Bed', BedSchema);
export default Bed;
