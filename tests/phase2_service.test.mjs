import assert from "node:assert/strict";
import test from "node:test";
import mysql from "mysql2/promise";
import sharp from "sharp";
import { runMigrations } from "../server/migrations/runner.ts";
import { ReferenceSessionService, ReferenceSessionError, computeOrderedManifestHash } from "../server/reference-sessions/service.ts";
import { FakeReferenceImageProvider, UploadedFrontReferenceImageProvider } from "../server/reference-sessions/provider.ts";
import { ORDERED_VIEW_KINDS } from "../server/reference-sessions/types.ts";
import { createReferenceStorageTestDouble } from "./helpers/referenceStorage.mjs";

const mysqlHost = process.env.MYSQL_TEST_HOST || "127.0.0.1";
const mysqlPort = Number(process.env.MYSQL_TEST_PORT || 3306);
const mysqlUser = process.env.MYSQL_TEST_USER || "root";
const mysqlPassword = process.env.MYSQL_TEST_PASSWORD || "";

class BlockingReferenceImageProvider {
  name = "blocking_fake";
  model = "blocking-reference-provider-v1";
  calls = 0;
  delegate = new FakeReferenceImageProvider();
  started;
  #markStarted;
  #release;
  #released;

  constructor() {
    this.started = new Promise((resolve) => {
      this.#markStarted = resolve;
    });
    this.#released = new Promise((resolve) => {
      this.#release = resolve;
    });
  }

  release() {
    this.#release();
  }

  async generateMultiview(input, inputMode) {
    this.calls += 1;
    this.#markStarted();
    await this.#released;
    return this.delegate.generateMultiview(input, inputMode);
  }
}

