import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { databasePool } from "../src/lib/db/pool";
import { validateEnglishWordsJson } from "../src/lib/english/logic";
import { upsertEnglishWords } from "../src/lib/english/queries";
import type { EnglishWordInput } from "../src/types/english";

// Mengimpor semua file kamus JSON di db/english (atau satu file/direktori bila path diberikan sebagai argumen).
// Idempoten: upsert berdasarkan kolom 'no' tanpa menghapus progres user.
async function main(): Promise<void> {
  const argPath = process.argv[2];
  const englishDirectory = resolve(process.cwd(), "db/english");

  let filePaths: string[] = [];
  if (argPath) {
    const target = resolve(process.cwd(), argPath);
    if (!existsSync(target)) {
      throw new Error(`File atau direktori kamus tidak ditemukan: ${target}`);
    }
    filePaths = statSync(target).isDirectory()
      ? readdirSync(target)
          .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
          .sort()
          .map((fileName) => join(target, fileName))
      : [target];
  } else if (existsSync(englishDirectory) && statSync(englishDirectory).isDirectory()) {
    filePaths = readdirSync(englishDirectory)
      .filter((fileName) => fileName.toLowerCase().endsWith(".json"))
      .sort()
      .map((fileName) => join(englishDirectory, fileName));
  }

  if (filePaths.length === 0) {
    throw new Error("Tidak ada file kamus .json ditemukan di db/english.");
  }

  const seenNo = new Set<number>();
  const validatedBatches: Array<{ filePath: string; words: EnglishWordInput[] }> = [];

  for (const filePath of filePaths) {
    if (!existsSync(filePath)) {
      throw new Error(`File kamus tidak ditemukan: ${filePath}`);
    }
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as unknown;
    const validation = validateEnglishWordsJson(parsed);
    if (!validation.ok) {
      console.error(`Validasi kamus gagal pada ${filePath}:`);
      for (const err of validation.errors) {
        console.error(`- ${err}`);
      }
      process.exitCode = 1;
      return;
    }

    for (const item of validation.words) {
      if (seenNo.has(item.no)) {
        console.error(
          `Validasi kamus gagal: nomor urut 'no' (${item.no}) duplikat lintas file di ${filePath}.`,
        );
        process.exitCode = 1;
        return;
      }
      seenNo.add(item.no);
    }

    validatedBatches.push({ filePath, words: validation.words });
  }

  let totalUpserted = 0;
  for (const batch of validatedBatches) {
    const { upsertedCount } = await upsertEnglishWords(batch.words);
    totalUpserted += upsertedCount;
    console.log(`Seed kamus: ${upsertedCount} kata di-upsert dari ${batch.filePath}`);
  }
  console.log(
    `Seed kamus selesai: total ${totalUpserted} kata di-upsert dari ${validatedBatches.length} file.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => databasePool.end());
