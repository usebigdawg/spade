import { ProviderRegistry } from '../core/providers.js';
import { BoatProvider } from './boat/index.js';
import { E2BProvider } from './e2b/index.js';

export function createProviderRegistry(env: NodeJS.ProcessEnv = process.env): ProviderRegistry {
    const registry = new ProviderRegistry();

    registry.register(
        new BoatProvider({
            apiKey: env.BOAT_API_KEY ?? '',
            baseUrl: env.BOAT_BASE_URL,
        }),
    );
    registry.register(
        new E2BProvider({
            apiKey: env.E2B_API_KEY ?? '',
            apiUrl: env.E2B_API_URL || undefined,
            sandboxUrl: env.E2B_SANDBOX_URL || undefined,
            template: env.E2B_TEMPLATE,
            accessClientId: env.CF_ACCESS_CLIENT_ID,
            accessClientSecret: env.CF_ACCESS_CLIENT_SECRET,
        }),
    );

    return registry;
}

export { BoatProvider } from './boat/index.js';
export { E2BProvider } from './e2b/index.js';
