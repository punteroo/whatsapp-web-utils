import type { FailureInfo, VoiceSummary } from '../../../shared/voice-summary';
import { STYLES } from './styles';

/** What the user can do from the card. */
export interface CardActions {
  /** Summarizes the message, again if it already was. */
  onSummarize(): void;

  /** Opens the settings of the extension. */
  onOpenSettings(): void;
}

/**
 * Creates an element with text and children.
 *
 * @param {K} tag The tag of the element.
 * @param {string} className The class of the element.
 * @param {Array<Node | string>} children The contents of the element. Strings are never read as markup.
 *
 * @returns {HTMLElementTagNameMap[K]} The new element.
 */
function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);

  return element;
}

/**
 * Creates a button.
 *
 * @param {string} label The text of the button.
 * @param {(button: HTMLButtonElement) => void} onClick Called when the button is pressed.
 * @param {string} [className=''] Optional. The class of the button.
 *
 * @returns {HTMLButtonElement} The new button.
 */
function createButton(
  label: string,
  onClick: (button: HTMLButtonElement) => void,
  className: string = '',
): HTMLButtonElement {
  const button = createElement('button', className, label);
  button.type = 'button';

  button.addEventListener('click', () => onClick(button));

  return button;
}

/**
 * Puts together the text to copy from a summary.
 *
 * @param {VoiceSummary} result The summary to copy.
 *
 * @returns {string} The summary, its points and the transcript.
 */
function toPlainText({ summary, points, transcript }: VoiceSummary): string {
  return [summary, points.map((point) => `- ${point}`).join('\n'), transcript]
    .filter(Boolean)
    .join('\n\n');
}

/** The button below a voice message, and the summary that takes its place. */
export class SummaryCard {
  /** The element to place in the page. */
  public readonly element: HTMLElement = document.createElement('div');

  readonly #root = createElement('div', 'root');
  readonly #actions: CardActions;

  public constructor(actions: CardActions) {
    this.#actions = actions;

    this.element.style.display = 'flex';

    // WhatsApp reacts to what happens on a row, such as replying on a double click.
    for (const type of ['click', 'dblclick', 'mousedown', 'keydown'])
      this.element.addEventListener(type, (event) => event.stopPropagation());

    // Isolate the styles from the ones in WhatsApp.
    const shadow = this.element.attachShadow({ mode: 'open' });
    shadow.append(createElement('style', '', STYLES), this.#root);

    this.showIdle();
  }

  /**
   * Takes the colors of a bubble.
   *
   * @param {Element} bubble The bubble to imitate.
   */
  public matchColors(bubble: Element): void {
    const { backgroundColor, color } = getComputedStyle(bubble);

    this.element.style.setProperty('--wwu-surface', backgroundColor);
    this.element.style.setProperty('--wwu-text', color);
  }

  /** Offers to summarize the message. */
  public showIdle(): void {
    this.#root.replaceChildren(
      createButton('Summarize', () => this.#actions.onSummarize(), 'start'),
    );
  }

  /** Shows that the message is being processed. */
  public showBusy(): void {
    const status = createElement(
      'div',
      'busy',
      createElement('span', 'spinner'),
      'Listening to the audio...',
    );
    status.setAttribute('role', 'status');

    this.#root.replaceChildren(status);
  }

  /**
   * Shows why the message could not be summarized.
   *
   * @param {FailureInfo} failure The reason of the failure.
   */
  public showFailure({ code, message }: FailureInfo): void {
    const needsSettings = code === 'missing-key' || code === 'invalid-key',
      actions = createElement(
        'div',
        'actions',
        createButton('Try again', () => this.#actions.onSummarize()),
      );

    if (needsSettings)
      actions.prepend(
        createButton('Open settings', () => this.#actions.onOpenSettings()),
      );

    const text = createElement('p', '', message);
    text.setAttribute('role', 'alert');

    this.#root.replaceChildren(createElement('div', 'card', text, actions));
  }

  /**
   * Shows the summary of the message.
   *
   * @param {VoiceSummary} result The summary to show.
   */
  public showResult(result: VoiceSummary): void {
    const { summary, points, transcript, notice } = result,
      card = createElement('div', 'card');

    if (!transcript && !summary)
      card.append(
        createElement('p', 'muted', 'No speech found in this audio.'),
      );

    if (notice) card.append(createElement('p', 'muted', notice));
    if (summary) card.append(createElement('p', '', summary));
    if (points.length)
      card.append(
        createElement(
          'ul',
          '',
          ...points.map((point) => createElement('li', '', point)),
        ),
      );

    const actions = createElement('div', 'actions');

    if (transcript) {
      // Without a summary, the transcript is all there is to show.
      const text = createElement('p', 'transcript', transcript);
      text.hidden = !!summary;

      const toggle = createButton(
        text.hidden ? 'Show transcript' : 'Hide transcript',
        (button) => {
          text.hidden = !text.hidden;
          button.textContent = text.hidden
            ? 'Show transcript'
            : 'Hide transcript';
        },
      );

      const copy = createButton('Copy', async (button) => {
        await navigator.clipboard.writeText(toPlainText(result));

        button.textContent = 'Copied';
        setTimeout(() => (button.textContent = 'Copy'), 1500);
      });

      card.append(text);
      actions.append(toggle, copy);
    }

    actions.append(createButton('Redo', () => this.#actions.onSummarize()));
    card.append(actions);

    this.#root.replaceChildren(card);
  }
}
