import mongoose from 'mongoose';

const OrganizationTaskSchema = new mongoose.Schema({
  organization: { type: String, required: true, default: 'Rexillar', index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'OrganizationProject', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 240 },
  description: { type: String, default: '', trim: true, maxlength: 8000 },
  status: { type: String, enum: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DONE', 'CANCELLED'], default: 'TODO', index: true },
  blockedReason: { type: String, default: '', trim: true, maxlength: 500 },
  priority: { type: String, enum: ['URGENT', 'HIGH', 'MEDIUM', 'LOW'], default: 'MEDIUM', index: true },
  ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  ownerGithubLogin: { type: String, default: '', trim: true, lowercase: true, maxlength: 100 },
  linkedGitHubUrl: { type: String, default: '', trim: true, maxlength: 2048 },
  sourceMessageId: { type: mongoose.Schema.Types.ObjectId, ref: 'TeamMessage', default: null },
  dueDate: { type: Date, default: null },
}, { timestamps: true });

OrganizationTaskSchema.index({ organization: 1, projectId: 1, status: 1, updatedAt: -1 });

export default mongoose.models.OrganizationTask || mongoose.model('OrganizationTask', OrganizationTaskSchema);
