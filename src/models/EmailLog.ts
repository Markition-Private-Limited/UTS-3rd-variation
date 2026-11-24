import 'server-only'
import { Schema, model, models, type InferSchemaType } from 'mongoose'

const EmailLogSchema = new Schema(
  {
    bookingRef: { type: String, required: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ['booking_confirmation', 'admin_alert', 'status_update'],
    },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
  },
  { timestamps: true },
)

export type EmailLog = InferSchemaType<typeof EmailLogSchema>

export const EmailLogModel =
  models.EmailLog || model('EmailLog', EmailLogSchema)
