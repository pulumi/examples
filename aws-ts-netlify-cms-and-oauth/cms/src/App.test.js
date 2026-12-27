import React, { act } from "react";
import App from "./App";
import CMS from "decap-cms-app";
import { createRoot } from "react-dom/client";

// The CMS itself only runs in a real browser.
jest.mock("decap-cms-app", () => ({ init: jest.fn() }));

it("renders without crashing", () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<App />));
  expect(CMS.init).toHaveBeenCalled();
  act(() => root.unmount());
});
