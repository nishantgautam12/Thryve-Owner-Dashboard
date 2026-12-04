import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface Customer {
  salonId: Types.ObjectId;
  name: string;
  phoneNormalized: string;
  visitCount: number;
  firstVisitAt?: Date;
  lastVisitAt?: Date;
  notificationConsent: {
    webPush: boolean;
    whatsapp: boolean;
    sms: boolean;
    updatedAt?: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

export type CustomerDocument = HydratedDocument<Customer>;

const customerSchema = new Schema<Customer>(
  {
    salonId: { type: Schema.Types.ObjectId, ref: "Salon", required: true },
    name: { type: String, trim: true, required: true, maxlength: 120 },
    phoneNormalized: { type: String, required: true, select: false },
    visitCount: { type: Number, default: 0, min: 0, required: true },
    firstVisitAt: { type: Date },
    lastVisitAt: { type: Date },
    notificationConsent: {
      webPush: { type: Boolean, default: false, required: true },
      whatsapp: { type: Boolean, default: false, required: true },
      sms: { type: Boolean, default: false, required: true },
      updatedAt: { type: Date },
    },
  },
  { timestamps: true, versionKey: false },
);

customerSchema.index(
  { salonId: 1, phoneNormalized: 1 },
  { unique: true, name: "customers_salon_phone_unique" },
);
customerSchema.index({ salonId: 1, name: 1, createdAt: -1 });

export const CustomerModel = model<Customer>("Customer", customerSchema);
