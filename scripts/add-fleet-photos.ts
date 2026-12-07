import { config } from 'dotenv'
config({ path: '.env.local' })
import mongoose from 'mongoose'
import { VEHICLES } from '../src/data/fleet-seed'

// Sets only the two photo fields, so rates and other edits in the DB are kept.
async function run() {
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI is not set in .env.local')

  await mongoose.connect(uri, { dbName: 'uts' })
  const vehicles = mongoose.connection.collection('fleetvehicles')

  for (const { slug, image2, cardImage } of VEHICLES) {
    const { matchedCount } = await vehicles.updateOne({ slug }, { $set: { image2, cardImage } })
    console.log(`${matchedCount ? 'updated' : 'NOT FOUND'} ${slug}`)
  }

  await mongoose.disconnect()
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
