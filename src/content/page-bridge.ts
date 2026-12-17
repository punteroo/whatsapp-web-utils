import { bytesToBase64 } from '../shared/base64';
import { onPageMessage, postPageMessage } from '../shared/page-protocol';
import type { AudioPayload } from '../shared/voice-summary';

/** How long to wait for WhatsApp to download an audio, in milliseconds. */
const TIMEOUT_MS = 60 * 1000;

/**
 * Obtains the audio file of a message from WhatsApp.
 *
 * @param {string} messageId The identifier of the message.
 *
 * @returns {Promise<Blob>} The audio file.
 */
function requestAudioFile(messageId: string): Promise<Blob> {
  const requestId = crypto.randomUUID();

  return new Promise((resolve, reject) => {
    const stop = onPageMessage('audio-response', (response) => {
      if (response.requestId !== requestId) return;
      finish();

      if (response.audio) resolve(response.audio);
      else reject(new Error(response.error));
    });

    const timer = setTimeout(() => {
      finish();
      reject(new Error('WhatsApp took too long to download this audio.'));
    }, TIMEOUT_MS);

    const finish = (): void => {
      stop();
      clearTimeout(timer);
    };

    postPageMessage({ kind: 'audio-request', requestId, messageId });
  });
}

/**
 * Obtains the audio of a message, ready to be sent to the background worker.
 *
 * @param {string} messageId The identifier of the message.
 *
 * @returns {Promise<AudioPayload>} The audio of the message.
 */
export async function getMessageAudio(
  messageId: string,
): Promise<AudioPayload> {
  const file = await requestAudioFile(messageId),
    bytes = new Uint8Array(await file.arrayBuffer());

  // WhatsApp includes the codec, such as `audio/ogg; codecs=opus`.
  const mimeType = file.type.split(';')[0]?.trim() || 'audio/ogg';

  return { base64: bytesToBase64(bytes), mimeType };
}
