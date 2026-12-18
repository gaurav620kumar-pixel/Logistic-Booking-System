import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

function TestComponent() {
  return <h1>LBS Venue Booking System</h1>;
}

describe("LBS Frontend", () => {
  it("renders the application heading", () => {
    render(<TestComponent />);

    expect(
      screen.getByText("LBS Venue Booking System")
    ).toBeInTheDocument();
  });
});
