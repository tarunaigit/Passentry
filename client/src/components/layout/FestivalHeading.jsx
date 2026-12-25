import React from "react";

export function FestivalHeading({ title, subtitle }) {
  return (
    <div className="page-heading">
      <div className="page-titles festival-width">
        <h1>{title}</h1>
        {subtitle && <p className="heading-description">{subtitle}</p>}
      </div>
    </div>
  );
}
