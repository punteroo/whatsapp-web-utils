import type { ProviderSettings } from '../../shared/settings';
import type { AudioPayload, VoiceSummary } from '../../shared/voice-summary';
import { buildSummaryInstructions, SUMMARY_PROPERTIES } from './prompt';
import {
  type ISummaryProvider,
  parseModelJson,
  ProviderError,
  requestJson,
} from './provider';

const SERVICE = 'Gemini',
  API_URL = 'https://generativelanguage.googleapis.com/v1beta';

/** Gemini takes requests of up to 20 MB, this leaves room for the instructions. */
const MAX_BASE64_LENGTH = 19 * 1000 * 1000;

interface Interaction {
  steps?: Array<{
    type: string;
    content?: Array<{ type: string; text?: string }>;
  }>;
}

/** Transcribes and summarizes in a single request, as Gemini listens to the audio directly. */
export class GeminiProvider implements ISummaryProvider {
  readonly #settings: ProviderSettings;

  public constructor(settings: ProviderSettings) {
    this.#settings = settings;
  }

  public async summarize(
    audio: AudioPayload,
    language: string,
  ): Promise<VoiceSummary> {
    if (audio.base64.length > MAX_BASE64_LENGTH)
      throw new ProviderError(
        'too-large',
        'This audio is over the 14 MB that Gemini accepts.',
      );

    const interaction = await requestJson<Interaction>(
      SERVICE,
      `${API_URL}/interactions`,
      {
        method: 'POST',
        headers: {
          ...this.#headers,
          'Content-Type': 'application/json',
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({
          model: this.#settings.model,
          // Keep Google from storing the conversation on its side.
          store: false,
          system_instruction: buildSummaryInstructions(language),
          input: [
            {
              type: 'audio',
              data: audio.base64,
              // Gemini knows this container by another name.
              mime_type:
                audio.mimeType === 'audio/mp4' ? 'audio/m4a' : audio.mimeType,
            },
            {
              type: 'text',
              text: 'Transcribe this voice message word by word in its original language, then summarize it.',
            },
          ],
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                transcript: {
                  type: 'string',
                  description:
                    'Everything that was said, in the original language. Empty if there is no speech.',
                },
                ...SUMMARY_PROPERTIES,
              },
              required: ['transcript', 'summary', 'points'],
            },
          },
        }),
      },
    );

    // The answer also lists the reasoning steps, only the last output matters.
    const output = interaction.steps?.findLast(
        (step) => step.type === 'model_output',
      ),
      text = output?.content?.map((part) => part.text ?? '').join('');

    const {
      transcript = '',
      summary = '',
      points = [],
    } = parseModelJson(SERVICE, text);

    return { transcript: transcript.trim(), summary: summary.trim(), points };
  }

  public async verify(): Promise<void> {
    await requestJson(
      SERVICE,
      `${API_URL}/models/${encodeURIComponent(this.#settings.model)}`,
      { headers: this.#headers },
    );
  }

  get #headers(): Record<string, string> {
    return { 'x-goog-api-key': this.#settings.apiKey };
  }
}
