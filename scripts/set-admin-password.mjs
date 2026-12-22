/**
 * Asks for the admin password without showing it and prints the line to set on
 * the server. Nothing is saved or sent.
 *
 *   node scripts/set-admin-password.mjs
 */
import { hashPassword, MIN_PASSWORD_LENGTH } from "../lib/admin/password.ts";

const { stdin, stderr, stdout } = process;

function ask(question) {
  return new Promise((resolve) => {
    let typed = "";
    stderr.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          stdin.off("data", onData);
          stdin.setRawMode(false);
          stdin.pause();
          stderr.write("\n");
          resolve(typed);
          return;
        }
        if (char === "\u0003") {
          stdin.setRawMode(false);
          stderr.write("\n");
          process.exit(130);
        }
        if (char === "\u007f" || char === "\b") typed = Array.from(typed).slice(0, -1).join("");
        else if (char >= " ") typed += char;
      }
    };
    stdin.on("data", onData);
  });
}

function stop(message) {
  stderr.write(`${message}\n`);
  process.exit(1);
}

if (!stdin.isTTY) stop("Run this in a terminal: the password is typed by hand.");
const password = await ask("New admin password (hidden): ");
if (password.length < MIN_PASSWORD_LENGTH) stop(`Too short: at least ${MIN_PASSWORD_LENGTH} characters.`);
if ((await ask("Same password again: ")) !== password) stop("The two passwords are different.");
stdout.write(`ADMIN_PASSWORD_HASH=${await hashPassword(password)}\n`);
