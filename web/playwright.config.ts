import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

/**
 * EMAIL_SINK_DIR is the directory the API's email sink writes to, which the
 * live specs read set-password links from. The API runs from Quizzivy/api,
 * whose `make dev-api` uses its own `tmp/email-sink` when the variable is
 * unset, so set it to one absolute path for both (docs/ci.md). A relative
 * value resolves against this repository's root. Setting it here hands the one
 * resolved path to every worker.
 */
const EMAIL_SINK_DIR = path.resolve(
  fileURLToPath(new URL("..", import.meta.url)),
  process.env["EMAIL_SINK_DIR"] || "tmp/email-sink",
);
process.env["EMAIL_SINK_DIR"] = EMAIL_SINK_DIR;

/**
 * E2E runs against a real production build served by `vite preview`, not the
 * dev server. §16's exit criteria are about what ships: dev-only behaviour
 * (unminified React warnings, no code splitting applied the same way) would
 * make these tests agree with something users never receive.
 *
 * The full scenario list is spec §14. They arrive with the features they
 * cover — E2E 2a/3/4 in Phase 1, 1a in Phase 2, 5–8 in Phase 3, 1/2/9 in
 * Phase 4. This file and the smoke test exist so that when the first real one
 * is written there is nothing to set up.
 */
const SLOW = /(timer-expiry|flexible-long-break|late-answers)\.live\.spec\.ts$/;

/**
 * The two hosts of the hosts specs (tests/e2e/support/hosts.ts). The live API
 * is started with the same two origins as STUDENT_APP_URL and STAFF_APP_URL,
 * and with all three in CORS_ALLOWED_ORIGINS (docs/ci.md).
 */
const STUDENT_HOST = "http://localhost:4174";
const STAFF_HOST = "http://localhost:4175";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 2 : 0,
  workers: process.env["CI"] ? 3 : undefined,
  reporter: process.env["CI"] ? [["github"], ["html", { open: "never" }]] : [["list"]],

  use: {
    baseURL: "http://localhost:4173",
    trace: "on-first-retry",
    // §1.1: the product language. A locale mismatch would make assertions on
    // Vietnamese copy pass or fail for the wrong reason.
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: [/\.live\.spec\.ts$/, /\.phone\.spec\.ts$/],
    },
    /**
     * The student console on a phone: Pixel 5's viewport, touch and user
     * agent. It runs the files named `*.phone.spec.ts` and nothing else, and
     * `chromium` leaves those out. A phone spec never sets a viewport: the
     * device is what it tests.
     */
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 5"] },
      testMatch: /\.phone\.spec\.ts$/,
      testIgnore: /\.live\.spec\.ts$/,
    },
    /**
     * The one suite that talks to a real API.
     *
     * E2E 1a uploads an actual mp3 so the §11.1 probe runs in the loop: a
     * mocked upload would assert that the frontend can display whatever the
     * mock returns, which is not the thing the phase-2 exit criterion is about.
     * Everything else stays stubbed -- see tests/e2e/support/api.ts for why.
     *
     * Run with `pnpm e2e:live`, which needs postgres, MinIO and the Go API up,
     * the API writing its email to EMAIL_SINK_DIR (above).
     */
    {
      name: "live",
      testMatch: /\.live\.spec\.ts$/,
      testIgnore: SLOW,
      use: { ...devices["Desktop Chrome"] },
    },
    /**
     * The live specs that wait on real time, kept off every pull request: E2E 5
     * waits out a one-minute deadline, a fifth of the live suite, the late
     * answers wait one out offline, and F1's long break holds a flexible paper
     * away for more than a minute. The "Slow
     * tail" workflow runs it nightly and on demand, with
     * `pnpm e2e:slow`, which needs postgres and the Go API.
     */
    {
      name: "slow",
      testMatch: SLOW,
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  webServer: {
    // Two builds, as a deploy makes them: the app, and the landing site with
    // the centre's lines only it prints (the app's own specs expect the name
    // and the front-desk phone unset). The name is LANDING_CENTRE in
    // tests/e2e/support/hosts.ts.
    command:
      'pnpm build && VITE_ORG_NAME="Sao Mai English Centre" VITE_ORG_FRONT_DESK_PHONE="036 321 6199" VITE_ORG_EMAIL=hello@quizzivy.com VITE_ORG_ADDRESS="TP. Hồ Chí Minh" VITE_ORG_ADDRESS_EN="Ho Chi Minh City" VITE_LANDING_URL=https://quizzivy.com pnpm build:landing && node tests/e2e/support/serve-hosts.mjs',
    url: "http://localhost:4173",
    reuseExistingServer: !process.env["CI"],
    timeout: 120_000,
    env: {
      // `pnpm build` runs in production mode, so it picks up .env.production --
      // which points at https://api.quizzivy.com. Without this override the
      // E2E suite builds an app that calls the LIVE API: every request from a
      // test run leaves the machine, the route stubs (which match
      // localhost:8080) never fire, and the failure surfaces as a CORS error
      // rather than as "these tests are talking to production".
      //
      // Vite inlines VITE_ variables from process.env as well as from .env
      // files, and process.env wins.
      VITE_API_BASE_URL: "http://localhost:8080",
      VITE_RICH_OPTION_EDITOR: "true",
      // The one build is served on three ports (tests/e2e/support/serve-hosts.mjs).
      // It reads its own origin against these two: on 4174 it is the student
      // host, on 4175 the staff host, and on 4173, the baseURL every other
      // spec uses, one host for every page.
      VITE_STUDENT_APP_URL: STUDENT_HOST,
      VITE_STAFF_APP_URL: STAFF_HOST,
    },
  },
});
