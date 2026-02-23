export type ContentStatus =
    | 'DISCOVERED'
    | 'SOURCED'
    | 'SCRIPTED'
    | 'RENDERED'
    | 'UPLOADING'
    | 'PUBLISHED'
    | 'DONE'
    | 'FAILED';

export type JobType = 'collect' | 'script' | 'render' | 'publish';

export interface WorkflowJob {
    id: string;
    type: JobType;
    entityId: string;
    attempt: number;
}
