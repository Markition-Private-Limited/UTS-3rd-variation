import 'server-only'
import { Schema, model, models, type InferSchemaType } from 'mongoose'

const TaxConfigSchema = new Schema(
  {
    name:       { type: String, required: true, trim: true },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    active:     { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
)

export type TaxConfig = InferSchemaType<typeof TaxConfigSchema>
export const TaxConfigModel = models.TaxConfig || model('TaxConfig', TaxConfigSchema)
