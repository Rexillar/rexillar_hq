import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String,
  until: { type: Date, expires: 0 },
});
export default mongoose.models.ChatThrottle || mongoose.model('ChatThrottle', schema);
