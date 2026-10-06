#!/usr/bin/env python3
"""
诊断分页问题 - 测试不同 pageSize 和分页行为
"""

import urllib.request
import json
import time

def fetch_with_params(node, page_size, max_pages=5):
    """测试指定参数的分页行为"""
    base_url = f"https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData"
    all_stocks = []
    
    for page in range(1, max_pages + 1):
        url = f"{base_url}?page={page}&num={page_size}&sort=symbol&asc=1&node={node}"
        
        try:
            req = urllib.request.Request(url, headers={
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            })
            with urllib.request.urlopen(req, timeout=10) as response:
                data = json.loads(response.read().decode('gbk'))
            
            if not isinstance(data, list):
                print(f"  Page {page}: 非列表数据 (type={type(data).__name__}, len={len(data) if hasattr(data, '__len__') else 'N/A'})")
                break
            
            count = len(data)
            all_stocks.extend(data)
            print(f"  Page {page}: {count} 条记录")
            
            if count < page_size:
                print(f"  -> 最后一页 (count {count} < pageSize {page_size})")
                break
            
            time.sleep(0.3)
            
        except Exception as e:
            print(f"  Page {page}: 错误 - {e}")
            break
    
    return all_stocks

print("=== 测试 1: 上海A股 (sh_a) 不同 pageSize 的分页行为 ===\n")

for page_size in [20, 50, 80, 100, 200, 500]:
    print(f"\npageSize = {page_size}:")
    stocks = fetch_with_params('sh_a', page_size, max_pages=35)
    print(f"  总计: {len(stocks)} 只")

print("\n\n=== 测试 2: 当前代码配置的完整抓取 (pageSize=80) ===\n")
for node in ['sh_a', 'sz_a']:
    print(f"\n{node}:")
    stocks = fetch_with_params(node, 80, max_pages=50)
    print(f"  总计: {len(stocks)} 只")
