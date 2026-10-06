#!/usr/bin/env python3
"""
诊断新浪财经 API 各板块实际股票数量
找出 a-stock-list-worker 遗漏的板块
"""

import urllib.request
import json
import time

def fetch_all_stocks(node):
    """抓取指定节点的所有股票"""
    base_url = f"https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData"
    all_stocks = []
    page = 1
    page_size = 80
    
    while True:
        url = f"{base_url}?page={page}&num={page_size}&sort=symbol&asc=1&node={node}"
        
        try:
            req = urllib.request.Request(url, headers={
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            })
            with urllib.request.urlopen(req, timeout=10) as response:
                data = json.loads(response.read().decode('gbk'))
            
            if not isinstance(data, list) or len(data) == 0:
                break
            
            all_stocks.extend(data)
            
            if len(data) < page_size:
                break
            
            page += 1
            time.sleep(0.5)  # 避免请求过快
            
        except Exception as e:
            print(f"  错误 (page {page}): {e}")
            break
    
    return all_stocks

# 测试所有可能的 A 股节点
nodes_to_test = [
    # 当前代码中使用的
    ('sh_a', '上海A股'),
    ('sz_a', '深圳A股'),
    ('sh_kcb', '科创板'),
    ('sz_cyb', '创业板'),
    ('bj_a', '北交所'),
    
    # 可能遗漏的 B 股
    ('sh_b', '上海B股'),
    ('sz_b', '深圳B股'),
    
    # 其他可能的节点
    ('sh_kcb_star', '科创板星系列'),
    ('sh_kcb_c', '科创板C类'),
    ('sz_sme', '中小板'),
]

print("=== 新浪财经 API 各板块股票数量统计 ===\n")
print(f"{'节点':<20} {'板块名称':<15} {'股票数量':<10} {'状态'}")
print("-" * 65)

total = 0
active_nodes = []

for node, name in nodes_to_test:
    stocks = fetch_all_stocks(node)
    count = len(stocks)
    
    if count > 0:
        total += count
        active_nodes.append((node, name, count))
        status = "✅"
    else:
        status = "❌ (无数据)"
    
    print(f"{node:<20} {name:<15} {count:<10} {status}")
    time.sleep(1)

print("-" * 65)
print(f"总计: {total} 只股票")
print(f"\n当前代码抓取的节点 (sh_a, sz_a, sh_kcb, sz_cyb, bj_a):")

# 仅统计当前代码中的节点
current_nodes = ['sh_a', 'sz_a', 'sh_kcb', 'sz_cyb', 'bj_a']
current_total = sum(count for node, _, count in active_nodes if node in current_nodes)
print(f"  当前代码抓取: {current_total} 只")
print(f"  差距: {total - current_total} 只")

print(f"\n建议补充的节点:")
for node, name, count in active_nodes:
    if node not in current_nodes:
        print(f"  + {node} ({name}): {count} 只")
