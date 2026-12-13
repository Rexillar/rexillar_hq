import mongoose from 'mongoose';

const OAuthStateSchema = new mongoose.Schema({
  state: { type: String, required: true, unique: true, index: true },
  connectionType: { type: String, enum: ['github_sso'], required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  nextPath: { type: String, maxlength: 2048 },
  codeVerifier: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true });

export default mongoose.models.OAuthState || mongoose.model('OAuthState', OAuthStateSchema);
