import { expect, it } from "vitest";
import { moves, newCamp, stepCamp, conditions } from "./camp";

function run(seed: string, inputs: string) {
  const state = Array.from(inputs).reduce(
    (s, i) => stepCamp(s, moves[Number(i)]),
    newCamp(seed),
  );
  expect(state.inputs).toBe(inputs);
  return state;
}

it("prevents early nights, unaffordable or duplicate crafts and extra actions", () => {
  const start = newCamp("1234");
  for (const i of "345678")
    expect(stepCamp(start, moves[Number(i)])).toBe(start);
  const dusk = run("1234", "024");
  expect(conditions(dusk).damage).toBe(0);
  expect(stepCamp(dusk, "砍柴")).toBe(dusk);
  const camp = run("1234", "024802");
  expect(camp.wood).toBe(4);
  expect(stepCamp(camp, "石斧")).toBe(camp);
});

it("stops at death and scores only completed nights", () => {
  const lost = run("1234", "22282228");
  expect(lost).toMatchObject({ nights: 1, hp: 0, score: 10 });
  expect(stepCamp(lost, "捕鱼")).toBe(lost);
});

// Each rotation and direction of the five-day forecast has a rescue route.
it.each([
  ["1234", "0248205810281008061823280078"],
  ["0001", "0128400811285018026800182278"],
  ["0002", "0128402805180018000812682278"],
  ["0003", "0128400825180018001802682278"],
  ["0004", "0128400825180008126822780138"],
  ["000a", "0128400825180018000812682278"],
  ["000b", "0028401825180268001831280278"],
  ["000c", "0028402850183018026800182278"],
  ["000d", "0008251824080118000802682278"],
  ["000e", "0118240800182518026800182278"],
])("allows a perfect rescue for weather seed %s", (seed, log) => {
  const won = run(seed, log);
  expect(won).toMatchObject({ nights: 7, hp: 5, score: 120 });
  expect(won.end).toContain("救援船");
});
