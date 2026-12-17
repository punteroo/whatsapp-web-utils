import type { IFeature } from './feature';
import { VoiceSummaryFeature } from './features/voice-summary';

/** Every utility of the extension. Add new ones here. */
const features: Array<IFeature> = [new VoiceSummaryFeature()];

for (const feature of features) feature.start();
