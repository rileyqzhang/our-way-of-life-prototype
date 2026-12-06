/** Soften Google Website Translator DOM edits that fight React's reconciler. */

declare global {
  interface Window {
    __owlGoogleTranslateDomPatch?: boolean;
  }
}

export function applyGoogleTranslateDomPatch() {
  if (typeof window === "undefined" || window.__owlGoogleTranslateDomPatch) return;
  window.__owlGoogleTranslateDomPatch = true;

  const { removeChild, insertBefore } = Node.prototype;

  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child.parentNode !== this) {
      return child;
    }
    return removeChild.call(this, child) as T;
  };

  Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      return newNode;
    }
    return insertBefore.call(this, newNode, referenceNode) as T;
  };
}
