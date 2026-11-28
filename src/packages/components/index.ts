import { ComponentRegistry } from '../core/registry.js';
import { NodeComponent } from './languages/node.js';

export function createComponentRegistry(): ComponentRegistry {
    const registry = new ComponentRegistry();

    registry.register(NodeComponent);

    return registry;
}