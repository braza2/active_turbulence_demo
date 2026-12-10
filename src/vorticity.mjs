// Estimate the curl of binned mean velocity on the periodic domain.
export function estimateVorticity({ count, width, height, speed, x, y, heading }, bins) {
  const occupancy = new Uint32Array(bins ** 2);
  const velocityX = new Float64Array(occupancy.length);
  const velocityY = new Float64Array(occupancy.length);
  const dx = width / bins;
  const dy = height / bins;
  for (let i = 0; i < count; i++) {
    const column = Math.min(bins - 1, Math.floor(x[i] / dx));
    const row = Math.min(bins - 1, Math.floor(y[i] / dy));
    const id = row * bins + column;
    occupancy[id]++;
    velocityX[id] += speed * Math.cos(heading[i]);
    velocityY[id] += speed * Math.sin(heading[i]);
  }
  const curl = new Float64Array(occupancy.length);
  for (let row = 0; row < bins; row++) {
    const previousRow = ((row + bins - 1) % bins) * bins;
    const nextRow = ((row + 1) % bins) * bins;
    for (let column = 0; column < bins; column++) {
      const left = row * bins + (column + bins - 1) % bins;
      const right = row * bins + (column + 1) % bins;
      const bottom = previousRow + column;
      const top = nextRow + column;
      const hasData = occupancy[left] && occupancy[right] && occupancy[bottom] && occupancy[top];
      curl[row * bins + column] = hasData
        ? (velocityY[right] / occupancy[right] - velocityY[left] / occupancy[left]) / (2 * dx) -
          (velocityX[top] / occupancy[top] - velocityX[bottom] / occupancy[bottom]) / (2 * dy)
        : NaN;
    }
  }
  return curl;
}
