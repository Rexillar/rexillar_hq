export const defaultNotificationPreferences = {
  quietEnabled:false, quietStart:'22:00', quietEnd:'07:00', timeZone:'UTC', hideSender:true,
};

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export function notificationPreferences(input) {
  if (typeof input?.quietEnabled !== 'boolean' || typeof input?.hideSender !== 'boolean' ||
      typeof input?.quietStart !== 'string' || typeof input?.quietEnd !== 'string' ||
      !timePattern.test(input.quietStart) || !timePattern.test(input.quietEnd) ||
      (input.quietEnabled && input.quietStart === input.quietEnd) ||
      typeof input?.timeZone !== 'string' || input.timeZone.length > 100) return null;
  const timeZone = input.timeZone.trim();
  if (!timeZone) return null;
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    return null;
  }
  return { quietEnabled:input.quietEnabled, quietStart:input.quietStart, quietEnd:input.quietEnd, timeZone, hideSender:input.hideSender };
}

export function inQuietHours(preferences, now = new Date()) {
  if (!preferences.quietEnabled) return false;
  const current = new Intl.DateTimeFormat('en-GB', {
    timeZone:preferences.timeZone, hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  }).format(now);
  const { quietStart:start, quietEnd:end } = preferences;
  return start < end ? current >= start && current < end : current >= start || current < end;
}
