import mongoose from 'mongoose';

const EmergencyTripSchema = new mongoose.Schema(
  {
    priority: {type: String, enum: ['critical','urgent','routine','unknown'], default:'unknown'},
    reporterPhone: {type:String,select:false},
    patientPickedUpAt: Date,
    sosRequestedAt: Date,
    offeredDriverId: String,
    offerExpiresAt: Date,
    declinedDriverIds: {type:[String],default:[]},
    pickupAcceptedAt: Date,
    pickupEtaMinutes: Number,
    pickupEtaUpdatedAt: Date,
    pickupEtaAttemptedAt: Date,
    pickupDriverLocation: {latitude:Number,longitude:Number,updatedAt:Date},
    hospitalAlertMessage: String,
    alertsQueuedAt: Date,
    trafficAcknowledgedAt: Date,
    trafficAcknowledgedBy: String,
    trafficAcks: {type:[String],default:[]},
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    emergencyType: {
      type: String,
      enum: ['medical', 'accident', 'fire', 'crime', 'police', 'heart_attack', 'pediatric', 'trauma', 'stroke', 'burn', 'maternity', 'organ_transport'],
      required: true,
    },
    pickupLocation: {
      latitude: Number,
      longitude: Number,
      address: String,
    },
    hospitalId: String,
    hospitalName: String,
    policeStationId: String,
    policeStationName: String,
    dropoffLocation: {
      latitude: Number,
      longitude: Number,
      address: String,
    },
    status: {
      type: String,
      enum: ['pending', 'assigned', 'accepted', 'in-progress', 'completed', 'cancelled'],
      default: 'pending',
    },
    hospitalCaseStatus: {
      type: String,
      enum: ['pending', 'registered', 'ready'],
      default: 'pending',
    },
    hospitalCaseRegisteredAt: Date,
    policeAlertMessage: String,
    notifiedPoliceStationIds: {
      type: [String],
      default: [],
    },
    policeAlertMeta: {
      routeDistanceKm: Number,
      congestionScore: Number,
      congestionLevel: String,
      estimatedSignals: Number,
      redSignalRisk: Number,
      estimatedTimeToClearMins: Number,
      generatedAt: Date,
    },
    estimatedTime: Number,
    etaUpdatedAt: Date,
    etaAttemptedAt: Date,
    organDestinationConfirmed: Boolean,
    dispatchKey: String,
    actualTime: Number,
    distance: Number,
    createdAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: Date,
  },
  { timestamps: true }
);

EmergencyTripSchema.index({hospitalId:1,status:1,createdAt:-1});
EmergencyTripSchema.index({notifiedPoliceStationIds:1,status:1,updatedAt:-1});
EmergencyTripSchema.index({offeredDriverId:1,status:1,offerExpiresAt:1});
EmergencyTripSchema.index({dispatchKey:1},{unique:true,sparse:true});
export default mongoose.models.EmergencyTrip || mongoose.model('EmergencyTrip', EmergencyTripSchema);