test("Phase 2 Production Reference Session Service Suite", async (t) => {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: mysqlHost,
      port: mysqlPort,
      user: mysqlUser,
      password: mysqlPassword,
      connectTimeout: 2000,
    });
    await conn.ping();
    await conn.end();
  } catch {
    t.skip("Local test MySQL instance not running on 127.0.0.1:3306. Provision MySQL to run service tests.");
    return;
  }

  process.env.MEDIA_BUCKET_NAME = "paws-public-test";
  process.env.MEDIA_PRIVATE_BUCKET_NAME = "paws-private-test";
  process.env.MEDIA_BUCKET_URL = "http://localhost:9000";
  process.env.MEDIA_BUCKET_KEY = "testkey";
  process.env.MEDIA_BUCKET_SECRET = "testsecret";

  const testDbName = `paws_test_refserv_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const adminConn = await mysql.createConnection({ host: mysqlHost, port: mysqlPort, user: mysqlUser, password: mysqlPassword });
  await adminConn.query(`CREATE DATABASE IF NOT EXISTS \`${testDbName}\``);
  await adminConn.end();

  const pool = mysql.createPool({ host: mysqlHost, port: mysqlPort, user: mysqlUser, password: mysqlPassword, database: testDbName, connectionLimit: 5 });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      phone VARCHAR(32) PRIMARY KEY,
      password_hash VARCHAR(255) NULL,
      credits INT NOT NULL DEFAULT 0
    )
  `);
  // Migration 59 references the legacy pets primary key.
  await pool.query("CREATE TABLE IF NOT EXISTS pets (id INT PRIMARY KEY) ENGINE=InnoDB");
  await runMigrations(pool);

  const referenceStorage = createReferenceStorageTestDouble();
  const service = new ReferenceSessionService(new FakeReferenceImageProvider(), () => pool, referenceStorage);

  t.after(async () => {
    await pool.end();
    const cleanupConn = await mysql.createConnection({ host: mysqlHost, port: mysqlPort, user: mysqlUser, password: mysqlPassword });
    await cleanupConn.query(`DROP DATABASE IF EXISTS \`${testDbName}\``);
    await cleanupConn.end();
  });

  await t.test("1. createSession initializes session in draft state", async () => {
    const ownerId = "+15551113333";
    const session = await service.createSession(ownerId, {
      inputMode: "text",
      prompt: "A fluffy golden retriever puppy",
    });

    assert.ok(session.session_uuid);
    assert.equal(session.owner_id, ownerId);
    assert.equal(session.input_mode, "text");
    assert.equal(session.state, "draft");
    assert.equal(session.retry_count, 0);
  });

  await t.test("2. startOrRetryAttempt prepares 4 canonical reference views and consistency report", async () => {
    const ownerId = "+15551113333";
    const session = await service.createSession(ownerId, {
      inputMode: "text",
      prompt: "A golden retriever puppy",
    });

    const idempotencyKey = "idem_key_1";
    const { session: updatedSession, attempt } = await service.startOrRetryAttempt(
      ownerId,
      session.session_uuid,
      idempotencyKey,
    );

    assert.equal(updatedSession.state, "ready");
    assert.equal(attempt.attempt_number, 1);
    assert.equal(attempt.state, "ready");

    const publicData = await service.getSessionPublic(session.session_uuid, ownerId, false);
    assert.equal(publicData.views.length, 4);
    const viewKinds = publicData.views.map((v) => v.viewKind);
    assert.deepEqual(viewKinds, ORDERED_VIEW_KINDS);

    assert.ok(publicData.report);
    assert.equal(publicData.report.status, "warn");
    assert.ok(publicData.manifestHash);
  });

  await t.test("3. Idempotent attempt call returns existing attempt without re-generation", async () => {
    const ownerId = "+15551113333";
    const session = await service.createSession(ownerId, { inputMode: "text", prompt: "A tabby cat" });
    const idempotencyKey = "idem_idempotent_test";

    const { attempt: att1 } = await service.startOrRetryAttempt(ownerId, session.session_uuid, idempotencyKey);
    const { attempt: att2 } = await service.startOrRetryAttempt(ownerId, session.session_uuid, idempotencyKey);

    assert.equal(att1.id, att2.id);
  });

  await t.test("3b. Concurrent idempotent starts invoke the provider only once", async () => {
    const ownerId = "+15551114444";
    const provider = new FakeReferenceImageProvider();
    const concurrentService = new ReferenceSessionService(provider, () => pool, referenceStorage);
    const session = await concurrentService.createSession(ownerId, { inputMode: "text", prompt: "A beagle" });
    const [first, second] = await Promise.all([
      concurrentService.startOrRetryAttempt(ownerId, session.session_uuid, "same-concurrent-key"),
      concurrentService.startOrRetryAttempt(ownerId, session.session_uuid, "same-concurrent-key"),
    ]);
    assert.equal(first.attempt.id, second.attempt.id);
    assert.equal(provider.calls, 1);
  });

  await t.test("3c. New sessions are not blocked by another pet's attempt history", async () => {
    const ownerId = "+15551115555";
    const provider = new FakeReferenceImageProvider();
    const cappedService = new ReferenceSessionService(provider, () => pool, referenceStorage);
    const first = await cappedService.createSession(ownerId, { inputMode: "text", prompt: "A terrier" });
    await cappedService.startOrRetryAttempt(ownerId, first.session_uuid, "daily-cap-first");
    assert.equal(provider.calls, 1);
    const replay = await cappedService.startOrRetryAttempt(ownerId, first.session_uuid, "daily-cap-first");
    assert.equal(replay.attempt.attempt_number, 1);
    assert.equal(provider.calls, 1);
    const [ownerAttemptRows] = await pool.query(
      `SELECT COUNT(*) AS count
       FROM reference_attempts a
       INNER JOIN reference_sessions s ON s.id = a.session_id
       WHERE s.owner_id = ? AND a.started_at >= NOW() - INTERVAL 24 HOUR`,
      [ownerId],
    );
    assert.equal(Number(ownerAttemptRows[0].count), 1);

    const second = await cappedService.createSession(ownerId, { inputMode: "text", prompt: "A spaniel" });
    await cappedService.startOrRetryAttempt(ownerId, second.session_uuid, "daily-cap-second");
    assert.equal(provider.calls, 2);
  });

  await t.test("3d. Different sessions can be admitted while another provider task is running", async () => {
    const firstProvider = new BlockingReferenceImageProvider();
    const secondProvider = new FakeReferenceImageProvider();
    const firstService = new ReferenceSessionService(firstProvider, () => pool, referenceStorage);
    const secondService = new ReferenceSessionService(secondProvider, () => pool, referenceStorage);
    const first = await firstService.createSession("+15551116661", { inputMode: "text", prompt: "A poodle" });
    const second = await secondService.createSession("+15551116662", { inputMode: "text", prompt: "A corgi" });
    const firstRun = firstService.startOrRetryAttempt("+15551116661", first.session_uuid, "concurrent-cap-first");
    await firstProvider.started;
    try {
      await secondService.startOrRetryAttempt("+15551116662", second.session_uuid, "concurrent-cap-second");
      assert.equal(secondProvider.calls, 1);
    } finally {
      firstProvider.release();
    }
    await firstRun;
  });

  await t.test("4. approveManifest approves session with matching 4-view manifest hash and enters terminal state", async () => {
    const ownerId = "+15551113333";
    const session = await service.createSession(ownerId, { inputMode: "text", prompt: "A husky dog" });
    await service.startOrRetryAttempt(ownerId, session.session_uuid, "idem_husky");

    const readyPublic = await service.getSessionPublic(session.session_uuid, ownerId, false);
    const validHash = readyPublic.manifestHash;

    // Approval with invalid hash must fail
    await assert.rejects(
      async () => {
        await service.approveManifest(ownerId, session.session_uuid, "0".repeat(64));
      },
      (err) => err instanceof ReferenceSessionError && err.code === "MANIFEST_HASH_MISMATCH",
    );

    // Approval with valid hash succeeds
    const approved = await service.approveManifest(ownerId, session.session_uuid, validHash);
    assert.equal(approved.state, "approved");
    assert.ok(approved.approvedAt);

    // Further attempts to retry or approve an approved session must fail
    await assert.rejects(
      async () => {
        await service.startOrRetryAttempt(ownerId, session.session_uuid, "idem_husky_retry");
      },
      (err) => err instanceof ReferenceSessionError && err.code === "SESSION_APPROVED",
    );

    const repeatedApproval = await service.approveManifest(ownerId, session.session_uuid, validHash);
    assert.equal(repeatedApproval.state, "approved");
  });

  await t.test("4b. strict internal photo session approves one truthful canonical front", async () => {
    const ownerId = "+15551117777";
    const internalService = new ReferenceSessionService(
      new UploadedFrontReferenceImageProvider(),
      () => pool,
      referenceStorage,
    );
    const source = await sharp({
      create: { width: 800, height: 600, channels: 3, background: "#6f523b" },
    }).jpeg().toBuffer();
    const session = await internalService.createSession(ownerId, {
      inputMode: "photo",
      sourceImageBase64: source.toString("base64"),
      sourceMimeType: "image/jpeg",
    });

    await internalService.startOrRetryAttempt(ownerId, session.session_uuid, "strict-front-only");
    const ready = await internalService.getSessionPublic(session.session_uuid, ownerId, false);
    assert.equal(ready.state, "ready");
    assert.equal(ready.views.length, 1);
    assert.equal(ready.views[0].viewKind, "front");
    assert.equal(ready.views[0].isSynthesized, false);
    assert.match(ready.manifestHash, /^[a-f0-9]{64}$/);

    const approved = await internalService.approveManifest(ownerId, session.session_uuid, ready.manifestHash);
    assert.equal(approved.state, "approved");
    assert.equal(approved.views.length, 1);
  });

  await t.test("5. Retry attempt creates attempt #2 and preserves history", async () => {
    const ownerId = "+15551113333";
    const session = await service.createSession(ownerId, { inputMode: "text", prompt: "A corgi" });
    await service.startOrRetryAttempt(ownerId, session.session_uuid, "att1");

    const { attempt: att2 } = await service.startOrRetryAttempt(
      ownerId,
      session.session_uuid,
      "att2",
      "Adjust ear proportion",
    );

    assert.equal(att2.attempt_number, 2);
    assert.equal(att2.retry_notes, "Adjust ear proportion");
  });
});
