export default function StoryLoading() {
  return (
    <div className="storyPage loadingStory" role="status" aria-busy="true">
      <span className="visuallyHidden">Loading · Cargando · 加载中</span>
      <div className="loadingStoryHero" />
      <div className="loadingStoryBody">
        <span className="loadingBar loadingBar--title" />
        <span className="loadingBar" />
        <span className="loadingBar" />
        <span className="loadingBar loadingBar--short" />
      </div>
    </div>
  );
}
