// Hybrid logical clock. Timestamps sort correctly as plain strings:
//   <wall ms, 13 digits>-<counter, 6 digits>-<device id>
// The device id at the end breaks ties, so every device orders events
// the same way.

export interface ClockState {
  wall: number;
  counter: number;
}

const COUNTER_MAX = 999_999;

export function formatTs(wall: number, counter: number, device: string): string {
  return `${String(wall).padStart(13, "0")}-${String(counter).padStart(6, "0")}-${device}`;
}

export function parseTs(ts: string): { wall: number; counter: number; device: string } {
  const [wall, counter, ...rest] = ts.split("-");
  return { wall: Number(wall), counter: Number(counter), device: rest.join("-") };
}

/** Next timestamp for a local event. */
export function tick(state: ClockState, now: number, device: string): { state: ClockState; ts: string } {
  let wall = state.wall;
  let counter = state.counter;
  if (now > wall) {
    wall = now;
    counter = 0;
  } else {
    counter += 1;
    if (counter > COUNTER_MAX) {
      wall += 1;
      counter = 0;
    }
  }
  return { state: { wall, counter }, ts: formatTs(wall, counter, device) };
}

/** Advance the clock past a timestamp seen from another device. */
export function receive(state: ClockState, remoteTs: string, now: number): ClockState {
  const remote = parseTs(remoteTs);
  const wall = Math.max(state.wall, remote.wall, now);
  let counter: number;
  if (wall === state.wall && wall === remote.wall) {
    counter = Math.max(state.counter, remote.counter) + 1;
  } else if (wall === state.wall) {
    counter = state.counter + 1;
  } else if (wall === remote.wall) {
    counter = remote.counter + 1;
  } else {
    counter = 0;
  }
  if (counter > COUNTER_MAX) {
    return { wall: wall + 1, counter: 0 };
  }
  return { wall, counter };
}
