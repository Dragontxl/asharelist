import * as XLSX from 'xlsx';

export interface StockData {
  code: string;
  name: string;
}

// 生成随机延迟 (毫秒)
export function randomDelay(minMs: number, maxMs: number): Promise<void> {
  const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise(resolve => setTimeout(resolve, delay));
}

export const userAgents = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0',
];

export async function fetchStockList(): Promise<StockData[]> {
  const allStocks: StockData[] = [];
  const seen = new Set<string>();

  console.log('=== 开始抓取 A 股列表 ===');

  // 先抓上海，再抓深圳
  // 两个节点之间需要较长间隔（模拟用户行为，避免触发反爬）
  console.log('抓取上海A股...');
  const shStocks = await fetchMarketStocks('sh_a', '上海A股', 250);

  // 关键：节点之间间隔 8-12 秒
  console.log('等待 10 秒后抓取深圳A股...');
  await new Promise(resolve => setTimeout(resolve, 10000 + Math.random() * 2000));

  console.log('抓取深圳A股...');
  const szStocks = await fetchMarketStocks('sz_a', '深圳A股', 250);

  // 合并结果
  for (const stock of [...shStocks, ...szStocks]) {
    if (!seen.has(stock.code)) {
      seen.add(stock.code);
      allStocks.push(stock);
    }
  }

  console.log(`总计: ${allStocks.length} 只股票 (上海 ${shStocks.length} + 深圳 ${szStocks.length})`);
  return allStocks;
}

export async function fetchMarketStocks(node: string, name: string, pageDelayMs: number): Promise<StockData[]> {
  const stocks: StockData[] = [];
  const pageSize = 80;
  let page = 1;
  let consecutiveFailures = 0;
  const maxPages = 60;

  console.log(`[${name}] 开始抓取 (pageSize=${pageSize}, 延迟=${pageDelayMs}ms)...`);
  const startTime = Date.now();

  while (page <= maxPages) {
    const params = new URLSearchParams({
      page: String(page),
      num: String(pageSize),
      sort: 'symbol',
      asc: '1',
      node: node,
    });

    const currentUA = userAgents[Math.floor(Math.random() * userAgents.length)];
    const url = `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?${params.toString()}`;

    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': currentUA,
          'Accept': 'application/json, text/plain, */*',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          'Referer': 'https://finance.sina.com.cn/',
          'Origin': 'https://finance.sina.com.cn',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache',
        },
      });

      if (!response.ok) {
        const status = response.status;
        console.log(`[${name}] Page ${page}: HTTP ${status}`);

        if (status === 456 || status === 403 || status === 429) {
          // 反爬触发，指数退避
          consecutiveFailures++;
          if (consecutiveFailures >= 2) {
            console.log(`[${name}] 反爬锁定 (失败${consecutiveFailures}次), 停止 (已获取 ${stocks.length} 只)`);
            break;
          }
          const waitTime = 3000 * Math.pow(2, consecutiveFailures);
          console.log(`[${name}] 等待 ${waitTime/1000}s 后重试...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        } else if (status === 404) {
          console.log(`[${name}] Page ${page}: 404, 已到底部 (共 ${stocks.length} 只)`);
          break;
        } else {
          consecutiveFailures++;
          if (consecutiveFailures >= 3) break;
          page++;
          continue;
        }
      }

      const text = await response.text();

      // 检测反爬页面
      if (text.includes('拒绝访问') || text.includes('captcha') || text.includes('验证')) {
        console.log(`[${name}] Page ${page}: 反爬页面`);
        consecutiveFailures++;
        if (consecutiveFailures >= 2) break;
        await new Promise(resolve => setTimeout(resolve, 3000));
        continue;
      }

      // 空响应
      if (!text || text.trim() === '' || text === 'null') {
        page++;
        continue;
      }

      // 重置失败计数
      consecutiveFailures = 0;

      // 解析 JSON
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        console.log(`[${name}] Page ${page}: JSON解析失败 (前100字符): "${text.substring(0, 100)}"`);
        break;
      }

      if (!Array.isArray(data)) {
        console.log(`[${name}] Page ${page}: 非数组响应 (类型: ${typeof data})`);
        break;
      }

      if (data.length === 0) {
        console.log(`[${name}] Page ${page}: 空数组, 停止 (共 ${stocks.length} 只)`);
        break;
      }

      // 解析并添加股票数据
      for (const item of data) {
        if (item && item.symbol) {
          const code = item.symbol.replace(/^(sh|sz|bj)/i, '');
          stocks.push({ code, name: item.name });
        }
      }

      // 每 10 页打印一次进度
      if (page % 10 === 0 || data.length < pageSize) {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log(`[${name}] Page ${page}: ${data.length} 条 (累计 ${stocks.length}, ${elapsed}s)`);
      }

      // 检查最后一页
      if (data.length < pageSize) {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log(`[${name}] 完成! 共 ${stocks.length} 只, ${page} 页, ${elapsed}s`);
        break;
      }

      // 页面间延迟
      await randomDelay(pageDelayMs, pageDelayMs + 100);
      page++;

    } catch (error) {
      console.error(`[${name}] Page ${page}: 错误 -`, error);
      consecutiveFailures++;
      if (consecutiveFailures >= 3) break;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  if (page > maxPages) {
    console.log(`[${name}] 达到最大页数限制 ${maxPages}`);
  }

  return stocks;
}

export function generateExcel(stockList: StockData[]): ArrayBuffer {
  const worksheetData = stockList.map(stock => ({
    code: stock.code,
    name: stock.name,
  }));
  const worksheet = XLSX.utils.json_to_sheet(worksheetData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'A股股票列表');
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
}

export function generateCSV(stockList: StockData[]): string {
  const lines = ['code,name'];
  for (const stock of stockList) {
    const escapedName = stock.name.replace(/"/g, '""');
    const name = escapedName.includes(',') || escapedName.includes('"') ? `"${escapedName}"` : escapedName;
    lines.push(`${stock.code},${name}`);
  }
  return lines.join('\n');
}
