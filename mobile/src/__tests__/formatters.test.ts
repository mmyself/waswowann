import test from "node:test";
import assert from "node:assert/strict";
import {
  formatCoords,
  formatDuration,
  formatProbability,
  formatSigmaMeters,
  goalStatusLabel,
  prioritizeFocusGoals,
} from "../utils/formatters";
import type { GoalEvaluation } from "../types/waswowann";

test("formatSigmaMeters formats meters and kilometers", () => {
  assert.equal(formatSigmaMeters(12.4), "± 12 m");
  assert.equal(formatSigmaMeters(1500), "± 1.5 km");
  assert.equal(formatSigmaMeters(null), "unbekannt");
});

test("formatCoords formats coordinates and handles missing values", () => {
  assert.equal(formatCoords(52.52, 13.405, 20), "52.5200, 13.4050 (± 20 m)");
  assert.equal(formatCoords(null, 13.4), "Kein Standort");
});

test("formatDuration & formatProbability", () => {
  assert.equal(formatDuration(86400 * 8, 86400 * 2), "8 d ± 2 d");
  assert.equal(formatProbability(0.764), "76 %");
  assert.equal(goalStatusLabel("at_risk"), "Gefährdet");
});

test("prioritizeFocusGoals orders broken -> at_risk -> on_track and excludes cancelled", () => {
  const mk = (id: string, status: GoalEvaluation["status"], prob: number): GoalEvaluation => ({
    goal_id: id,
    entity_id: "e1",
    property_name: "p",
    label: id,
    stage: 1,
    status,
    goal_probability: prob,
    dimension_probs: {},
    broken_dimensions: [],
    predicted_state_id: null,
    alternative_branches: [],
    summary: "",
  });

  const out = prioritizeFocusGoals(
    [
      mk("ok-high", "on_track", 0.9),
      mk("cancel", "cancelled", 0.1),
      mk("risk", "at_risk", 0.5),
      mk("broken", "broken", 0.2),
    ],
    3
  );
  assert.deepEqual(
    out.map((g) => g.goal_id),
    ["broken", "risk", "ok-high"]
  );
});
