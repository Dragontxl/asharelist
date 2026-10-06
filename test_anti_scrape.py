#!/usr/bin/env python3
"""
测试新浪 API 在 Worker 触发后的反爬行为
模拟 Worker 的请求策略
"""

import urllib.request
import json
import time
import random

def test_with_delays():
    """测试带延迟的抓取"""
    
    print("=== 测试新浪 API 抓取 (带延迟策略) ===\n")
    
    user_agents = [
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
    ]
    
    for node in ['sh_a', 'sz_a']:
        print(f"\n{'='*50}")
        print(f"测试节点: {node}")
        print('='*50)
        
        base_url = f"https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData"
        page_size = 80
        all_stocks = []
        consecutive_failures = 0
        
        for page in range(1, 60):
            url = f"{base_url}?page={page}&num={page_size}&sort=symbol&asc=1&node={node}"
            
            try:
                req = urllib.request.Request(url, headers={
                    'User-Agent': random.choice(user_agents),
                    'Accept': 'application/json, text/plain, */*',
                    'Referer': 'https://finance.sina.com.cn/',
                })
                with urllib.request.urlopen(req, timeout=10) as response:
                    text = response.read().decode('gbk')
                    
                # 检查反爬
                if '拒绝访问' in text or 'captcha' in text:
                    consecutive_failures += 1
                    print(f"  Page {page}: 反爬! 连续失败 {consecutive_failures} 次")
                    if consecutive_failures >= 2:
                        print(f"  -> 锁定! 停止抓取 (已获取 {len(all_stocks)} 只)")
                        break
                    print(f"  -> 等待 5 秒后重试...")
                    time.sleep(5)
                    continue
                    
                data = json.loads(text)
                
                if not isinstance(data, list):
                    print(f"  Page {page}: 非数组响应")
                    break
                    
                if len(data) == 0:
                    print(f"  Page {page}: 空数组, 结束 (共 {len(all_stocks)} 只)")
                    break
                    
                all_stocks.extend(data)
                consecutive_failures = 0
                
                if page % 10 == 0 or len(data) < page_size:
                    print(f"  Page {page}: {len(data)} 条 (累计 {len(all_stocks)})")
                    
                if len(data) < page_size:
                    print(f"  -> 最后一页! 共 {len(all_stocks)} 只")
                    break
                    
                # 每页延迟
                delay = 0.2 + random.random() * 0.3
                time.sleep(delay)
                
            except urllib.error.HTTPError as e:
                consecutive_failures += 1
                print(f"  Page {page}: HTTP {e.code}")
                
                if e.code == 456 or e.code == 403:
                    print(f"  -> 触发反爬! 连续失败 {consecutive_failures} 次")
                    if consecutive_failures >= 2:
                        print(f"  -> 锁定! 停止抓取 (已获取 {len(all_stocks)} 只)")
                        break
                    print(f"  -> 等待 {5 * consecutive_failures} 秒后重试...")
                    time.sleep(5 * consecutive_failures)
                    continue
                elif e.code == 404:
                    print(f"  -> 404, 最后一页 (共 {len(all_stocks)} 只)")
                    break
                else:
                    if consecutive_failures >= 3:
                        break
                    
            except Exception as e:
                consecutive_failures += 1
                print(f"  Page {page}: 错误 - {e}")
                if consecutive_failures >= 3:
                    break
                time.sleep(0.5)
        
        print(f"\n{node}: 总计 {len(all_stocks)} 只")
        
        # 节点之间等待更长时间
        if node == 'sh_a':
            print("\n等待 10 秒后抓取 sz_a...")
            time.sleep(10)

if __name__ == '__main__':
    test_with_delays()
