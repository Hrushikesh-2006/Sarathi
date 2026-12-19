
import mongoose, { Document, Model, Schema } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IDriver extends Document {
  fullName: string;
  googleSub?: string;
  email: string;
  phone: string;
  licenseNumber: string;
  vehicleNumber: string;
  vehicleType: string;
  verified: boolean;
  presenceUpdatedAt?: Date;
  password?: string;
  isAvailable: boolean;
  currentLocation: {
    type: 'Point';
    coordinates: [number, number];
  };
  createdAt: Date;
  updatedAt: Date;
  matchPassword(password: string): Promise<boolean>;
}

const DriverSchema: Schema<IDriver> = new Schema(
  {
    googleSub: {type:String,unique:true,sparse:true,select:false},
    fullName: {
      type: String,
      required: [true, 'Please provide a full name'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Please provide an email'],
      unique: true,
      lowercase: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        'Please provide a valid email address',
      ],
    },
    phone: {
      type: String,
      required: [true, 'Please provide a phone number'],
      unique: true,
    },
    licenseNumber: {
      type: String,
      required: [true, 'Please provide a license number'],
      unique: true,
    },
    vehicleNumber: {
      type: String,
      required: [true, 'Please provide a vehicle number'],
      unique: true,
    },
    vehicleType: { type: String, enum: ['BLS', 'ALS', 'Patient transport', 'Neonatal', 'Other'], default: 'Other' },
    presenceUpdatedAt: Date,
    verified: { type: Boolean, default: false },
    password: {
      type: String,
      required: function(this:IDriver){return !this.googleSub;},
      minlength: 6,
      select: false, // Do not return password by default
    },
    isAvailable: {
      type: Boolean,
      default: false,
    },
    currentLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        index: '2dsphere',
      },
    },
  },
  {
    timestamps: true,
  }
);

// Hash password before saving
DriverSchema.pre<IDriver>('save', async function () {
  if (!this.isModified('password') || !this.password) {
    return;
  }
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  } catch (error: any) {
    throw error;
  }
});

// Method to match entered password
DriverSchema.methods.matchPassword = async function (password: string): Promise<boolean> {
  if (!this.password) return false;
  return await bcrypt.compare(password, this.password);
};

const Driver: Model<IDriver> = mongoose.models.Driver || mongoose.model<IDriver>('Driver', DriverSchema);

export default Driver;
