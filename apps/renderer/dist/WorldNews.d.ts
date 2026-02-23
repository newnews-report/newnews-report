import React from 'react';
interface WorldNewsProps {
    thumbnailText?: string;
    targetPlatform?: string;
    hookFrames?: number;
    bodyFrames?: number;
    outroFrames?: number;
    logoFrames?: number;
    audioPaths?: {
        hook: string;
        body: string;
        outro: string;
    };
    imageUrls?: string[];
}
export declare const WorldNews: React.FC<WorldNewsProps>;
export {};
