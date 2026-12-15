import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  quietEnabled: Boolean,
  quietStart: String,
  quietEnd: String,
  timeZone: String,
  hideSender: Boolean,
}, { timestamps:true });

export default mongoose.models.NotificationPreferences || mongoose.model('NotificationPreferences', schema);
