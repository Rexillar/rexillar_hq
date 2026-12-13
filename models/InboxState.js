import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String,
  userId: { type: mongoose.Schema.Types.ObjectId, required:true, index:true },
  item: String,
  status: { type:String, enum:['read','unread','done'] },
  sourceUpdatedAt: Date,
}, { timestamps:true });

export default mongoose.models.InboxState || mongoose.model('InboxState',schema);
