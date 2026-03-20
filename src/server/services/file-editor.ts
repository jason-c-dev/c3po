import { readFile, writeFile, copyFile, rename, mkdir } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';

/**
 * Create a timestamped backup of a file.
 * The backup is placed in the same directory as the original file with a
 * `.backup.<timestamp>` suffix.
 *
 * @returns The path to the backup file, or undefined if the original does not exist.
 */
export async function createBackup(
  filePath: string,
): Promise<string | undefined> {
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `${filePath}.backup.${timestamp}`;
    await copyFile(filePath, backupPath);
    return backupPath;
  } catch {
    // Original file does not exist or is unreadable — no backup needed
    return undefined;
  }
}

/**
 * Safely write content to a file.
 *
 * Steps:
 * 1. If the file is a JSON file, validate that the content is valid JSON.
 * 2. Create a timestamped backup of the existing file (if it exists).
 * 3. Write content to a `.tmp` file in the same directory.
 * 4. Atomically rename the `.tmp` file to the target path.
 *
 * @throws If JSON validation fails for a .json file.
 */
export async function safeWriteFile(
  filePath: string,
  content: string,
): Promise<void> {
  // Step 1: Validate JSON if applicable
  const ext = extname(filePath).toLowerCase();
  if (ext === '.json') {
    try {
      JSON.parse(content);
    } catch (err) {
      throw new Error(
        `Invalid JSON content for ${filePath}: ${(err as Error).message}`,
      );
    }
  }

  // Ensure the target directory exists
  const dir = dirname(filePath);
  await mkdir(dir, { recursive: true });

  // Step 2: Create backup of existing file
  await createBackup(filePath);

  // Step 3: Write to a temporary file
  const tmpPath = `${filePath}.tmp`;
  await writeFile(tmpPath, content, 'utf-8');

  // Step 4: Atomic rename
  await rename(tmpPath, filePath);
}
