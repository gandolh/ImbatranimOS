import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { LaunchDto, StartDto } from "./linux-apps.dto";

describe("a launch request's id", () => {
  const refused = (Dto: typeof StartDto, launch: unknown) =>
    validateSync(plainToInstance(Dto, { session: "abcdefghijklmnop", launch })).map((e) => e.property);

  it.each([StartDto, LaunchDto])("is 8 to 64 letters, digits and dashes, or left out (%p)", (Dto) => {
    for (const ok of [undefined, "a1b2-c3d", "3f0c8a52-6f0e-4a55-9a52-1d2f3a4b5c6d", "A".repeat(64)])
      expect([ok, refused(Dto, ok)]).toEqual([ok, []]);
    for (const bad of [
      "",
      "a1b2-c3",
      "A".repeat(65),
      "with space",
      "one\ntwo-three",
      "PATH=/srv/x",
      12345678,
      ["a1b2-c3d"],
    ])
      expect([bad, refused(Dto, bad)]).toEqual([bad, ["launch"]]);
  });
});
