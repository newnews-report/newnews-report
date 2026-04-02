import React from 'react';
interface WorldNewsProps {
    thumbnailText?: string;
    targetPlatform?: string;
    hookFrames?: number;
    ctaFrames?: number;
    bodyFrames?: number;
    outroFrames?: number;
    logoFrames?: number;
    thumbnailFrames?: number;
    audioPaths?: {
        hook: string;
        cta?: string;
        body: string;
        outro: string;
    };
    imageUrls?: string[];
    scriptText?: {
        hook: string;
        body: string;
        outro: string;
    };
}
export declare const WorldNews: React.FC<WorldNewsProps>;
export {};
