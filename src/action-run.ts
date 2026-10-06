import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { fetchStockList, generateCSV, StockData } from './core';

const CSV_FILE = 'A_stock_list.csv';
const SQL_DIR = 'sync_sql';
const D1_DB = 'ashare-data-db';
const R2_BUCKET = 'ashare';

function escapeSql(s: string): string {
  return s.replace(/'/g, "''");
}

function generateSyncSql(stockList: StockData[], batchSize = 30): string[] {
  const statements: string[] = [];
  for (let i = 0; i < stockList.length; i += batchSize) {
    const batch = stockList.slice(i, i + batchSize);
    const tuples = batch.map(s => `('${s.code}', '${escapeSql(s.name)}', '')`).join(', ');
    statements.push(`INSERT OR REPLACE INTO stock_list (code, name, market) VALUES ${tuples};`);
  }
  return statements;
}

function run(cmd: string): void {
  console.log(`\n$ ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: process.cwd() });
}

function checkEnv(): void {
  if (!process.env.CLOUDFLARE_API_TOKEN) {
    throw new Error('缺少环境变量 CLOUDFLARE_API_TOKEN');
  }
  if (!process.env.CLOUDFLARE_ACCOUNT_ID) {
    throw new Error('缺少环境变量 CLOUDFLARE_ACCOUNT_ID');
  }
}

async function main(): Promise<void> {
  checkEnv();

  console.log('=== Step 1: 抓取 A 股列表 ===');
  const list = await fetchStockList();
  if (list.length === 0) {
    throw new Error('抓取结果为空，终止流程');
  }
  console.log(`抓取完成: ${list.length} 只股票`);

  console.log('\n=== Step 2: 生成 CSV ===');
  fs.writeFileSync(CSV_FILE, generateCSV(list), 'utf-8');
  console.log(`CSV 已写入 ${CSV_FILE} (${fs.statSync(CSV_FILE).size} bytes)`);

  console.log('\n=== Step 3: 生成 D1 同步 SQL ===');
  const statements = generateSyncSql(list);
  fs.mkdirSync(SQL_DIR, { recursive: true });
  const chunkSize = 50;
  const sqlFiles: string[] = [];
  for (let i = 0; i < statements.length; i += chunkSize) {
    const file = path.join(SQL_DIR, `part-${Math.floor(i / chunkSize) + 1}.sql`);
    fs.writeFileSync(file, statements.slice(i, i + chunkSize).join('\n') + '\n', 'utf-8');
    sqlFiles.push(file);
  }
  console.log(`D1 SQL: ${statements.length} 条语句, ${sqlFiles.length} 个文件`);

  console.log('\n=== Step 4: 上传 CSV 到 R2 ===');
  run(`npx wrangler r2 object put ${R2_BUCKET}/${CSV_FILE} --file ${CSV_FILE} --content-type text/csv`);

  console.log('\n=== Step 5: 同步 D1 ===');
  for (const file of sqlFiles) {
    run(`npx wrangler d1 execute ${D1_DB} --remote --file=${file} -y`);
  }

  console.log('\n========== 全部完成 ==========');
}

main().catch(err => {
  console.error('任务失败:', err);
  process.exit(1);
});
