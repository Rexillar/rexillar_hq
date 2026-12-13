import mongoose from 'mongoose';

const TeamMessageSchema = new mongoose.Schema({
  channel: { type: String, default: 'team-work', trim: true, lowercase: true, maxlength: 40, index: true },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'TeamMessage', default: null },
  insight: { title: String, additions: Number, deletions: Number, paths: [String] },
  mentionRecipients: { type: [String], default: undefined, select: false },
  mentionTags: { type: [String], default: undefined },
  editedAt: Date,
  deletedAt: Date,
  // The removal record is stored atomically with the redaction.
  removedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', select: false },
  hiddenFor: { type: [String], default: undefined, select: false },
  body: { type: String, required: true, trim: true, maxlength: 4000 },
  githubUrl: { type: String, default: '', trim: true, maxlength: 2048 },
  authorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  authorName: { type: String, required: true, trim: true, maxlength: 120 },
  authorGithubLogin: { type: String, default: '', trim: true, lowercase: true, maxlength: 100 },
}, { timestamps: true });

TeamMessageSchema.index({ channel: 1, createdAt: -1 });
TeamMessageSchema.index({ channel: 1, parentId: 1, createdAt: -1 });
export default mongoose.models.TeamMessage || mongoose.model('TeamMessage', TeamMessageSchema);
