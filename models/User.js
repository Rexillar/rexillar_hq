import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  // Retained only to preserve existing OPS accounts during the GitHub SSO
  // migration. New accounts are identified exclusively by GitHub.
  primaryGoogleSubject: { type: String, unique: true, sparse: true, immutable: true, index: true },
  primaryGithubId: { type: String, unique: true, sparse: true, immutable: true, index: true },
  githubLogin: { type: String, trim: true, lowercase: true, index: true, default: '' },
  githubOrgMembership: { type: String, enum: ['ACTIVE', 'INVITED', 'OUTSIDE', 'UNKNOWN'] },
  githubOrgMembershipCheckedAt: Date,
  githubOrgActiveAt: Date,
  primaryEmail: { type: String, required: true, trim: true, lowercase: true },
  personalWorkspaceCreatedAt: Date,
  avatarUrl: String,
  displayName: { type: String, default: '' },
  authProvider: { type: String, enum: ['github', 'legacy_google'], default: 'github' },
}, { timestamps: true });

export default mongoose.models.User || mongoose.model('User', UserSchema);
