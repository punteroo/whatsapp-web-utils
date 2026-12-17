import type { AudioPayload, FailureInfo, VoiceSummary } from './voice-summary';

/** Every request the background worker answers, with the value it resolves to. */
export interface RuntimeRequests {
  /** Summarizes the audio of a message and remembers the result. */
  'voice-summary/run': {
    payload: { messageId: string; audio: AudioPayload };
    result: VoiceSummary;
  };

  /** Obtains the result of a message that was already summarized. */
  'voice-summary/lookup': {
    payload: { messageId: string };
    result: VoiceSummary | null;
  };

  /** Forgets every remembered result. */
  'voice-summary/clear': { payload: null; result: null };

  /** Checks that the selected provider accepts the saved key and model. */
  'provider/verify': { payload: null; result: null };

  /** Opens the settings page. */
  'settings/open': { payload: null; result: null };
}

export type RuntimeRequestType = keyof RuntimeRequests;

export interface RuntimeRequest<
  T extends RuntimeRequestType = RuntimeRequestType,
> {
  type: T;
  payload: RuntimeRequests[T]['payload'];
}

export type RuntimeResponse<T> =
  { ok: true; result: T } | { ok: false; error: FailureInfo };

/** An error reported by the background worker. */
export class RuntimeRequestError extends Error {
  public constructor(public readonly info: FailureInfo) {
    super(info.message);
  }
}

/**
 * Sends a request to the background worker and waits for its answer.
 *
 * @param {T} type The request to perform.
 * @param {RuntimeRequests[T]['payload']} payload The data the request needs.
 *
 * @returns {Promise<RuntimeRequests[T]['result']>} The value the request resolves to.
 */
export async function sendRuntimeRequest<T extends RuntimeRequestType>(
  type: T,
  payload: RuntimeRequests[T]['payload'],
): Promise<RuntimeRequests[T]['result']> {
  const response: RuntimeResponse<RuntimeRequests[T]['result']> =
    await chrome.runtime.sendMessage({ type, payload });

  if (!response.ok) throw new RuntimeRequestError(response.error);

  return response.result;
}
