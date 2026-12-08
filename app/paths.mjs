// Where the local app keeps its files: the API key (config.json) and the Chrome profile it browses with.
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP_NAME = "Restaurant Prospect Intel";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Windows: %APPDATA%\Restaurant Prospect Intel; macOS: ~/Library/Application Support/Restaurant Prospect Intel.
export function dataDir(){
  if (process.env.RPI_DATA_DIR) return process.env.RPI_DATA_DIR;
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), APP_NAME);
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", APP_NAME);
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "restaurant-prospect-intel");
}
