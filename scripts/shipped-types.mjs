import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TYPED_CONSUMER = "typed-consumer.ts";
const TYPED_CONSUMER_SOURCE = fileURLToPath(
  new URL(`./${TYPED_CONSUMER}`, import.meta.url),
);
const TYPESCRIPT_COMPILER = fileURLToPath(
  new URL("../node_modules/typescript/bin/tsc", import.meta.url),
);
const PACKAGE_JSON_OF_A_CONSUMER = {
  CommonJS: { name: "typed-consumer" },
  ESM: { name: "typed-consumer", type: "module" },
};
const HOW_A_CONSUMER_COMPILES = {
  compilerOptions: {
    module: "node16",
    moduleResolution: "node16",
    target: "ES2022",
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
  },
  include: [TYPED_CONSUMER],
};

export function assertShippedTypesReachEveryConsumer(packageRoot, temporary) {
  for (const moduleSystem of Object.keys(PACKAGE_JSON_OF_A_CONSUMER))
    typeCheckAConsumer(moduleSystem, packageRoot, temporary);
}

function typeCheckAConsumer(moduleSystem, packageRoot, temporary) {
  const consumerRoot = consumerThatInstalledThePackage(
    moduleSystem,
    packageRoot,
    temporary,
  );
  try {
    execFileSync(
      process.execPath,
      [TYPESCRIPT_COMPILER, "--project", consumerRoot],
      { encoding: "utf8", stdio: "pipe" },
    );
  } catch (failedTypeCheck) {
    throw new Error(
      `A ${moduleSystem} consumer cannot use the shipped types:\n${failedTypeCheck.stdout}${failedTypeCheck.stderr}`,
    );
  }
}

function consumerThatInstalledThePackage(moduleSystem, packageRoot, temporary) {
  const consumerRoot = join(temporary, `typed-consumer-${moduleSystem}`);
  mkdirSync(join(consumerRoot, "node_modules"), { recursive: true });
  symlinkSync(
    packageRoot,
    join(consumerRoot, "node_modules", "aiseo-audit"),
    process.platform === "win32" ? "junction" : "dir",
  );
  writeFileSync(
    join(consumerRoot, "package.json"),
    JSON.stringify(PACKAGE_JSON_OF_A_CONSUMER[moduleSystem]),
  );
  writeFileSync(
    join(consumerRoot, "tsconfig.json"),
    JSON.stringify(HOW_A_CONSUMER_COMPILES),
  );
  copyFileSync(TYPED_CONSUMER_SOURCE, join(consumerRoot, TYPED_CONSUMER));
  return consumerRoot;
}
