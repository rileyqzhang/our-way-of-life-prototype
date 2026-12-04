import { collectionColorStyle } from "@/lib/content/collections";

export default function CollectionLoading() {
  return (
    <div className="collectionPage loadingCollection" style={collectionColorStyle()} role="status" aria-busy="true">
      <span className="visuallyHidden">Loading · Cargando · 加载中</span>
      <div className="collectionPageInner">
        <div className="loadingCollectionHead">
          <span className="loadingBar loadingBar--short" />
          <span className="loadingBar loadingBar--title" />
        </div>
        <div className="participantStoryGrid">
          {Array.from({ length: 8 }, (_, index) => (
            <span className="loadingCard" key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}
