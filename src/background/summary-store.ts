import type { VoiceSummary } from '../shared/voice-summary';

const PREFIX = 'summary:',
  MAX_ENTRIES = 200;

interface StoredSummary {
  savedAt: number;
  value: VoiceSummary;
}

/**
 * Obtains every remembered summary.
 *
 * @returns {Promise<Array<[string, StoredSummary]>>} The storage key and contents of each one.
 */
async function listEntries(): Promise<Array<[string, StoredSummary]>> {
  const stored = await chrome.storage.local.get(null);

  return Object.entries(stored).filter(([key]) =>
    key.startsWith(PREFIX),
  ) as Array<[string, StoredSummary]>;
}

/**
 * Obtains the summary of a message.
 *
 * @param {string} messageId The identifier of the message.
 *
 * @returns {Promise<VoiceSummary | null>} The summary, or null if the message was never summarized.
 */
export async function findSummary(
  messageId: string,
): Promise<VoiceSummary | null> {
  const key = PREFIX + messageId,
    stored = (await chrome.storage.local.get(key)) as Record<
      string,
      StoredSummary | undefined
    >;

  return stored[key]?.value ?? null;
}

/**
 * Remembers the summary of a message and drops the oldest ones over the limit.
 *
 * @param {string} messageId The identifier of the message.
 * @param {VoiceSummary} value The summary to remember.
 */
export async function saveSummary(
  messageId: string,
  value: VoiceSummary,
): Promise<void> {
  await chrome.storage.local.set({
    [PREFIX + messageId]: { savedAt: Date.now(), value },
  });

  // Make room by removing the oldest summaries.
  const entries = await listEntries(),
    expired = entries
      .sort(([, a], [, b]) => b.savedAt - a.savedAt)
      .slice(MAX_ENTRIES)
      .map(([key]) => key);

  if (expired.length) await chrome.storage.local.remove(expired);
}

/** Forgets every remembered summary. */
export async function clearSummaries(): Promise<void> {
  const entries = await listEntries();

  await chrome.storage.local.remove(entries.map(([key]) => key));
}
