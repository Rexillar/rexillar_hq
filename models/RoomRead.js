import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String,
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  room: { type: String, required: true },
  lastRead: { type: mongoose.Schema.Types.ObjectId, required: true },
});

export default mongoose.models.RoomRead || mongoose.model('RoomRead', schema);
