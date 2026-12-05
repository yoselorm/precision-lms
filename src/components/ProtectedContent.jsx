import React from "react";

const block = (e) => e.preventDefault();

// Wraps course material so it can't be saved the easy ways: no right-click
// menu ("Save video/image as…"), no dragging images or videos out, and —
// with `noCopy` — no selecting or copying text. It raises the bar; it can't
// stop someone using the browser's developer tools.
export default function ProtectedContent({ children, noCopy = false, className = "", ...rest }) {
  return (
    <div
      {...rest}
      onContextMenu={block}
      onDragStart={block}
      onCopy={noCopy ? block : undefined}
      onCut={noCopy ? block : undefined}
      className={`${noCopy ? "select-none" : ""} [&_img]:pointer-events-none [&_video]:[-webkit-user-drag:none] ${className}`}
    >
      {children}
    </div>
  );
}
