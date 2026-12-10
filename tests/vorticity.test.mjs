import assert from "node:assert/strict";
import test from "node:test";
import { estimateVorticity } from "../src/vorticity.mjs";

test("binned vorticity has the correct sign and wraps across the seam", () => {
  const x = [];
  const y = [];
  const heading = [];
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      x.push(column + 0.5);
      y.push(row + 0.5);
      heading.push([0, Math.PI / 2, 0, -Math.PI / 2][column]);
    }
  }
  const field = { count: 16, width: 4, height: 4, speed: 1, x, y, heading };
  assert.deepEqual([...estimateVorticity(field, 4)], Array.from({ length: 4 }, () => [1, 0, -1, 0]).flat());
  assert.ok(estimateVorticity({ ...field, count: 1 }, 4).every(Number.isNaN));
});
