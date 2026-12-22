import { defineConfig, mergeConfig } from "vitest/config";
import unit from "./vitest.config";

const config = mergeConfig(unit, defineConfig({ test: { fileParallelism: false } }));
config.test!.include = ["tests/db/**/*.test.ts"];
config.test!.setupFiles = ["tests/db/setup.ts"];
export default config;
