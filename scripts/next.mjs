// Apply Next's documented opt-out before the CLI or any workers load.
// https://nextjs.org/telemetry
process.env.NEXT_TELEMETRY_DISABLED = "1";

// Next 16.5 also fetches npm dist-tags on the first hot-reload connection.
// Use a Fetch-blocked loopback port for that optional version check only
// within the dev process tree. This does not change npm ci or user settings.
if (process.argv[2] === "dev") {
  process.env.npm_config_registry = "http://127.0.0.1:1/";
}

await import("next/dist/bin/next");
