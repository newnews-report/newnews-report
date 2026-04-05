import { Composition } from 'remotion';
import { WorldNews } from './WorldNews';
import { DeepDive } from './DeepDive';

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
                defaultProps={{
                    hook: "Breaking News: Major discovery in AI field!",
                    body: "Researchers have developed a new model that can understand complex human emotions in real-time.",
                    outro: "Follow for more AI news!",
                    hashtags: ["#AI", "#TechNews", "#Future"],
                }}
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
