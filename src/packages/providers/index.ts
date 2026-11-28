import { ProviderRegistry } from '../core/providers.js';
import { BoatProvider } from './boat/index.js';

export function createProviderRegistry(env: NodeJS.ProcessEnv = process.env): ProviderRegistry {
    const registry = new ProviderRegistry();

    registry.register(
        new BoatProvider({
            apiKey: env.BOAT_API_KEY ?? '',
            baseUrl: env.BOAT_BASE_URL,
        }),
    );

    return registry;
}

export { BoatProvider } from './boat/index.js';
