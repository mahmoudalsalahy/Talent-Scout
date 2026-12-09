import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { Client } from "pg";
import { seedDevUsers } from "./seed-dev-users";

const serverEnvPath = path.resolve(__dirname, "../.env");
dotenv.config({ path: serverEnvPath });
dotenv.config();

async function applySchema() {
  const connectionString =
    process.env.DATABASE_MIGRATION_URL ||
    process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_MIGRATION_URL (or DATABASE_URL) is required");
  }

  const needsSsl =
    /supabase\.com/i.test(connectionString) ||
    /sslmode=(require|verify-ca|verify-full|no-verify)/i.test(connectionString) ||
    process.env.USE_SSL === "true";

  const ssl =
    needsSsl
      ? {
          rejectUnauthorized: /sslmode=no-verify/i.test(connectionString)
            ? false
            : process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
          ...(process.env.DB_SSL_CA_PATH
            ? { ca: fs.readFileSync(process.env.DB_SSL_CA_PATH, "utf8") }
            : {}),
        }
      : false;

  const schemaPath = path.resolve(process.cwd(), "src/db/schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");

  const client = new Client({
    connectionString,
    ssl,
  });

  await client.connect();
  try {
    await client.query(sql);
    console.log("Schema applied successfully.");

    const shouldSeedDevUsers =
      process.env.NODE_ENV !== "production" &&
      (process.env.SEED_DEV_USERS || "true").toLowerCase() !== "false";

    if (shouldSeedDevUsers) {
      await seedDevUsers(client);
      console.log("Development users ensured: admin, recruiter, applicant.");
    } else {
      console.log("Skipping development users seed.");
    }
  } finally {
    await client.end();
  }
}

applySchema().catch((error) => {
  console.error("Failed to apply schema:", error.message);
  process.exit(1);
});
