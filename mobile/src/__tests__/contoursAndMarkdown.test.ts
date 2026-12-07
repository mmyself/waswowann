import test from "node:test";
import assert from "node:assert/strict";
import {
  ellipseRing,
  isMappable,
  observationPointFeatures,
  uncertaintyFeatures,
} from "../utils/contours";
import { parseEditorialMarkdown } from "../utils/markdownParser";
import type { ObservationSummary } from "../types/waswowann";

test("isMappable and ellipseRing handle valid and invalid coordinates", () => {
  assert.equal(isMappable(52.5, 13.4), true);
  assert.equal(isMappable(89.9, 13.4), false);
  const ring = ellipseRing(13.4, 52.5, 50);
  assert.ok(ring && ring.length === 49);
  assert.deepEqual(ring[0], ring[48]);
});

test("uncertaintyFeatures generates 68 and 95 percent contours", () => {
  const obs: ObservationSummary = {
    id: "o1",
    title: "Test",
    category: "Pilz",
    environment: "outdoor",
    lat: 52.5,
    lon: 13.4,
    observed_at: null,
    thumbnail_url: null,
    source: "local",
    media_count: 1,
    location_measurement_count: 1,
    first_observed_at: null,
    last_observed_at: null,
    sigma_meters: 25,
    sigma_seconds: 60,
  };
  const fc = uncertaintyFeatures([obs]);
  assert.equal(fc.features.length, 2);
  assert.deepEqual(
    fc.features.map((f) => f.properties.level),
    [68, 95]
  );
  assert.equal(observationPointFeatures([obs]).features.length, 1);
});

test("parseEditorialMarkdown parses headings, lists, and blockquotes", () => {
  const blocks = parseEditorialMarkdown("# Status\n\n> Alles gut\n\n- Punkt **eins**\n- Punkt zwei");
  assert.equal(blocks[0].type, "heading");
  assert.equal(blocks[1].type, "blockquote");
  assert.equal(blocks[2].type, "list");
});
