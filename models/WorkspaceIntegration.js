import mongoose from 'mongoose';

const WorkspaceIntegrationSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'rexillar-github' },
  organization: { type: String, required: true, default: 'Rexillar' },
  selectedRepositories: { type: [String], default: [] },
  lastAttemptedAt: Date, lastSyncedAt: Date, lastSyncError: String,
  lastConnectedAt: { type: Date, default: null },
  lastConnectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

export default mongoose.models.WorkspaceIntegration || mongoose.model('WorkspaceIntegration', WorkspaceIntegrationSchema);
