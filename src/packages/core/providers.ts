import type { Provider } from './provider.js';

export class ProviderRegistry {
    private readonly providers = new Map<string, Provider>();

    register(provider: Provider): void {
        if (this.providers.has(provider.name)) {
            throw new Error(
                `Provider already registered: ${provider.name}`,
            );
        }

        this.providers.set(provider.name, provider);
    }

    get(name: string): Provider {
        const provider = this.providers.get(name);

        if (!provider) {
            throw new Error(`Unknown provider: ${name}`);
        }

        return provider;
    }

    has(name: string): boolean {
        return this.providers.has(name);
    }

    list(): Provider[] {
        return Array.from(this.providers.values());
    }
}