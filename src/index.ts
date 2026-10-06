import { fetchMarketStocks, fetchStockList, generateCSV, StockData } from './core';

interface Env {
  R2_BUCKET: R2Bucket;
  DB: D1Database;
}

async function uploadToR2(bucket: R2Bucket, csvData: string): Promise<void> {
  await bucket.put('A_stock_list.csv', csvData, {
    httpMetadata: { contentType: 'text/csv' },
  });
}

async function syncToD1(db: D1Database, stockList: StockData[]): Promise<void> {
  console.log(`开始同步 ${stockList.length} 条股票到 D1...`);
  const batchSize = 30;
  let successCount = 0;
  let failedCount = 0;

  for (let i = 0; i < stockList.length; i += batchSize) {
    const batch = stockList.slice(i, i + batchSize);
    const placeholders = batch.map(() => '(?, ?, ?)').join(', ');
    const values: string[] = [];
    for (const stock of batch) {
      values.push(stock.code, stock.name, '');
    }

    try {
      await db.prepare(
        `INSERT OR REPLACE INTO stock_list (code, name, market) VALUES ${placeholders}`
      ).bind(...values).run();
      successCount += batch.length;
    } catch (error) {
      console.error(`批次 ${Math.floor(i / batchSize) + 1} 写入失败:`, error);
      failedCount += batch.length;
    }
  }

  console.log(`D1 同步完成: 成功 ${successCount} 条, 失败 ${failedCount} 条`);

  if (failedCount > 0) {
    throw new Error(`D1 同步部分失败: ${failedCount}/${stockList.length} 条记录写入失败`);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const totalStart = Date.now();
    try {
      const url = new URL(request.url);
      const node = url.searchParams.get('node');

      console.log(`========== Worker 开始执行 (node=${node || 'all'}) ==========`);

      // 支持指定单个节点抓取（用于 ashare-data 分两次调用）
      if (node === 'sh_a' || node === 'sz_a') {
        const stocks = await fetchMarketStocks(node, node === 'sh_a' ? '上海A股' : '深圳A股', 250);
        const totalTime = ((Date.now() - totalStart) / 1000).toFixed(1);
        return new Response(JSON.stringify({
          node,
          count: stocks.length,
          stocks,
          time: `${totalTime}s`
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }

      // 默认：抓取两个节点并合并
      const stockList = await fetchStockList();
      const totalTime = ((Date.now() - totalStart) / 1000).toFixed(1);

      return new Response(JSON.stringify({
        count: stockList.length,
        stocks: stockList,
        time: `${totalTime}s`
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    } catch (error) {
      console.error('致命错误:', error);
      return new Response(JSON.stringify({ error: (error as Error).message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    console.log(`定时任务触发: ${new Date().toISOString()}`);
    const totalStart = Date.now();

    try {
      const stockList = await fetchStockList();
      console.log(`抓取完成: ${stockList.length} 只`);

      const csvData = generateCSV(stockList);
      console.log(`生成 CSV: ${csvData.length}B`);

      await uploadToR2(env.R2_BUCKET, csvData);
      console.log('R2 上传完成');

      try {
        await syncToD1(env.DB, stockList);
      } catch (error) {
        console.error('D1 同步失败:', error);
      }

      const totalTime = ((Date.now() - totalStart) / 1000).toFixed(1);
      console.log(`========== Worker 执行完成 (${totalTime}s) ==========`);
    } catch (error) {
      console.error('致命错误:', error);
    }
  },
};
