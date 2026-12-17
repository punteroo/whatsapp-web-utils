import { sendRuntimeRequest } from '../shared/runtime-messages';
import type { ProviderId } from '../shared/settings';
import { withDefaults } from '../shared/settings';
import { loadSettings, saveSettings } from '../shared/settings-store';

/**
 * Obtains an element of the page that is known to exist.
 *
 * @param {string} id The identifier of the element.
 *
 * @returns {T} The element.
 */
function getElement<T extends HTMLElement = HTMLInputElement>(id: string): T {
  return document.getElementById(id) as T;
}

const provider = getElement<HTMLSelectElement>('provider'),
  language = getElement<HTMLSelectElement>('language'),
  groqKey = getElement('groq-key'),
  groqModel = getElement('groq-model'),
  groqSummaryModel = getElement('groq-summary-model'),
  geminiKey = getElement('gemini-key'),
  geminiModel = getElement('gemini-model');

/** Shows only the fields of the selected service. */
function showSelectedProvider(): void {
  for (const section of document.querySelectorAll<HTMLElement>(
    '[data-provider]',
  ))
    section.hidden = section.dataset.provider !== provider.value;
}

/** Fills the form with the saved settings. */
async function fillForm(): Promise<void> {
  const settings = await loadSettings();

  provider.value = settings.provider;
  language.value = settings.summaryLanguage;
  groqKey.value = settings.groq.apiKey;
  groqModel.value = settings.groq.model;
  groqSummaryModel.value = settings.groq.summaryModel;
  geminiKey.value = settings.gemini.apiKey;
  geminiModel.value = settings.gemini.model;

  showSelectedProvider();
}

/** Saves what is in the form. */
async function saveForm(): Promise<void> {
  await saveSettings(
    withDefaults({
      provider: provider.value as ProviderId,
      summaryLanguage: language.value,
      groq: {
        apiKey: groqKey.value.trim(),
        model: groqModel.value.trim(),
        summaryModel: groqSummaryModel.value.trim(),
      },
      gemini: {
        apiKey: geminiKey.value.trim(),
        model: geminiModel.value.trim(),
      },
    }),
  );

  // Show the defaults that took the place of empty fields.
  await fillForm();
}

/**
 * Runs an action from a button and reports how it went.
 *
 * @param {HTMLButtonElement} button The button that started the action.
 * @param {HTMLElement} status The element where the outcome is written.
 * @param {() => Promise<string>} action The action to run, resolves to the message to show.
 */
async function runAction(
  button: HTMLButtonElement,
  status: HTMLElement,
  action: () => Promise<string>,
): Promise<void> {
  button.disabled = true;
  status.dataset.state = 'busy';
  status.textContent = 'Working...';

  try {
    status.textContent = await action();
    status.dataset.state = 'done';
  } catch (e) {
    status.textContent = e instanceof Error ? e.message : String(e);
    status.dataset.state = 'error';
  } finally {
    button.disabled = false;
  }
}

provider.addEventListener('change', showSelectedProvider);

const form = getElement<HTMLFormElement>('form');

// The last outcome stops being true once something changes.
form.addEventListener('input', () => (getElement('status').textContent = ''));

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const button = (event as SubmitEvent).submitter as HTMLButtonElement;

  void runAction(button, getElement('status'), async () => {
    await saveForm();
    await sendRuntimeRequest('provider/verify', null);

    return 'Saved. The key works.';
  });
});

const clear = getElement<HTMLButtonElement>('clear');

clear.addEventListener(
  'click',
  () =>
    void runAction(clear, getElement('clear-status'), async () => {
      await sendRuntimeRequest('voice-summary/clear', null);

      return 'Deleted.';
    }),
);

void fillForm();
