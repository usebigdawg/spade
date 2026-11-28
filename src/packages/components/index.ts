import { ComponentRegistry } from '../core/registry.js';
import { NodeComponent } from './languages/node.js';
import { MysqlComponent } from './services/mysql.js';
import { PostgresComponent } from './services/postgres.js';
import { RedisComponent } from './services/redis.js';
import { BunComponent } from './tools/bun.js';
import { DockerComponent } from './tools/docker.js';
import { GhComponent } from './tools/gh.js';
import { UvComponent } from './tools/uv.js';

export function createComponentRegistry(): ComponentRegistry {
    const registry = new ComponentRegistry();

    for (const component of [
        NodeComponent,
        PostgresComponent,
        RedisComponent,
        MysqlComponent,
        DockerComponent,
        GhComponent,
        UvComponent,
        BunComponent,
    ]) {
        registry.register(component);
    }

    return registry;
}
