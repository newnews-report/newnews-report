import { jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import { Composition } from 'remotion';
import { WorldNews } from './WorldNews';
export const RemotionRoot = () => {
    return (_jsx(_Fragment, { children: _jsx(Composition, { id: "worldnews-v1", component: WorldNews, durationInFrames: 1800, fps: 30, width: 1080, height: 1920, defaultProps: {
                hook: "Breaking News: Major discovery in AI field!",
                body: "Researchers have developed a new model that can understand complex human emotions in real-time. This could revolutionize how we interact with technology. Experts say this is a huge step forward.",
                outro: "Follow for more AI news!",
                hashtags: ["#AI", "#TechNews", "#Future"],
            } }) }));
};
//# sourceMappingURL=Root.js.map