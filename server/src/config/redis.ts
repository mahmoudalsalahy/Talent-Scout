import { config } from "./env";

export const redisConfig = {
  host: config.redisHost,
  port: config.redisPort,
  password: config.redisPassword,
  db: config.redisDb,
};

// BullMQ recommends maxRetriesPerRequest=null for worker connections.
export const bullMqConnection = {
  ...redisConfig,
  maxRetriesPerRequest: null as null,
};

export const isRedisEnabled = config.aiMode === "queue";
