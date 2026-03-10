import { Composition } from 'remotion';
import { WorldNews } from './WorldNews';
import { WeeklyNews } from './WeeklyNews';

export const RemotionRoot: React.FC = () => {
    return (
        <>
            <Composition
                id="worldnews-v1"
                component={WorldNews as any}
                durationInFrames={1800} // 60 seconds at 30 fps
                fps={30}
                width={1080}
                height={1920}
            />
            <Composition
                id="weekly-summary-v1"
                component={WeeklyNews as any}
                durationInFrames={9000} // Default 5 min
                fps={30}
                width={1920}
                height={1080}
            />
        </>
    );
};
