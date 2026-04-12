import { Composition } from 'remotion';
import { WorldNews } from './WorldNews';
import { DeepDive } from './DeepDive';
import { WeeklyNews } from './WeeklyNews';

export const RemotionRoot: React.FC = () => {
    return (
        <>
            <Composition
                id="worldnews-v1"
                component={WorldNews as any}
                durationInFrames={1800}
                fps={30}
                width={1080}
                height={1920}
            />
            <Composition
                id="weekly-summary-v1"
                component={WeeklyNews as any}
                durationInFrames={9000}
                fps={30}
                width={1920}
                height={1080}
            />
            <Composition
                id="deepdive-v1"
                component={DeepDive as any}
                durationInFrames={27000}
                fps={30}
                width={1920}
                height={1080}
                defaultProps={{
                    chapters: [],
                    logoFrames: 90,
                }}
            />
        </>
    );
};
