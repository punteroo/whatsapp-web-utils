/** Attribute set on the row of a voice message, holds the message identifier. */
export const ROW_ATTRIBUTE = 'data-wwu-voice-id';

/** Attribute set on the row of a voice message, either `incoming` or `outgoing`. */
export const DIRECTION_ATTRIBUTE = 'data-wwu-voice-direction';

/** Attribute set on the audio player inside of a voice message row. */
export const PLAYER_ATTRIBUTE = 'data-wwu-voice-player';

const CHANNEL = 'whatsapp-web-utils';

/** Asks the page for the audio of a message. */
export interface AudioRequest {
  channel: typeof CHANNEL;
  kind: 'audio-request';
  requestId: string;
  messageId: string;
}

/** Carries the audio of a message, or the reason it could not be obtained. */
export interface AudioResponse {
  channel: typeof CHANNEL;
  kind: 'audio-response';
  requestId: string;
  audio?: Blob;
  error?: string;
}

type PageMessage = AudioRequest | AudioResponse;

/**
 * Sends a message to the other side of the page bridge.
 *
 * @param {Omit<PageMessage, 'channel'>} message The message to send.
 */
export function postPageMessage(
  message: Omit<AudioRequest, 'channel'> | Omit<AudioResponse, 'channel'>,
): void {
  window.postMessage({ ...message, channel: CHANNEL }, window.location.origin);
}

/**
 * Listens to one kind of message coming from the other side of the page bridge.
 *
 * @param {K} kind The kind of message to listen to.
 * @param {(message: Extract<PageMessage, { kind: K }>) => void} listener Called with every message received.
 *
 * @returns {() => void} A function that stops listening.
 */
export function onPageMessage<K extends PageMessage['kind']>(
  kind: K,
  listener: (message: Extract<PageMessage, { kind: K }>) => void,
): () => void {
  const handler = (event: MessageEvent): void => {
    // Ignore frames and anything WhatsApp posts to itself.
    if (event.source !== window || event.data?.channel !== CHANNEL) return;

    if (event.data.kind === kind) listener(event.data);
  };

  window.addEventListener('message', handler);

  return () => window.removeEventListener('message', handler);
}
