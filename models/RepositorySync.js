import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String, lease: String, expires: Date, attemptedAt: Date, succeededAt: Date, failed: Boolean,
});
export default mongoose.models.RepositorySync || mongoose.model('RepositorySync', schema);
