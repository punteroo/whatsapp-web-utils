import type {
  AudioPayload,
  ErrorCode,
  FailureInfo,
  VoiceSummary,
} from '../../shared/voice-summary';

/** A service able to listen to a voice message. */
export interface ISummaryProvider {
  /**
   * Transcribes a voice message and summarizes what it says.
   *
   * @param {AudioPayload} audio The audio of the message.
   * @param {string} language The language to write the summary in, or `auto` to follow the audio.
   *
   * @returns {Promise<VoiceSummary>} The transcript and its summary.
   */
  summarize(audio: AudioPayload, language: string): Promise<VoiceSummary>;

  /**
   * Checks that the service accepts the configured key and model.
   *
   * @returns {Promise<void>} A promise that resolves when the configuration works.
   */
  verify(): Promise<void>;
}

/** A failure with a message written for the user. */
export class ProviderError extends Error implements FailureInfo {
  public constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** How long to wait for a service before giving up, in milliseconds. */
const TIMEOUT_MS = 3 * 60 * 1000;

/**
 * Translates a rejected request into something the user can act on.
 *
 * @param {string} service The name of the service, as the user knows it.
 * @param {Response} response The rejected response.
 *
 * @returns {Promise<ProviderError>} The error to show.
 */
async function toProviderError(
  service: string,
  response: Response,
): Promise<ProviderError> {
  // Gemini wraps some of its errors in a list.
  const [body] = [await response.json().catch(() => null)].flat(),
    detail: string = body?.error?.message ?? `HTTP ${response.status}`;

  // Google answers with a 400 instead of a 401 on some malformed keys.
  if (
    [401, 403].includes(response.status) ||
    (response.status === 400 && /api key/i.test(detail))
  )
    return new ProviderError(
      'invalid-key',
      `${service} rejected the API key: ${detail}`,
    );

  if (response.status === 429)
    return new ProviderError(
      'quota',
      `${service} limit reached. Try again later. ${detail}`,
    );

  if (response.status === 413)
    return new ProviderError(
      'too-large',
      `This is too long for ${service}: ${detail}`,
    );

  return new ProviderError('provider', `${service} failed: ${detail}`);
}

/**
 * Calls a service and parses its answer.
 *
 * @param {string} service The name of the service, as the user knows it.
 * @param {string} url The address to call.
 * @param {RequestInit} init The request options.
 *
 * @returns {Promise<T>} The parsed answer.
 */
export async function requestJson<T>(
  service: string,
  url: string,
  init: RequestInit,
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === 'TimeoutError';

    throw new ProviderError(
      'network',
      timedOut
        ? `${service} took too long to answer.`
        : `Could not reach ${service}. Check your connection.`,
    );
  }

  if (!response.ok) throw await toProviderError(service, response);

  return response.json() as Promise<T>;
}

/**
 * Parses the JSON a model wrote.
 *
 * @param {string} service The name of the service, as the user knows it.
 * @param {string | undefined} text The text written by the model.
 *
 * @returns {Partial<VoiceSummary>} The fields the model filled in.
 */
export function parseModelJson(
  service: string,
  text: string | undefined,
): Partial<VoiceSummary> {
  try {
    return JSON.parse(text ?? '') as Partial<VoiceSummary>;
  } catch {
    throw new ProviderError(
      'provider',
      `${service} returned an incomplete answer. Try again.`,
    );
  }
}
