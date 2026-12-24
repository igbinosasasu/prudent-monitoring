import { runDemoSeed } from "./demo-app";

runDemoSeed()
  .then(() => console.log("Demo data created: Alpha, Horizon and Meridian."))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
