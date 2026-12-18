import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("../config/gameConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../config/gameConfig")>();
  const { TEST_GAME_CONFIG } = await import("./fixtures/testGameConfig");
  return {
    ...actual,
    GAME_CONFIG: TEST_GAME_CONFIG,
    createDefaultPointWeights: (config = TEST_GAME_CONFIG) =>
      actual.createDefaultPointWeights(config),
    createDefaultFields: (config = TEST_GAME_CONFIG) =>
      actual.createDefaultFields(config),
    getFieldsByPhase: (
      phase: Parameters<typeof actual.getFieldsByPhase>[0],
      config = TEST_GAME_CONFIG,
    ) => actual.getFieldsByPhase(phase, config),
  };
});

import App from "../App";

describe("Scouter and Master UI integration flows", () => {
  it("completes a full Scouter flow, generates QR string, and imports into Master with conflict handling", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Screen A: Pre-Match Setup
    const scouterInput = screen.getByLabelText(/Scouter Name/i);
    await user.type(scouterInput, "Alex");
    const matchInput = screen.getByLabelText(/Match #/i);
    await user.clear(matchInput);
    await user.type(matchInput, "14");
    await user.type(screen.getByLabelText(/Team #/i), "122");
    await user.click(screen.getByRole("button", { name: /RED ALLIANCE/i }));

    // Requires first name + last initial
    await user.click(screen.getByRole("button", { name: /START MATCH/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/first name and last initial/i);

    await user.type(scouterInput, " M.");
    await user.click(screen.getByRole("button", { name: /START MATCH/i }));

    // Screen B: Active Match
    expect(screen.getByText(/Match 14 - Team 122/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Auto Climb/i }));
    await user.click(screen.getByRole("button", { name: /Increase Fuel in Hub/i }));
    await user.click(screen.getByRole("button", { name: /Increase Fuel in Hub/i }));

    await user.click(screen.getByRole("tab", { name: /Teleop/i }));
    await user.click(screen.getByRole("button", { name: /Increase Fuel in Hub/i }));

    await user.click(screen.getByRole("tab", { name: /Endgame/i }));
    await user.click(screen.getByRole("button", { name: "Level2" }));
    const notesInput = screen.getByLabelText(/Match Notes/i);
    expect(notesInput).toHaveAttribute("maxLength", "150");
    await user.type(notesInput, "Fast|cycle");
    expect(screen.getByTestId("notes-char-counter")).toHaveTextContent("10 / 150");

    await user.click(screen.getByRole("button", { name: /FINISH & QR/i }));

    // Screen C: QR Sync
    const nextMatchBtn = screen.getByRole("button", { name: /Next Match/i });
    expect(nextMatchBtn).toBeVisible();
    const manualSummary = screen.getByText(/Manual QR Data & Edit/i);
    expect(manualSummary.closest("details")).not.toHaveAttribute("open");
    const wireText = screen.getByTestId("qr-wire-string").textContent ?? "";
    expect(wireText).toBe("v1|2027va_qm14_122|Alex M.|14|122|R|1|2|1|Level2|Fast cycle");

    // Switch to Master Mode
    await user.click(screen.getByRole("button", { name: /^Master$/i }));
    await user.click(screen.getByText(/Manual QR Paste \/ JSON Backup Import/i));

    const pasteInput = screen.getByLabelText(/Paste QR Wire String/i);
    await user.type(pasteInput, wireText);
    await user.click(screen.getByRole("button", { name: /Import QR String/i }));

    expect(screen.getByRole("status")).toHaveTextContent(
      /Last Scanned: Match 14 - Team 122 \(Saved!\)/i,
    );
    expect(screen.getByText(/Collected Matches \(1\)/i)).toBeInTheDocument();

    // Paste modified data for same matchKey -> Conflict Modal
    const modifiedWire = "v1|2027va_qm14_122|Alex|14|122|R|1|3|1|Level3|Fast cycle";
    await user.type(pasteInput, modifiedWire);
    await user.click(screen.getByRole("button", { name: /Import QR String/i }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Overwrite Existing/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Overwritten!/i);
  });

  it("renders Phase 2 Analytics with editable point weights, team deep-dive, and 3-team alliance picker", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /^Master$/i }));
    await user.click(screen.getByText(/Manual QR Paste \/ JSON Backup Import/i));

    const pasteInput = screen.getByLabelText(/Paste QR Wire String/i);
    const wires = [
      // Team 122: autoClimb(6) + 2*4(8) + 4*2(8) + Level2(6) = 28 pts
      "v1|2027va_qm1_122|Alex|1|122|R|1|2|4|Level2|Quick intake",
      // Team 254: autoClimb(6) + 3*4(12) + 5*2(10) + Level3(12) = 40 pts
      "v1|2027va_qm2_254|Alex|2|254|B|1|3|5|Level3|Strong shooter",
    ];
    for (const wire of wires) {
      await user.type(pasteInput, wire);
      await user.click(screen.getByRole("button", { name: /Import QR String/i }));
    }

    await user.click(screen.getByRole("tab", { name: /^Analytics$/i }));
    expect(screen.getByText(/Team Averages Leaderboard/i)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Ranked team bar chart/i })).toBeInTheDocument();

    // Edit Point Weight for Teleop Fuel in Hub (2 -> 4): Team 254 jumps 40 -> 50
    await user.click(screen.getByText(/Point Weights \(Live Scoring Model\)/i));
    const teleopWeightInput = screen.getByLabelText(/TELEOP Fuel in Hub/i);
    await user.clear(teleopWeightInput);
    await user.type(teleopWeightInput, "4");
    expect(screen.getByText(/#254 \(50\.0\)/i)).toBeInTheDocument();

    // Switch to Team Deep-Dive
    await user.click(screen.getByRole("tab", { name: /Team Deep-Dive/i }));
    expect(screen.getByRole("img", { name: /Match-by-match team trend chart/i })).toBeInTheDocument();
    expect(screen.getByText(/Strong shooter/i)).toBeInTheDocument();

    // Switch to Alliance Picker and verify combined projection (254: 50 + 122: 36 = 86)
    await user.click(screen.getByRole("tab", { name: /Alliance Picker/i }));
    const projectionCard = screen.getByTestId("alliance-projection-card");
    expect(within(projectionCard).getByText("86.0")).toBeInTheDocument();
  });

  it("renders mobile Master tabs and compact match cards on narrow phone viewports", async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("max-width"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const user = userEvent.setup();
      render(<App />);

      await user.click(screen.getByRole("button", { name: /^Master$/i }));
      expect(screen.getByRole("tab", { name: /^Scanner$/i })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /^Matches \(0\)$/i })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /^Analytics$/i })).toBeInTheDocument();

      await user.click(screen.getByText(/Manual QR Paste \/ JSON Backup Import/i));
      await user.type(
        screen.getByLabelText(/Paste QR Wire String/i),
        "v1|2027va_qm7_122|Alex|7|122|R|1|2|3|Level1|Mobile card check",
      );
      await user.click(screen.getByRole("button", { name: /Import QR String/i }));

      await user.click(screen.getByRole("tab", { name: /^Matches \(1\)$/i }));
      const cardList = screen.getByTestId("mobile-match-cards");
      expect(within(cardList).getByText(/M7 · Team 122/i)).toBeInTheDocument();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it("supports switching schemas on Pre-Match, animated QR burst playback with pause/resume, and Excel export buttons", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Switch schema to 2025 REEFSCAPE
    await user.selectOptions(screen.getByLabelText(/Game Schema \/ Year/i), "2025-reefscape");
    await user.type(screen.getByLabelText(/Scouter Name/i), "Sam R.");

    // Scout Match 1
    await user.type(screen.getByLabelText(/Team #/i), "118");
    await user.click(screen.getByRole("button", { name: /START MATCH/i }));
    expect(screen.getByRole("button", { name: /Auto Leave/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /FINISH & QR/i }));
    expect(screen.getByTestId("qr-wire-string").textContent).toMatch(/^2025-reefscape:v1\|/);

    // Scout Match 2
    await user.click(screen.getByRole("button", { name: /Next Match/i }));
    await user.type(screen.getByLabelText(/Team #/i), "254");
    await user.click(screen.getByRole("button", { name: /START MATCH/i }));
    await user.click(screen.getByRole("button", { name: /FINISH & QR/i }));

    // Verify 2 unsynced matches in burst queue
    expect(screen.getByTestId("burst-frame-status")).toHaveTextContent(/Frame 2 \/ 2/i);

    // Step Prev -> Frame 1 / 2
    await user.click(screen.getByRole("button", { name: /Prev/i }));
    expect(screen.getByTestId("burst-frame-status")).toHaveTextContent(/Frame 1 \/ 2/i);

    // Play Burst at Fast (0.45s) and verify it advances to Frame 2 / 2, then Pause retains frame
    await user.click(screen.getByRole("button", { name: /Fast \(0\.45s\)/i }));
    await user.click(screen.getByRole("button", { name: /Play Burst/i }));
    await new Promise((resolve) => setTimeout(resolve, 550));
    expect(screen.getByTestId("burst-frame-status")).toHaveTextContent(/Frame 2 \/ 2/i);

    await user.click(screen.getByRole("button", { name: /Pause Burst/i }));
    expect(screen.getByTestId("burst-frame-status")).toHaveTextContent(/Frame 2 \/ 2/i);

    // Mark Queue Synced -> Unsynced count becomes 0
    await user.click(screen.getByRole("button", { name: /Mark Synced/i }));
    expect(screen.getByRole("tab", { name: /Unsynced \(0\)/i })).toBeInTheDocument();

    // Switch to Master and test cross-schema mismatch + 1-click switch + Excel export buttons
    await user.click(screen.getByRole("button", { name: /^Master$/i }));
    await user.click(screen.getByText(/Manual QR Paste \/ JSON Backup Import/i));
    const pasteInput = screen.getByLabelText(/Paste QR Wire String/i);
    await user.type(pasteInput, "v1|2027va_qm1_122|Alex|1|122|R|1|2|4|Level2|Legacy");
    await user.click(screen.getByRole("button", { name: /Import QR String/i }));

    expect(screen.getByRole("status")).toHaveTextContent(/Wrong Game Schema/i);
    await user.click(screen.getByRole("button", { name: /Switch to 2026 REBUILT/i }));
    expect(screen.getByRole("status")).toHaveTextContent(/Last Scanned: Match 1 - Team 122 \(Saved!\)/i);

    expect(screen.getByRole("button", { name: /EXPORT EXCEL \(\.XLSX\)/i })).toBeEnabled();
    await user.click(screen.getByRole("tab", { name: /^Analytics$/i }));
    expect(screen.getByRole("button", { name: /Export Excel \(\.xlsx\)/i })).toBeEnabled();
  });
});
