import mongoose from 'mongoose';

const WorkspaceMemberSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  role: { type: String, enum: ['ADMIN', 'MAINTAINER', 'MENTOR', 'CONTRIBUTOR', 'VIEWER'], default: 'CONTRIBUTOR' },
  admissionStatus: {
    type: String,
    enum: ['PENDING', 'ADMITTED', 'REVOKED'],
    default: 'PENDING',
    index: true,
  },
  githubLogin: { type: String, default: '', trim: true, lowercase: true },
  isMentor: { type: Boolean, default: false },
  optedInSkills: { type: [String], default: [] },
  availability: { type: String, default: '' },
  admittedAt: { type: Date, default: null },
  admittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

export default mongoose.models.WorkspaceMember || mongoose.model('WorkspaceMember', WorkspaceMemberSchema);
