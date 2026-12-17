export type ProviderId = 'groq' | 'gemini';

export interface ProviderSettings {
  /** The key that authenticates the user against the provider. */
  apiKey: string;

  /** The model that listens to the audio. */
  model: string;
}

export interface Settings {
  /** The service that processes the voice messages. */
  provider: ProviderId;

  /** The language of the summaries, or `auto` to follow the language of the audio. */
  summaryLanguage: string;

  groq: ProviderSettings & {
    /** The model that writes the summary from the transcript. */
    summaryModel: string;
  };

  gemini: ProviderSettings;
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'groq',
  summaryLanguage: 'auto',
  groq: {
    apiKey: '',
    model: 'whisper-large-v3-turbo',
    summaryModel: 'openai/gpt-oss-120b',
  },
  gemini: { apiKey: '', model: 'gemini-4-hydrogen' },
};

/**
 * Completes stored settings with the default value of every missing or empty field.
 *
 * @param {Partial<Settings>} [stored] Optional. The settings as they were last saved.
 *
 * @returns {Settings} A full set of settings.
 */
export function withDefaults(stored: Partial<Settings> = {}): Settings {
  const { groq, gemini } = DEFAULT_SETTINGS;

  return {
    provider: stored.provider ?? DEFAULT_SETTINGS.provider,
    summaryLanguage: stored.summaryLanguage || DEFAULT_SETTINGS.summaryLanguage,
    groq: {
      apiKey: stored.groq?.apiKey ?? '',
      model: stored.groq?.model || groq.model,
      summaryModel: stored.groq?.summaryModel || groq.summaryModel,
    },
    gemini: {
      apiKey: stored.gemini?.apiKey ?? '',
      model: stored.gemini?.model || gemini.model,
    },
  };
}
