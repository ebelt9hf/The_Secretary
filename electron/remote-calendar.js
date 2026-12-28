import { download } from './remote-image.js';

/**
 * Downloads a subscribed calendar, or returns null. The window gets nothing but calendars, so it cannot use
 * this to read other pages of the user's network. No sign-in data is sent along.
 */
export async function downloadCalendar(url, fetchFn) {
  if (!/^https:\/\//i.test(String(url))) return null; // the address is often secret
  const bytes = await download(url, fetchFn);
  const text = bytes?.toString('utf8').replace(/^\uFEFF/, '').trimStart();
  return text && /^BEGIN:VCALENDAR\r?\n/i.test(text) ? text : null;
}
