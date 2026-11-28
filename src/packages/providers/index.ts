import { ProviderRegistry } from '../core/providers.js';
import { BoatProvider } from './boat/index.js';

export function createProviderRegistry(): ProviderRegistry {
    const registry = new ProviderRegistry();

    registry.register(
        new BoatProvider({
            apiKey: process.env.BOAT_API_KEY ?? '',
        }),
    );

    return registry;
}

export { BoatProvider } from './boat/index.js';