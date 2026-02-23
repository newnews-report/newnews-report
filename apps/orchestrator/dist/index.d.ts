import { Queue } from 'bullmq';
import { ContentStatus } from '@news-pipeline/shared';
export declare const queues: {
    collect: Queue<any, any, string, any, any, string>;
    script: Queue<any, any, string, any, any, string>;
    render: Queue<any, any, string, any, any, string>;
    publish: Queue<any, any, string, any, any, string>;
};
export declare function transition(entityId: string, from: ContentStatus, to: ContentStatus): Promise<void>;
