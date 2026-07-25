import { chmod, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Restore the executable bit on the CLI entrypoint.
 *
 * `package.json` points `bin.jinn` at `dist/bin/jinn.js`, and the built file
 * carries mode 755 with a `#!/usr/bin/env node` shebang — but an install can
 * land it at 644, and then every `jinn` invocation dies with
 * `permission denied: jinn`. That is not cosmetic: it takes out `jinn start`,
 * `stop` and `restart` at once, so the operator cannot even bring the gateway
 * back down the normal way. Observed on a global install and again on two
 * subsequent local installs.
 *
 * Cheap and idempotent, so it simply runs on every install. Non-fatal: a
 * package installed read-only should not fail the whole install over this.
 */
async function fixCliEntrypoint() {
  if (process.platform === "win32") return;
  const here = dirname(fileURLToPath(import.meta.url));
  const entry = join(here, "..", "dist", "bin", "jinn.js");
  try {
    await chmod(entry, 0o755);
  } catch {
    // Absent (source checkout without a build) or unwritable — neither is
    // worth failing an install for.
  }
}

await fixCliEntrypoint();

if (process.platform !== "darwin") {
  process.exit(0);
}

const require = createRequire(import.meta.url);
let nodePtyRoot;
try {
  nodePtyRoot = dirname(require.resolve("node-pty/package.json"));
} catch (error) {
  throw new Error("jinn-cli postinstall could not resolve node-pty/package.json", { cause: error });
}

async function fixPrebuilds(nodePtyRoot) {
  let platforms;
  try {
    platforms = await readdir(join(nodePtyRoot, "prebuilds"), {
      withFileTypes: true,
    });
  } catch (error) {
    throw new Error(`jinn-cli postinstall could not read node-pty prebuilds at ${nodePtyRoot}`, { cause: error });
  }

  const darwinPrebuilds = platforms.filter(
    (platform) => platform.isDirectory() && platform.name.startsWith("darwin-"),
  );
  if (darwinPrebuilds.length === 0) {
    throw new Error(`jinn-cli postinstall found no Darwin node-pty prebuilds at ${nodePtyRoot}`);
  }

  await Promise.all(darwinPrebuilds.map(async (platform) => {
    const helper = join(nodePtyRoot, "prebuilds", platform.name, "spawn-helper");
    try {
      await chmod(helper, 0o755);
    } catch (error) {
      throw new Error(`jinn-cli postinstall could not chmod node-pty helper ${helper}`, { cause: error });
    }
  }));
}

await fixPrebuilds(nodePtyRoot);
