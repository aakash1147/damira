import * as fs from 'fs';
import * as path from 'path';

const sourceDb = path.resolve(__dirname, '../prisma/dev.db');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupPath = path.resolve(__dirname, `../prisma/dev.db.backup-${timestamp}`);

console.log(`Checking source DB at: ${sourceDb}`);
if (!fs.existsSync(sourceDb)) {
  console.error('Source database does not exist!');
  process.exit(1);
}

const sourceSize = fs.statSync(sourceDb).size;
console.log(`Source DB size: ${sourceSize} bytes`);

fs.copyFileSync(sourceDb, backupPath);

if (fs.existsSync(backupPath)) {
  const backupSize = fs.statSync(backupPath).size;
  if (backupSize === sourceSize && backupSize > 0) {
    console.log(`\n✓ BACKUP VERIFIED SUCCESSFULLY!`);
    console.log(`Backup Location: ${backupPath}`);
    console.log(`Backup Size    : ${backupSize} bytes`);
  } else {
    console.error(`Backup file size mismatch (${backupSize} vs ${sourceSize})!`);
    process.exit(1);
  }
} else {
  console.error(`Backup file was not created!`);
  process.exit(1);
}
