import { base64ToBytes } from '../../shared/base64';
import type { Settings } from '../../shared/settings';
import type { AudioPayload, VoiceSummary } from '../../shared/voice-summary';
import { buildSummaryInstructions, SUMMARY_PROPERTIES } from './prompt';
import {
  type ISummaryProvider,
  parseModelJson,
  ProviderError,
  requestJson,
} from './provider';

const SERVICE = 'Groq',
  API_URL = 'https://api.groq.com/openai/v1';

/** The largest file the free plan takes. */
const MAX_BYTES = 25 * 1000 * 1000;

/** Groq tells the audio format by the file extension. */
const EXTENSIONS: Record<string, string> = {
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
  'audio/flac': 'flac',
};

interface ChatCompletion {
  choices?: Array<{ message?: { content?: string } }>;
}

/** Transcribes with Whisper first, then summarizes the transcript with a language model. */
export class GroqProvider implements ISummaryProvider {
  readonly #settings: Settings['groq'];

  public constructor(settings: Settings['groq']) {
    this.#settings = settings;
  }

  public async summarize(
    audio: AudioPayload,
    language: string,
  ): Promise<VoiceSummary> {
    const transcript = await this.#transcribe(audio);
    if (!transcript) return { transcript, summary: '', points: [] };

    // The transcript is already worth showing, even if the summary fails.
    try {
      return { transcript, ...(await this.#condense(transcript, language)) };
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);

      return {
        transcript,
        summary: '',
        points: [],
        notice: `Transcribed, but not summarized. ${reason}`,
      };
    }
  }

  public async verify(): Promise<void> {
    for (const model of [this.#settings.model, this.#settings.summaryModel])
      await requestJson(SERVICE, `${API_URL}/models/${model}`, {
        headers: this.#headers,
      });
  }

  /**
   * Turns a voice message into text.
   *
   * @param {AudioPayload} audio The audio of the message.
   *
   * @returns {Promise<string>} Everything that was said.
   */
  async #transcribe(audio: AudioPayload): Promise<string> {
    const bytes = base64ToBytes(audio.base64);
    if (bytes.byteLength > MAX_BYTES)
      throw new ProviderError(
        'too-large',
        'This audio is over the 25 MB that Groq accepts.',
      );

    const form = new FormData(),
      extension = EXTENSIONS[audio.mimeType] ?? 'ogg';

    form.append('model', this.#settings.model);
    form.append('temperature', '0');
    form.append(
      'file',
      new Blob([bytes], { type: audio.mimeType }),
      `audio.${extension}`,
    );

    const { text = '' } = await requestJson<{ text?: string }>(
      SERVICE,
      `${API_URL}/audio/transcriptions`,
      { method: 'POST', headers: this.#headers, body: form },
    );

    return text.trim();
  }

  /**
   * Summarizes the text of a voice message.
   *
   * @param {string} transcript Everything that was said.
   * @param {string} language The language to write the summary in, or `auto` to follow the transcript.
   *
   * @returns {Promise<Pick<VoiceSummary, 'summary' | 'points'>>} The summary and its main points.
   */
  async #condense(
    transcript: string,
    language: string,
  ): Promise<Pick<VoiceSummary, 'summary' | 'points'>> {
    const completion = await requestJson<ChatCompletion>(
      SERVICE,
      `${API_URL}/chat/completions`,
      {
        method: 'POST',
        headers: { ...this.#headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.#settings.summaryModel,
          reasoning_effort: 'low',
          messages: [
            { role: 'system', content: buildSummaryInstructions(language) },
            { role: 'user', content: transcript },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'voice_summary',
              strict: true,
              schema: {
                type: 'object',
                properties: SUMMARY_PROPERTIES,
                required: ['summary', 'points'],
                additionalProperties: false,
              },
            },
          },
        }),
      },
    );

    const { summary = '', points = [] } = parseModelJson(
      SERVICE,
      completion.choices?.[0]?.message?.content,
    );

    return { summary: summary.trim(), points };
  }

  get #headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.#settings.apiKey}` };
  }
}
