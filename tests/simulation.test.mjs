import assert from "node:assert/strict";
import test from "node:test";
import { Simulation } from "../src/simulation.mjs";

function checkNeighbors(simulation) {
  const { count, width, height, radius, x, y } = simulation;
  for (let i = 0; i < count; i++) {
    const expected = [];
    for (let j = 0; j < count; j++) {
      const dx = x[j] - x[i];
      const dy = y[j] - y[i];
      if (Math.hypot(dx - width * Math.round(dx / width), dy - height * Math.round(dy / height)) < radius) {
        expected.push(j);
      }
    }
    const actual = [];
    simulation.forEachNeighbor(i, j => actual.push(j));
    assert.deepEqual(actual.sort((a, b) => a - b), expected);
  }
  const bucketEntries = [];
  for (const first of simulation.head) {
    for (let i = first; i !== -1; i = simulation.next[i]) {
      bucketEntries.push(i);
      assert.ok(bucketEntries.length <= count);
    }
  }
  assert.deepEqual(bucketEntries.sort((a, b) => a - b), Array.from({ length: count }, (_, i) => i));
}

test("periodic cells match brute force across steps and box shapes", () => {
  for (const [width, height] of [[7, 3], [3.8, 3.8], [2, 2], [0.8, 9.2], [20, 10]]) {
    const simulation = new Simulation({ count: 60, width, height, seed: 35 });
    simulation.x[0] = 0.02;
    simulation.x[1] = width - 0.02;
    simulation.y[0] = 0.02;
    simulation.y[1] = height - 0.02;
    simulation.rebuildCells();
    for (let step = 0; step < 5; step++) {
      checkNeighbors(simulation);
      simulation.step();
    }
  }
});

test("angular velocity relaxes to a biased mean with no noise", () => {
  const simulation = new Simulation({
    model: "memory", count: 1, dt: 0.25, memory: 2, meanOmega: 0.2, omegaStd: 0,
  });
  simulation.omega[0] = 0.7;
  for (let step = 0; step < 8; step++) simulation.step();
  assert.ok(Math.abs(simulation.omega[0] - (0.2 + 0.5 * Math.exp(-1))) < 1e-14);
});

test("angular velocity receives independent kicks with the expected variance", () => {
  const simulation = new Simulation({
    model: "memory", count: 4096, width: 200, dt: 0.5, memory: 1,
    meanOmega: 0.2, omegaStd: 0.4,
  });
  simulation.omega.fill(simulation.meanOmega);
  simulation.step();
  const kicks = simulation.omega.map(value => value - simulation.meanOmega);
  const mean = kicks.reduce((sum, value) => sum + value, 0) / kicks.length;
  const variance = kicks.reduce((sum, value) => sum + (value - mean) ** 2, 0) / kicks.length;
  assert.ok(Math.abs(mean) < 0.015);
  assert.ok(Math.abs(variance - 0.16 * (1 - Math.exp(-1))) < 0.01);
});

test("a noise-free Vicsek pair aligns synchronously across a periodic seam", () => {
  const simulation = new Simulation({ count: 2, width: 4, height: 3, dt: 0.5, noise: 0 });
  simulation.x.set([0.1, 3.9]);
  simulation.y.fill(1);
  simulation.heading.set([0, Math.PI / 2]);
  simulation.rebuildCells();
  simulation.step();
  assert.ok(simulation.heading.every(theta => Math.abs(theta - Math.PI / 4) < 1e-12));
  assert.ok(Math.abs(simulation.x[0] - 0.6) < 1e-12);
  assert.ok(Math.abs(simulation.y[1] - 1.5) < 1e-12);
  assert.ok(Math.abs(simulation.order().polar - 1) < 1e-12);
});

test("polar and nematic alignment differ for perpendicular perturbations", () => {
  for (const symmetry of [1, 2]) {
    const simulation = new Simulation({
      model: "memory", count: 2, symmetry, omegaStd: 0, speed: 0, dt: 0.1,
    });
    simulation.x.fill(0);
    simulation.y.fill(0);
    simulation.heading.set([0, Math.PI / 2]);
    simulation.rebuildCells();
    simulation.step();
    assert.ok(Math.abs(simulation.heading[0] - (symmetry === 1 ? 0.1 : 0)) < 1e-12);
  }
});

test("seeded runs reproduce state and order measurements", () => {
  for (const model of ["vicsek", "memory"]) {
    const first = new Simulation({ model, seed: 9 });
    const second = new Simulation({ model, seed: 9 });
    for (let step = 0; step < 10; step++) {
      first.step();
      second.step();
    }
    for (const key of ["x", "y", "heading", "omega"]) assert.deepEqual(first[key], second[key]);
    assert.deepEqual(first.order(), second.order());
  }
});
