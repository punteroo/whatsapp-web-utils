import type { Settings } from '../../shared/settings';
import { GeminiProvider } from './gemini';
import { GroqProvider } from './groq';
import { type ISummaryProvider, ProviderError } from './provider';

/**
 * Prepares the provider the user selected.
 *
 * @param {Settings} settings The settings of the extension.
 *
 * @returns {ISummaryProvider} The provider, ready to be used.
 */
export function createProvider(settings: Settings): ISummaryProvider {
  const { provider } = settings;

  if (!settings[provider].apiKey)
    throw new ProviderError(
      'missing-key',
      'Add an API key in the settings to start summarizing.',
    );

  return provider === 'gemini'
    ? new GeminiProvider(settings.gemini)
    : new GroqProvider(settings.groq);
}
