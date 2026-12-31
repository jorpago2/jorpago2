import { chromium } from "playwright";

// Use the browser provided by Playwright, or the installed browser on Windows and GitHub runners.
export async function openBrowser() {
  try {
    return await chromium.launch();
  } catch (error) {
    if (!error.message.includes("Executable doesn't exist")) throw error;
    return chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chrome" });
  }
}
