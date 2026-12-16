
import React from "react";

const Placeholder = ({ title }: { title: string }) => (
  <div className="p-4">
    <h1 className="text-2xl font-bold mb-4">{title}</h1>
    <p>This is a placeholder page for {title}.</p>
  </div>
);

export default Placeholder;
