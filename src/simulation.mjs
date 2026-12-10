const TURN = 2 * Math.PI;

function wrap(value, period) {
  const remainder = value % period;
  return remainder < 0 ? remainder + period : remainder;
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(random) {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(TURN * random());
}

export class Simulation {
  constructor({
    count = 500, width = 32, height = width, radius = 1, speed = 1,
    dt = 0.1, model = "vicsek", noise = 0.6, symmetry = 1, alignment = 1,
    memory = 10, meanOmega = 0, omegaStd = 0.2, seed = 1,
  } = {}) {
    if (!Number.isSafeInteger(count) || count < 1 ||
        !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
        ![width, height, radius, dt, memory].every(value => Number.isFinite(value) && value > 0) ||
        ![speed, noise, alignment, omegaStd].every(value => Number.isFinite(value) && value >= 0) ||
        !Number.isFinite(meanOmega) || ![1, 2].includes(symmetry) ||
        !["vicsek", "memory"].includes(model)) {
      throw new RangeError("Invalid simulation parameters");
    }

    Object.assign(this, {
      count, width, height, radius, speed, dt, model, noise,
      symmetry, alignment, memory, meanOmega, omegaStd, seed,
    });
    this.random = seededRandom(seed);
    this.x = new Float64Array(count);
    this.y = new Float64Array(count);
    this.heading = new Float64Array(count);
    this.omega = new Float64Array(count);
    this.nextHeading = new Float64Array(count);
    this.steps = 0;

    // Cell widths are at least the radius unless the entire axis fits in one cell.
    const maxCellsPerAxis = Math.ceil(Math.sqrt(count));
    this.columns = Math.min(maxCellsPerAxis, Math.max(1, Math.floor(width / radius)));
    this.rows = Math.min(maxCellsPerAxis, Math.max(1, Math.floor(height / radius)));
    this.cellWidth = width / this.columns;
    this.cellHeight = height / this.rows;
    this.head = new Int32Array(this.columns * this.rows);
    this.next = new Int32Array(count);
    this.cells = new Int32Array(count);
    this.stencils = Array.from(this.head, (_, id) => {
      const row = Math.floor(id / this.columns);
      const column = id % this.columns;
      const neighbors = new Set();
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          neighbors.add(wrap(row + dy, this.rows) * this.columns + wrap(column + dx, this.columns));
        }
      }
      return [...neighbors];
    });

    this.setMemory(memory);
    for (let i = 0; i < count; i++) {
      this.x[i] = width * this.random();
      this.y[i] = height * this.random();
      this.heading[i] = TURN * this.random();
      if (model === "memory") {
        this.omega[i] = meanOmega + omegaStd * gaussian(this.random);
      }
    }
    this.rebuildCells();
  }

  setMemory(memory) {
    if (!Number.isFinite(memory) || memory <= 0) throw new RangeError("Invalid memory time");
    this.memory = memory;
    this.decay = Math.exp(-this.dt / memory);
    this.kickStd = this.omegaStd * Math.sqrt(-Math.expm1(-2 * this.dt / memory));
  }

  rebuildCells() {
    this.head.fill(-1);
    for (let i = 0; i < this.count; i++) {
      const column = Math.min(this.columns - 1, Math.floor(this.x[i] / this.cellWidth));
      const row = Math.min(this.rows - 1, Math.floor(this.y[i] / this.cellHeight));
      const cell = row * this.columns + column;
      this.cells[i] = cell;
      this.next[i] = this.head[cell];
      this.head[cell] = i;
    }
  }

  forEachNeighbor(i, visit) {
    for (const cell of this.stencils[this.cells[i]]) {
      for (let j = this.head[cell]; j !== -1; j = this.next[j]) {
        const dx = Math.abs(this.x[j] - this.x[i]);
        const dy = Math.abs(this.y[j] - this.y[i]);
        const nearestX = Math.min(dx, this.width - dx);
        const nearestY = Math.min(dy, this.height - dy);
        if (nearestX ** 2 + nearestY ** 2 < this.radius ** 2) {
          visit(j);
        }
      }
    }
  }

  step() {
    const withMemory = this.model === "memory";
    for (let i = 0; i < this.count; i++) {
      const theta = this.heading[i];
      let cosine = 0;
      let sine = 0;
      let torque = 0;
      let neighbors = 0;
      this.forEachNeighbor(i, j => {
        if (withMemory) {
          if (j !== i) {
            torque += Math.sin(this.symmetry * (this.heading[j] - theta));
            neighbors++;
          }
        } else {
          cosine += Math.cos(this.heading[j]);
          sine += Math.sin(this.heading[j]);
        }
      });

      if (withMemory) {
        const alignmentRate = neighbors ? this.alignment * torque / neighbors : 0;
        this.nextHeading[i] = wrap(theta + (alignmentRate + this.omega[i]) * this.dt, TURN);
        // Exact OU transition over one step, with an independent kick per particle.
        this.omega[i] = this.meanOmega + (this.omega[i] - this.meanOmega) * this.decay +
          this.kickStd * gaussian(this.random);
      } else {
        const meanHeading = Math.hypot(cosine, sine) > 1e-12 ? Math.atan2(sine, cosine) : theta;
        this.nextHeading[i] = wrap(meanHeading + this.noise * (this.random() - 0.5), TURN);
      }
    }

    // Advance positions from the same time level used for the alignment calculation.
    const stride = this.speed * this.dt;
    for (let i = 0; i < this.count; i++) {
      this.x[i] = wrap(this.x[i] + stride * Math.cos(this.heading[i]), this.width);
      this.y[i] = wrap(this.y[i] + stride * Math.sin(this.heading[i]), this.height);
    }
    [this.heading, this.nextHeading] = [this.nextHeading, this.heading];
    this.steps++;
    this.rebuildCells();
  }

  order() {
    let polarX = 0;
    let polarY = 0;
    let nematicX = 0;
    let nematicY = 0;
    for (const theta of this.heading) {
      polarX += Math.cos(theta);
      polarY += Math.sin(theta);
      nematicX += Math.cos(2 * theta);
      nematicY += Math.sin(2 * theta);
    }
    return {
      polar: Math.hypot(polarX, polarY) / this.count,
      nematic: Math.hypot(nematicX, nematicY) / this.count,
    };
  }
}
