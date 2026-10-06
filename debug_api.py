#!/usr/bin/env python3
"""
直接测试新浪 API，找出为什么抓取只有 3990 只
"""

import urllib.request
import json
import time

def test_sina_api():
    """测试新浪 API 的分页行为"""
    
    url = "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=1&num=80&sort=symbol&asc=1&node=sh_a"
    
    print("=== 测试新浪 API 响应格式 ===\n")
    
    try:
        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Referer': 'https://finance.sina.com.cn/',
            'Accept-Language': 'zh-CN,zh;q=0.9',
        })
        with urllib.request.urlopen(req, timeout=15) as response:
            print(f"HTTP Status: {response.status}")
            print(f"Content-Type: {response.headers.get('Content-Type')}")
            print(f"Content-Length: {response.headers.get('Content-Length')}")
            
            raw_data = response.read()
            print(f"Raw data length: {len(raw_data)} bytes")
            
            # 尝试不同的编码
            for encoding in ['gbk', 'utf-8', 'gb2312', 'gb18030']:
                try:
                    text = raw_data.decode(encoding)
                    data = json.loads(text)
                    print(f"\n{encoding} 解码成功!")
                    print(f"  股票数量: {len(data)}")
                    if len(data) > 0:
                        print(f"  第一条数据示例: {json.dumps(data[0], ensure_ascii=False)[:200]}")
                    break
                except Exception as e:
                    print(f"  {encoding} 解码失败: {e}")
            
    except urllib.error.HTTPError as e:
        print(f"HTTP Error: {e.code}")
        print(f"Error reading: {e.read().decode('gbk', errors='replace')[:500]}")
    except Exception as e:
        print(f"Error: {e}")

def test_pagination():
    """测试分页行为"""
    
    print("\n=== 测试分页行为 (sh_a) ===\n")
    
    base_url = "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData"
    page_size = 80
    all_stocks = []
    
    for page in range(1, 40):  # 最多测试 40 页
        url = f"{base_url}?page={page}&num={page_size}&sort=symbol&asc=1&node=sh_a"
        
        try:
            req = urllib.request.Request(url, headers={
                'User-Agent': 'Mozilla/5.0',
                'Accept': 'application/json',
                'Referer': 'https://finance.sina.com.cn/',
            })
            with urllib.request.urlopen(req, timeout=10) as response:
                data = json.loads(response.read().decode('gbk'))
            
            count = len(data)
            all_stocks.extend(data)
            
            print(f"  Page {page}: {count} 条 (累计 {len(all_stocks)})")
            
            if count < page_size:
                print(f"  -> 最后一页!")
                break
            
            time.sleep(0.5)  # 避免请求过快
            
        except urllib.error.HTTPError as e:
            print(f"  Page {page}: HTTP Error {e.code}")
            break
        except Exception as e:
            print(f"  Page {page}: Error - {e}")
            break
    
    print(f"\n  sh_a 总计: {len(all_stocks)} 只")

if __name__ == '__main__':
    test_sina_api()
    test_pagination()
