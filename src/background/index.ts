import type {
  RuntimeRequest,
  RuntimeRequests,
  RuntimeRequestType,
  RuntimeResponse,
} from '../shared/runtime-messages';
import { loadSettings } from '../shared/settings-store';
import type { FailureInfo } from '../shared/voice-summary';
import { createProvider } from './providers';
import { ProviderError } from './providers/provider';
import { clearSummaries, findSummary, saveSummary } from './summary-store';

/** How often to signal activity, the browser stops an idle worker after 30 seconds. */
const KEEP_ALIVE_MS = 20 * 1000;

type Handlers = {
  [T in RuntimeRequestType]: (
    payload: RuntimeRequests[T]['payload'],
  ) => Promise<RuntimeRequests[T]['result']>;
};

const handlers: Handlers = {
  'voice-summary/run': async ({ messageId, audio }) => {
    const settings = await loadSettings(),
      provider = createProvider(settings);

    const result = await provider.summarize(audio, settings.summaryLanguage);

    // Incomplete results are not remembered, so opening the chat again offers a new attempt.
    if (!result.notice) await saveSummary(messageId, result);

    return result;
  },

  'voice-summary/lookup': ({ messageId }) => findSummary(messageId),

  'voice-summary/clear': async () => {
    await clearSummaries();

    return null;
  },

  'provider/verify': async () => {
    await createProvider(await loadSettings()).verify();

    return null;
  },

  'settings/open': async () => {
    await chrome.runtime.openOptionsPage();

    return null;
  },
};

/**
 * Keeps the worker running until a task ends, as long audios take more than the idle limit to process.
 *
 * @param {Promise<T>} task The task to wait for.
 *
 * @returns {Promise<T>} The result of the task.
 */
async function keepAliveDuring<T>(task: Promise<T>): Promise<T> {
  const timer = setInterval(
    () => void chrome.runtime.getPlatformInfo(),
    KEEP_ALIVE_MS,
  );

  try {
    return await task;
  } finally {
    clearInterval(timer);
  }
}

/**
 * Describes an error in a way that can be sent to the page.
 *
 * @param {unknown} error The error to describe.
 *
 * @returns {FailureInfo} The code and message of the error.
 */
function toFailure(error: unknown): FailureInfo {
  if (error instanceof ProviderError)
    return { code: error.code, message: error.message };

  return {
    code: 'provider',
    message: error instanceof Error ? error.message : String(error),
  };
}

/**
 * Performs a request and wraps its outcome.
 *
 * @param {RuntimeRequest} request The request to perform.
 *
 * @returns {Promise<RuntimeResponse<unknown>>} The result, or the reason it failed.
 */
async function handleRequest(
  request: RuntimeRequest,
): Promise<RuntimeResponse<unknown>> {
  const handler = handlers[request.type] as (
    payload: unknown,
  ) => Promise<unknown>;

  try {
    const result = await keepAliveDuring(handler(request.payload));

    return { ok: true, result };
  } catch (e) {
    return { ok: false, error: toFailure(e) };
  }
}

chrome.runtime.onMessage.addListener(
  (request: RuntimeRequest, _sender, respond) => {
    if (!(request.type in handlers)) return false;

    void handleRequest(request).then(respond);

    // Tells the browser that the answer comes later.
    return true;
  },
);

chrome.action.onClicked.addListener(
  () => void chrome.runtime.openOptionsPage(),
);

// Keep the API keys out of reach from the scripts that run inside of WhatsApp.
void chrome.storage.local.setAccessLevel({
  accessLevel: 'TRUSTED_CONTEXTS',
});
