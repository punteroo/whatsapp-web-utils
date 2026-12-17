import { ROW_ATTRIBUTE } from '../../../shared/page-protocol';
import {
  RuntimeRequestError,
  sendRuntimeRequest,
} from '../../../shared/runtime-messages';
import type { FailureInfo } from '../../../shared/voice-summary';
import { watchDom } from '../../../shared/watch-dom';
import type { IFeature } from '../../feature';
import { getMessageAudio } from '../../page-bridge';
import { SummaryCard } from './card';
import { findBubble, placeBelowBubble } from './placement';

interface MountedCard {
  messageId: string;
  card: SummaryCard;
}

/** Adds a button below every voice message that transcribes and summarizes it. */
export class VoiceSummaryFeature implements IFeature {
  readonly #mounted = new WeakMap<Element, MountedCard>();

  public start(): void {
    // Changes of class are watched too, as that is how WhatsApp switches between themes.
    watchDom(() => this.#sync(), [ROW_ATTRIBUTE, 'class']);
  }

  /** Makes sure every voice message on screen has its card. */
  #sync(): void {
    for (const row of document.querySelectorAll(`[${ROW_ATTRIBUTE}]`)) {
      const messageId = row.getAttribute(ROW_ATTRIBUTE)!,
        mounted = this.#mounted.get(row);

      if (mounted?.messageId === messageId && mounted.card.element.isConnected)
        mounted.card.matchColors(findBubble(row));
      else {
        // WhatsApp may reuse a row for another message.
        mounted?.card.element.remove();
        this.#mount(row, messageId);
      }
    }
  }

  /**
   * Adds a card to a voice message, with its summary if there is one from before.
   *
   * @param {Element} row The row of the message.
   * @param {string} messageId The identifier of the message.
   */
  #mount(row: Element, messageId: string): void {
    const card = new SummaryCard({
      onSummarize: () => void this.#summarize(messageId, card),
      onOpenSettings: () => void sendRuntimeRequest('settings/open', null),
    });

    this.#mounted.set(row, { messageId, card });
    placeBelowBubble(card.element, row);
    card.matchColors(findBubble(row));

    // A failure here only means that the user has to press the button.
    sendRuntimeRequest('voice-summary/lookup', { messageId })
      .then((result) => result && card.showResult(result))
      .catch(() => undefined);
  }

  /**
   * Summarizes a voice message and shows the outcome in its card.
   *
   * @param {string} messageId The identifier of the message.
   * @param {SummaryCard} card The card of the message.
   */
  async #summarize(messageId: string, card: SummaryCard): Promise<void> {
    card.showBusy();

    try {
      const audio = await getMessageAudio(messageId);

      card.showResult(
        await sendRuntimeRequest('voice-summary/run', { messageId, audio }),
      );
    } catch (e) {
      card.showFailure(this.#describe(e));
    }
  }

  /**
   * Describes an error in a way the card can show.
   *
   * @param {unknown} error The error to describe.
   *
   * @returns {FailureInfo} The code and message of the error.
   */
  #describe(error: unknown): FailureInfo {
    if (error instanceof RuntimeRequestError) return error.info;

    const message = error instanceof Error ? error.message : String(error);

    // Happens on tabs that were open while the extension was updated.
    if (/context invalidated/i.test(message) || !chrome.runtime?.id)
      return {
        code: 'provider',
        message: 'The extension was updated. Reload this page to continue.',
      };

    return { code: 'provider', message };
  }
}
