import { type Settings, withDefaults } from './settings';

const KEY = 'settings';

/**
 * Obtains the settings of the extension.
 *
 * @returns {Promise<Settings>} The saved settings, completed with the defaults.
 */
export async function loadSettings(): Promise<Settings> {
  const stored = (await chrome.storage.local.get(KEY)) as {
    [KEY]?: Partial<Settings>;
  };

  return withDefaults(stored[KEY]);
}

/**
 * Saves the settings of the extension.
 *
 * @param {Settings} settings The settings to save.
 */
export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [KEY]: settings });
}
