import { readFileSync } from "node:fs";
import { opendirSync } from "node:fs";

const walk = (dir) => {
  const files = [];
  const handle = opendirSync(dir);
  let entry;
  while ((entry = handle.readSync()) !== null) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) files.push(...walk(path));
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path);
  }
  handle.closeSync();
  return files;
};

const memberFiles = walk("src/portals/member");
const staffFiles = walk("src/portals/staff");
const violations = [];

for (const file of memberFiles) {
  const text = readFileSync(file, "utf8");
  if (text.includes("@/portals/staff")) violations.push(`${file}: member imports staff`);
}
for (const file of staffFiles) {
  const text = readFileSync(file, "utf8");
  if (text.includes("@/portals/member")) violations.push(`${file}: staff imports member`);
}

if (violations.length) {
  console.error("Portal boundary violations:\n" + violations.join("\n"));
  process.exit(1);
}
console.log("Portal boundaries OK");
