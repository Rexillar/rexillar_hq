// A standalone handle only. Leave email addresses, URLs and repo@sha untouched.
export const mentionPattern = /(?<!\S)@([a-z0-9][a-z0-9-]{0,38})(?=$|[\s,.:;!?)])/gi;

export function handles(body) {
  return [...new Set([...body.matchAll(mentionPattern)].map(match => match[1].toLowerCase()))];
}

export function resolveMentions(tags, members) {
  const recipients = new Set();
  const resolved = tags.filter(tag => {
    const matches = members.filter(m => tag === 'mentor'
      ? (m.isMentor ?? (m.role === 'MENTOR'))
      : m.githubLogin.toLowerCase() === tag);
    for (const member of matches) recipients.add(String(member.userId));
    return matches.length > 0;
  });
  return {mentionTags:resolved, mentionRecipients:[...recipients]};
}
