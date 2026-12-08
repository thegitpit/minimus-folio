import metadata from "./package.json" with { type: "json" };
export const FOLIO_PROTOTYPE_VERSION =
  typeof __PACKAGE_VERSION__ === "undefined" ? metadata.version : __PACKAGE_VERSION__;
