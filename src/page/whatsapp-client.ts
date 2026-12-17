/** The parts of a WhatsApp message this extension reads. */
interface WhatsAppMessage {
  type: string;
  isViewOnce?: boolean;
  mediaObject?: {
    filehash?: string;
    mediaBlob?: { forceToBlob(): Blob } | null;
  };
  downloadMedia(options: {
    downloadEvenIfExpensive: boolean;
    rmrReason: number;
    isUserInitiated: boolean;
  }): Promise<unknown>;
}

interface MessageCollection {
  get(id: string): WhatsAppMessage | undefined;
}

interface BlobCache {
  get(filehash: string): Blob | undefined;
}

/** Voice notes, and audio files sent as attachments. */
const AUDIO_TYPES = ['ptt', 'audio'];

/**
 * Obtains one of the modules WhatsApp Web is made of.
 *
 * @param {string} name The name of the module.
 *
 * @returns {T | null} The module, or null if WhatsApp has not loaded it.
 */
function loadModule<T>(name: string): T | null {
  try {
    const load = (window as unknown as { require?: (id: string) => T | null })
      .require;

    return load?.(name) ?? null;
  } catch {
    return null;
  }
}

/**
 * Finds a message among the ones WhatsApp has in memory.
 *
 * @param {string} id The identifier of the message.
 *
 * @returns {WhatsAppMessage | undefined} The message, if it is loaded.
 */
function findMessage(id: string): WhatsAppMessage | undefined {
  return loadModule<{ MsgCollection?: MessageCollection }>(
    'WAWebMsgCollection',
  )?.MsgCollection?.get(id);
}

/**
 * Checks whether a message is an audio that can be summarized. Messages that can be played once are left out.
 *
 * @param {string} id The identifier of the message.
 *
 * @returns {boolean} Whether the message has an audio to summarize.
 */
export function isAudioMessage(id: string): boolean {
  const message = findMessage(id);

  return !!message && AUDIO_TYPES.includes(message.type) && !message.isViewOnce;
}

/**
 * Obtains the audio of a message, asking WhatsApp to download it when needed.
 *
 * @param {string} id The identifier of the message.
 *
 * @returns {Promise<Blob>} The audio, already decrypted.
 */
export async function getMessageAudio(id: string): Promise<Blob> {
  const message = findMessage(id);
  if (!message)
    throw new Error(
      'WhatsApp no longer has this message loaded. Reopen the chat.',
    );

  // WhatsApp skips the download by itself when the file is already there.
  await message.downloadMedia({
    downloadEvenIfExpensive: true,
    rmrReason: 1,
    isUserInitiated: true,
  });

  // Small files stay attached to the message, the rest live in a shared cache.
  const { mediaBlob, filehash } = message.mediaObject ?? {},
    cache = loadModule<{ InMemoryMediaBlobCache?: BlobCache }>(
      'WAWebMediaInMemoryBlobCache',
    )?.InMemoryMediaBlobCache;

  const audio =
    mediaBlob?.forceToBlob() ?? (filehash ? cache?.get(filehash) : undefined);

  if (!audio)
    throw new Error(
      'WhatsApp could not download this audio. Try playing it once, then retry.',
    );

  return audio;
}
