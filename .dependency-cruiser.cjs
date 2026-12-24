module.exports = {
  extends: "./vendor/house-style/.dependency-cruiser.cjs",
  forbidden: [
    { name: "no-circular", severity: "error", from: { pathNot: "^apps/core/" }, to: { circular: true } },
    {
      name: "no-circular-in-core",
      severity: "warn",
      comment: "The desktop has one knot of files that import each other. It is a warning until that knot is cut.",
      from: { path: "^apps/core/" },
      to: { circular: true },
    },
  ],
};
