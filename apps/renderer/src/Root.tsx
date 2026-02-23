import { Composition } from 'remotion';
import { WorldNews } from './WorldNews';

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
                defaultProps={{
                    hook: "Breaking News: Major discovery in AI field!",
                    body: "Researchers have developed a new model that can understand complex human emotions in real-time. This could revolutionize how we interact with technology. Experts say this is a huge step forward.",
                    outro: "Follow for more AI news!",
                    hashtags: ["#AI", "#TechNews", "#Future"],
                }}
            />
        </>
    );
};
