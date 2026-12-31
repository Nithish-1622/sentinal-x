// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";

describe("Sentinel-X Studio", () => {
  it("labels the offline fixture and renders the dual oracle", () => {
    render(<App />);
    expect(screen.getByText("Fixture mode")).toBeInTheDocument();
    expect(screen.getByText(/Unauthorized request is rejected/i)).toBeInTheDocument();
    expect(screen.getByText(/Authorized request succeeds/i)).toBeInTheDocument();
  });
});
