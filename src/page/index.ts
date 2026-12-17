import {
  DIRECTION_ATTRIBUTE,
  onPageMessage,
  PLAYER_ATTRIBUTE,
  postPageMessage,
  ROW_ATTRIBUTE,
} from '../shared/page-protocol';
import { watchDom } from '../shared/watch-dom';
import { findMessageKey } from './react-fiber';
import { getMessageAudio, isAudioMessage } from './whatsapp-client';

/**
 * Elements that may be an audio player. The first is the body of a voice note and the rest are seek bars, each one
 * is checked against its message afterwards.
 */
const PLAYER_SELECTOR =
  '[data-testid="ptt_audio_body"], [role="slider"], input[type="range"]';

/**
 * Finds the outermost element that still belongs to a message.
 *
 * @param {Element} player An element inside of the message.
 * @param {string} messageId The identifier of the message.
 *
 * @returns {Element} The element that holds the whole message.
 */
function findRow(player: Element, messageId: string): Element {
  let row = player;

  while (
    row.parentElement &&
    findMessageKey(row.parentElement)?.toString() === messageId
  )
    row = row.parentElement;

  return row;
}

/**
 * Labels every voice message on screen, so the rest of the extension can find them without knowing WhatsApp.
 */
function labelVoiceMessages(): void {
  for (const player of document.querySelectorAll(PLAYER_SELECTOR)) {
    const key = findMessageKey(player),
      messageId = key?.toString();

    if (!key || !messageId || !isAudioMessage(messageId)) continue;

    const row = findRow(player, messageId);
    if (row.getAttribute(ROW_ATTRIBUTE) === messageId) continue;

    player.setAttribute(PLAYER_ATTRIBUTE, '');
    row.setAttribute(DIRECTION_ATTRIBUTE, key.fromMe ? 'outgoing' : 'incoming');
    row.setAttribute(ROW_ATTRIBUTE, messageId);
  }
}

// Hand over the audio of a message whenever the extension asks for it.
onPageMessage('audio-request', async ({ requestId, messageId }) => {
  try {
    const audio = await getMessageAudio(messageId);

    postPageMessage({ kind: 'audio-response', requestId, audio });
  } catch (e) {
    postPageMessage({
      kind: 'audio-response',
      requestId,
      error: e instanceof Error ? e.message : String(e),
    });
  }
});

watchDom(labelVoiceMessages, []);
